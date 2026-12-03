import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { waitFor } from './helpers.mjs';

const dom = new JSDOM(`<!doctype html><head><meta name="reactionarena-version" content="9.9.9"></head><body>
  <div class="splash" id="splash" data-update-splash><div class="splash__fill"></div></div>
  <main id="app"></main></body>`, { url: 'https://reaction.retrac.space/', runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
window.Element.prototype.animate = () => {};
window.eval(fs.readFileSync(new URL('../js/splash.js', import.meta.url), 'utf8'));

const { default: clicks } = await import('../js/games/clicks.js');
const { detectTouch, showBlockScreen } = await import('../js/anticheat.js');

function play() {
  const stage = document.createElement('div');
  const flagged = [];
  clicks.run({
    stage,
    hud() {},
    after() {},
    frame() {},
    on: (target, type, fn) => target.addEventListener(type, fn),
    disqualify: (d) => flagged.push(d),
  });
  const pad = stage.querySelector('.cps-pad');
  const press = (pointerType) => {
    const event = new window.MouseEvent('pointerdown', { button: 0, cancelable: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    pad.dispatchEvent(event);
  };
  return { flagged, press, count: () => pad.querySelector('.cps-count').textContent };
}

test('Click Speed counts mouse and pen presses, even on a device with a touchscreen', () => {
  Object.defineProperty(window.navigator, 'maxTouchPoints', { value: 10, configurable: true });
  const run = play();
  run.press('mouse');
  run.press('pen');
  assert.equal(run.count(), '2');
  assert.deepEqual(run.flagged, []);
});

test('Click Speed flags a touch right away, at the start or mid-run, without counting it', () => {
  const first = play();
  first.press('touch');
  assert.equal(first.flagged.length, 1);
  assert.equal(first.count(), '0');

  const mid = play();
  mid.press('mouse');
  mid.press('touch');
  const details = Object.fromEntries(mid.flagged[0].details);
  assert.equal(details.Trigger, 'TOUCH_POINTER_DETECTED');
  assert.equal(details.pointerType, '"touch"');
  assert.equal(details['Clicks before trigger'], 1);
  assert.equal(details['Client version'], '9.9.9');
  assert.equal(mid.count(), '1');
});

test('the block screen comes up behind the loading screen and cleans up after itself', async () => {
  const splash = window.ReactionArenaSplash;
  splash.appReady();
  await waitFor(() => splash.isDone(), 4000);
  assert.equal(document.querySelector('.splash'), null);

  const pressed = [];
  const detection = detectTouch({ type: 'pointerdown', pointerType: 'touch' }, { challenge: 'clicks' });
  const remove = showBlockScreen(detection, { onHome: () => pressed.push('home'), onRetry: () => pressed.push('retry') });
  const app = document.getElementById('app');
  const screen = document.querySelector('.block-screen');
  assert.ok(document.querySelector('.splash'));
  assert.equal(screen.inert, true);
  assert.equal(app.inert, true);

  await waitFor(() => !document.querySelector('.splash'), 4000);
  assert.equal(screen.inert, false);
  assert.equal(app.inert, true);
  assert.equal(document.activeElement, screen.querySelector('h1'));
  screen.querySelector('[data-home]').click();
  screen.querySelector('[data-retry]').click();
  assert.deepEqual(pressed, ['home', 'retry']);

  remove();
  assert.equal(document.querySelector('.block-screen'), null);
  assert.equal(app.inert, false);
  assert.equal(document.documentElement.classList.contains('is-blocked'), false);
});
