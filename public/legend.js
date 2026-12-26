// The list of what is what. Every picture is drawn with the same code as the pond.

import { drawDragonfly, drawTurtle } from './critters.js';
import { createKoi } from './koi.js';
import { drawLotus, drawPad, drawPetal, padLook, RADIUS } from './pads.js';

const LEFT = [Math.PI];
const leaf = padLook('legend');

function koi(kind, ghost) {
  return (ctx) => {
    const fish = createKoi({ name: kind, kind, ghost, x: 0, y: 0 });
    fish.put({ x: 0, y: 0 });
    fish.alpha = 1;
    fish.draw(ctx);
  };
}

const THINGS = [
  { name: 'A commit', about: 'The notch points to its parent.', zoom: 0.44, draw: (ctx) => drawPad(ctx, leaf, LEFT) },
  { name: 'A branch', about: 'A name for one commit. It swims along.', zoom: 0.46, draw: koi('kohaku', false) },
  { name: 'A remote branch', about: 'As it was at your last fetch or push.', zoom: 0.46, draw: koi('kohaku', true) },
  { name: 'You', about: 'The dragonfly sits where you are. Git calls it HEAD.', zoom: 0.62, x: 6, draw: (ctx) => drawDragonfly(ctx, 0) },
  {
    name: 'Changed files',
    about: 'Pink changed, white new, brown deleted, red in conflict.',
    zoom: 0.9,
    draw(ctx) {
      for (const [x, y, turn, letter] of [
        [-14, -8, 0.4, 'M'],
        [10, -10, 2.2, '?'],
        [-8, 11, 5.2, 'D'],
        [15, 9, 3.6, 'U'],
      ]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        drawPetal(ctx, letter);
        ctx.restore();
      }
    },
  },
  {
    name: 'The next commit',
    about: 'A half-open leaf. Staged files gather in it.',
    zoom: 0.5,
    x: -14,
    draw(ctx) {
      drawPad(ctx, leaf, LEFT, 0.4, RADIUS * 0.92);
      ctx.translate(16, 0);
      ctx.rotate(0.6);
      drawPetal(ctx, 'M', 11);
    },
  },
  {
    name: 'A tag',
    about: 'A lotus. It never leaves its commit.',
    zoom: 0.44,
    draw(ctx) {
      drawPad(ctx, leaf, LEFT);
      ctx.translate(6, 4);
      drawLotus(ctx);
    },
  },
  { name: 'A stash', about: 'The turtle keeps your changes for later.', zoom: 0.52, draw: (ctx) => drawTurtle(ctx, 0) },
  {
    name: 'A lost commit',
    about: 'No branch has it, so it sinks. You can still get it back.',
    zoom: 0.42,
    draw(ctx) {
      ctx.globalAlpha = 0.38;
      drawPad(ctx, leaf, LEFT);
    },
  },
];

export function drawLegend(list) {
  const sharp = Math.min(window.devicePixelRatio || 1, 2);
  for (const { name, about, zoom, x = 0, draw } of THINGS) {
    const canvas = document.createElement('canvas');
    canvas.width = 58 * sharp;
    canvas.height = 46 * sharp;
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    ctx.setTransform(zoom * sharp, 0, 0, zoom * sharp, canvas.width / 2 + x * zoom * sharp, canvas.height / 2);
    const paint = () => {
      ctx.save();
      draw(ctx);
      ctx.restore();
    };
    canvas.addEventListener('contextrestored', () => {
      ctx.setTransform(zoom * sharp, 0, 0, zoom * sharp, canvas.width / 2 + x * zoom * sharp, canvas.height / 2);
      paint();
    });
    paint();
    const row = document.createElement('div');
    const title = document.createElement('dt');
    title.append(canvas, name);
    row.append(title, Object.assign(document.createElement('dd'), { textContent: about }));
    list.append(row);
  }
}
