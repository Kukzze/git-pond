// Shows every kind of koi next to each other. Good for looking at a new one.

import { createKoi, KINDS } from './koi.js';

const WIDTH = 230;
const HEIGHT = 130;
const ZOOM = 1.75;
const sharp = Math.min(window.devicePixelRatio || 1, 2);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const tanks = Object.keys(KINDS).map((kind) => {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * sharp;
  canvas.height = HEIGHT * sharp;
  const name = document.createElement('figcaption');
  // kiUtsuri is called ki utsuri
  name.textContent = kind.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
  figure.append(canvas, name);
  document.querySelector('main').append(figure);

  const koi = createKoi({ name: kind, kind, still: true, x: 0, y: 0 });
  koi.put({ x: 4, y: -3 });
  koi.alpha = 1;
  return { koi, ctx: canvas.getContext('2d') };
});

function draw(time, dt) {
  for (const { koi, ctx } of tanks) {
    koi.step(dt, time);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, WIDTH * sharp, HEIGHT * sharp);
    ctx.setTransform(ZOOM * sharp, 0, 0, ZOOM * sharp, (WIDTH / 2) * sharp, (HEIGHT / 2) * sharp);
    koi.shadow(ctx);
    koi.draw(ctx);
  }
}

let last = performance.now();
if (still) draw(0, 0.016);
else {
  requestAnimationFrame(function tick(now) {
    draw(now / 1000, Math.min(0.05, (now - last) / 1000));
    last = now;
    requestAnimationFrame(tick);
  });
}
