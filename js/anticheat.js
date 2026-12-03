/*
 * Anticheats. A game checks its own input and calls ctx.disqualify(detection) when one trips.
 * The run is thrown away, the loading screen plays, and the block screen takes over the page.
 */
import { el } from './util.js';

export const TOUCH_TRIGGER = 'TOUCH_POINTER_DETECTED';

/**
 * Touchscreen check for one pointerdown. It goes by the pointer that was actually used, not by
 * what the device has, so a mouse or trackpad on a touchscreen laptop passes.
 */
export function detectTouch(event, { challenge, clicks = 0, elapsed = 0 }) {
  if (event.pointerType !== 'touch') return null;
  const round = (n) => Math.round((n || 0) * 100) / 100;
  return {
    title: 'You can’t use a touchscreen on this challenge.',
    description: 'Using a touchscreen is taps per second, not clicks per second, which is a huge advantage.',
    details: [
      ['Trigger', TOUCH_TRIGGER],
      ['Challenge', challenge],
      ['Event', event.type],
      ['pointerType', `"${event.pointerType}"`],
      ['pointerId', event.pointerId ?? 'n/a'],
      ['isPrimary', String(event.isPrimary)],
      ['isTrusted', String(event.isTrusted)],
      ['Contact size', `${round(event.width)} × ${round(event.height)} px`],
      ['Pressure', round(event.pressure)],
      ['maxTouchPoints', navigator.maxTouchPoints ?? 'n/a'],
      ['Clicks before trigger', clicks],
      ['Run time', `${Math.round(elapsed)} ms`],
      ['Detected at', new Date().toISOString()],
      ['Client version', document.querySelector('meta[name="reactionarena-version"]')?.content || 'n/a'],
    ],
  };
}

/** Covers the page with the block screen. Returns a function that takes it away again. */
export function showBlockScreen(detection, { onHome, onRetry }) {
  const screen = el('div', 'block-screen', `
    <div class="block-screen__inner">
      <img class="block-screen__logo" src="assets/logo-mark.svg" alt="" width="88" height="88">
      <h1 id="blockTitle" tabindex="-1"></h1>
      <p class="block-screen__text"></p>
      <section class="block-screen__details">
        <h2>Anticheat Details:</h2>
        <dl></dl>
      </section>
      <div class="block-screen__actions">
        <button class="btn btn-ghost btn-lg" type="button" data-home>Go Home</button>
        <button class="btn btn-primary btn-lg" type="button" data-retry>Try Again</button>
      </div>
    </div>`);
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-modal', 'true');
  screen.setAttribute('aria-labelledby', 'blockTitle');
  const title = screen.querySelector('h1');
  title.textContent = detection.title;
  screen.querySelector('.block-screen__text').textContent = detection.description;
  const list = screen.querySelector('dl');
  for (const [name, value] of detection.details) {
    const row = el('div');
    const term = el('dt');
    const data = el('dd');
    term.textContent = name;
    data.textContent = value;
    row.append(term, data);
    list.append(row);
  }
  screen.querySelector('[data-home]').addEventListener('click', onHome);
  screen.querySelector('[data-retry]').addEventListener('click', onRetry);

  let covered = [];
  let removed = false;
  function cover() {
    covered = [...document.body.children].filter((node) => !node.inert && !node.matches('[data-update-splash]'));
    covered.forEach((node) => { node.inert = true; });
    document.documentElement.classList.add('is-blocked');
    document.body.append(screen);
  }

  // Looks like a reload: the loading screen goes up first and this is what it reveals.
  const focus = () => { if (!removed) title.focus(); };
  const splash = window.ReactionArenaSplash;
  if (splash?.replay) {
    splash.replay(cover, focus);
  } else {
    cover();
    focus();
  }

  return () => {
    if (removed) return;
    removed = true;
    screen.remove();
    covered.forEach((node) => { node.inert = false; });
    document.documentElement.classList.remove('is-blocked');
  };
}
