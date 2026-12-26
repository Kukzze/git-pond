// Connects the pond to the page around it: pointer, keys, sizes.

import { createCard } from './card.js';
import { forgetWidths } from './labels.js';
import { drawLegend } from './legend.js';
import { watchLive } from './live.js';
import { createPond } from './pond.js';
import { createSlip } from './slip.js';
import { playStories } from './stories.js';

const find = (selector) => document.querySelector(selector);
const root = document.documentElement;
const frame = find('.pond');
const air = find('#air');
const live = 'live' in root.dataset;
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
const still = lessMotion.matches;
lessMotion.addEventListener('change', () => location.reload());

const pond = createPond({ waterCanvas: find('#water'), airCanvas: air, still });
const card = createCard(find('.card'), frame, { onHide: () => pond.mark(null) });
const slip = createSlip(find('.slip'), { still, onSay: makeRoom });

// Keeps the pads clear of the text at the bottom.
function makeRoom() {
  const { clientWidth: width, clientHeight: height } = frame;
  const { offsetWidth, offsetHeight } = find('.slip');
  const usual = live ? Math.min(180, height * 0.3) : Math.min(224, height * 0.36);
  // On a phone on its side the text is left of the pond, see style.css.
  const beside = innerHeight <= 500;
  Object.assign(pond.camera.inset, { left: beside ? offsetWidth + 20 : 0, bottom: beside ? 0 : Math.max(usual, offsetHeight + 24) });
}

function fit() {
  const { clientWidth: width, clientHeight: height } = frame;
  if (!width || !height) return;
  pond.resize(width, height);
  pond.camera.inset.top = width > 700 ? 34 : 8;
  makeRoom();
  card.hide();
  if (!pond.camera.free) pond.follow();
  // A canvas is empty after it got a new size. Paint before anyone sees that.
  pond.frame(0);
}

new ResizeObserver(fit).observe(frame);
fit();
// Dragged to a screen with other pixels? Then everything has to be painted sharp again.
(function watchPixels() {
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => (fit(), watchPixels()), { once: true });
})();

let last = performance.now();
requestAnimationFrame(function tick(now) {
  pond.frame((now - last) / 1000);
  last = now;
  find('.follow').hidden = !pond.camera.free;
  requestAnimationFrame(tick);
});

// Canvas text does not wait for fonts, so ask for them and measure again.
for (const font of ['600 16px "Klee One"', '450 16px "M PLUS 1 Code"', '600 16px "M PLUS 1 Code"']) {
  document.fonts.load(font).then(forgetWidths, () => {});
}

// Drag to move, pinch or scroll to zoom, press to see what something is.

const fingers = new Map();
let moved = 0;

const inFrame = (event) => {
  const box = air.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
};
const markThing = (thing) => pond.mark(thing?.kind === 'commit' ? thing.id : null);

air.addEventListener('pointerdown', (event) => {
  if (event.button) return;
  fingers.set(event.pointerId, inFrame(event));
  air.setPointerCapture(event.pointerId);
  moved = 0;
});

air.addEventListener('pointermove', (event) => {
  const spot = inFrame(event);
  const before = fingers.get(event.pointerId);
  if (!before) {
    if (event.pointerType === 'touch') return;
    const thing = pond.pick(spot.x, spot.y);
    air.classList.toggle('over', Boolean(thing));
    if (card.pinned) return;
    card.show(thing, spot);
    markThing(thing);
    return;
  }
  const [dx, dy] = [spot.x - before.x, spot.y - before.y];
  moved += Math.abs(dx) + Math.abs(dy);
  if (moved < 6) return;
  card.hide();
  air.classList.add('held');
  if (fingers.size === 1) pond.camera.pan(dx, dy);
  else {
    const other = [...fingers].find(([id]) => id !== event.pointerId)[1];
    const far = (a) => Math.hypot(a.x - other.x, a.y - other.y);
    pond.camera.zoomAt(far(spot) / Math.max(1, far(before)), (spot.x + other.x) / 2, (spot.y + other.y) / 2);
  }
  fingers.set(event.pointerId, spot);
});

for (const name of ['pointerup', 'pointercancel']) {
  air.addEventListener(name, (event) => {
    if (!fingers.delete(event.pointerId)) return;
    air.classList.remove('held');
    if (name === 'pointercancel' || moved >= 6) return;
    const spot = inFrame(event);
    const thing = pond.pick(spot.x, spot.y);
    if (!thing) pond.touch(spot.x, spot.y);
    card.pin(thing, spot);
    markThing(thing);
  });
}

air.addEventListener('pointerleave', () => {
  if (!card.pinned) card.hide();
});

air.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    const spot = inFrame(event);
    card.hide();
    pond.camera.zoomAt(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0014)), spot.x, spot.y);
  },
  { passive: false },
);

find('.follow').addEventListener('click', () => pond.follow());
find('.fold').addEventListener('click', ({ currentTarget }) => {
  const folded = root.classList.toggle('folded');
  currentTarget.textContent = folded ? 'Show the page' : 'Only the pond';
  currentTarget.setAttribute('aria-expanded', String(!folded));
});

document.addEventListener('click', async ({ target }) => {
  const button = target.closest('.copy');
  if (!button) return;
  try {
    await navigator.clipboard.writeText(button.textContent.trim());
  } catch {
    // Not allowed? Then select it, so Ctrl+C works.
    getSelection().selectAllChildren(button);
    return;
  }
  button.classList.add('done');
  setTimeout(() => button.classList.remove('done'), 900);
});

addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const middle = [frame.clientWidth / 2, frame.clientHeight / 2];
  if (event.key === 'Escape') card.hide();
  else if (event.key === '+' || event.key === '=') pond.camera.zoomAt(1.2, ...middle);
  else if (event.key === '-') pond.camera.zoomAt(1 / 1.2, ...middle);
  else if (event.key === '0') pond.follow();
});

drawLegend(find('.legend'));
if (live) watchLive({ pond, slip, card, root: document });
else playStories({ pond, slip, card, root: document, still });
