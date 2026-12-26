// Everything that floats: pads, the bud of the next commit, lotus flowers and petals.

import { at, clamp, seeded, smooth, turn, wrap } from './maths.js';

export const RADIUS = 42;
const NOTCH = 0.21;

const TONES = [
  { light: '#bccb83', main: '#93ae64', dark: '#64874f', ink: '#1c3a2c' },
  { light: '#aac487', main: '#7fa263', dark: '#547c50', ink: '#19372d' },
  { light: '#cccd87', main: '#a8b062', dark: '#76874b', ink: '#2b3b24' },
  { light: '#9dbe90', main: '#6f986b', dark: '#48735b', ink: '#16342d' },
];

// What a commit's pad looks like never changes, so work it out once.
export function padLook(id) {
  const random = seeded(id);
  return {
    tone: TONES[Math.floor(random() * TONES.length)],
    rusty: random() < 0.35,
    wave: random() * 6.28,
    size: 0.95 + random() * 0.1,
    drops: Array.from({ length: Math.floor(random() * 3.2) }, () => ({
      angle: random() * 6.28,
      far: 0.3 + random() * 0.42,
      size: 1.6 + random() * 2,
    })),
  };
}

// A new pad starts as a folded leaf and opens in about a second.
export function padTime(age) {
  const t = clamp(age / 1.1, 0, 1);
  return { open: t === 1 ? 1 : 0.4 + 0.6 * smooth(t), size: 0.5 + 0.5 * (1 - (1 - t) ** 3) + 0.07 * Math.sin(Math.PI * t) };
}

// A sunk pad lies a bit lower and drifts.
export const placeOf = ({ x, y, depth, look }, time) => ({
  x: x + depth * (7 + 2 * Math.sin(time * 0.3 + look.wave)),
  y: y + depth * (12 + 2 * Math.cos(time * 0.27 + look.wave)),
});

// The stem runs under water from the parent to the pad.
export function drawStem(ctx, from, to, { angle, grown, alpha, thin = false, seed = 0 }) {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  const near = at(to.x, to.y, angle, far * 0.4);
  const paint = (color) => {
    if (!from.ending) return color;
    const fade = ctx.createLinearGradient(from.x, 0, to.x - RADIUS, 0);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(1, color);
    return fade;
  };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  if (grown < 1) ctx.setLineDash([far * 1.2 * grown, far * 3]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.bezierCurveTo(from.x + far * 0.4, from.y + 11 * Math.sin(seed), near.x, near.y + 11 * Math.cos(seed), to.x, to.y);
  for (const [color, width] of [
    ['#0a2a2e', thin ? 5.5 : 8.5],
    ['#5d8453', thin ? 3 : 5.4],
    ['#a3bf7c', 1.3],
  ]) {
    ctx.strokeStyle = paint(color);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.restore();
}

// A notch opens toward every parent: a merge has two, the very first commit has
// none. `open` goes from a folded leaf (0) to a flat pad (1).
function edge(look, notches, open, radius) {
  const start = notches[0] ?? Math.PI;
  const angles = new Set(Array.from({ length: 41 }, (_, i) => start + (i / 40) * Math.PI * 2));
  for (const notch of notches) {
    const from = start + turn(notch - start);
    for (const part of [-1.1, -0.8, -0.5, -0.25, -0.08, 0, 0.08, 0.25, 0.5, 0.8, 1.1]) {
      const angle = from + part * NOTCH;
      if (angle >= start && angle <= start + Math.PI * 2) angles.add(angle);
      if (from === start) angles.add(angle + (part < 0 ? Math.PI * 2 : 0));
    }
  }
  const middle = start + Math.PI;
  const points = [...angles]
    .sort((a, b) => a - b)
    .map((angle) => {
      const gap = Math.min(NOTCH, ...notches.map((notch) => Math.abs(wrap(angle - notch)))) / NOTCH;
      const cut = notches.length ? 0.14 + 0.86 * smooth(clamp(gap, 0, 1)) ** 0.55 : 1;
      const wobble = 1 + 0.018 * Math.sin(3 * angle + look.wave) + 0.01 * Math.sin(7 * angle + look.wave * 2);
      return at(0, 0, middle + (angle - middle) * open, radius * look.size * cut * wobble);
    });
  if (open < 0.999 && !notches.length) points.push({ x: 0, y: 0 });
  return points;
}

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach((point, i) => {
    const next = points[(i + 1) % points.length];
    const last = points.at(-1);
    if (!i) ctx.moveTo((point.x + last.x) / 2, (point.y + last.y) / 2);
    ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  });
  ctx.closePath();
}

export function padShape(ctx, look, notches, open = 1, radius = RADIUS) {
  trace(ctx, edge(look, notches, clamp(open, 0.09, 1), radius));
}

export function drawPad(ctx, look, notches, open = 1, radius = RADIUS) {
  const { tone } = look;
  ctx.save();
  ctx.lineJoin = 'round';
  padShape(ctx, look, notches, open, radius);
  const shade = ctx.createLinearGradient(-radius * 0.7, -radius * 0.8, radius * 0.6, radius * 0.9);
  shade.addColorStop(0, tone.light);
  shade.addColorStop(0.42, tone.main);
  shade.addColorStop(1, tone.dark);
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.save();
  ctx.clip();

  ctx.beginPath();
  const start = (notches[0] ?? Math.PI) + Math.PI;
  for (let i = -6; i <= 6; i++) {
    const angle = start + (i / 6.5) * Math.PI * clamp(open, 0.09, 1);
    if (open > 0.9 && notches.slice(1).some((notch) => Math.abs(wrap(angle - notch)) < NOTCH * 1.3)) continue;
    const from = at(0, 0, angle, radius * 0.1);
    const fork = at(0, 0, angle, radius * 0.56);
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(fork.x, fork.y);
    for (const side of [-0.13, 0.13]) {
      const end = at(0, 0, angle + side * clamp(open, 0.2, 1), radius * 0.9);
      ctx.moveTo(fork.x, fork.y);
      ctx.quadraticCurveTo(...Object.values(at(0, 0, angle + side * 0.3, radius * 0.74)), end.x, end.y);
    }
  }
  ctx.strokeStyle = tone.light;
  ctx.globalAlpha *= 0.62;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();

  if (look.rusty || !notches.length) {
    padShape(ctx, look, notches, open, radius - 2.4);
    ctx.strokeStyle = notches.length ? '#a9603c' : tone.light;
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.lineWidth = notches.length ? 1.8 : 3.4;
    ctx.stroke();
    ctx.restore();
  }
  padShape(ctx, look, notches, open, radius);
  ctx.strokeStyle = tone.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (open > 0.95) for (const drop of look.drops) dew(ctx, drop, radius);
  ctx.restore();
}

function dew(ctx, { angle, far, size }, radius) {
  const { x, y } = at(0, 0, angle, far * radius);
  ctx.beginPath();
  ctx.arc(x, y, size, 0, 7);
  ctx.fillStyle = 'rgba(235, 250, 240, 0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - size * 0.3, y - size * 0.35, size * 0.38, 0, 7);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fill();
}

const RINGS = [
  { petals: 8, length: 21, wide: 6.4, turn: 0, color: '#f0a3ae' },
  { petals: 8, length: 16, wide: 5.6, turn: 0.39, color: '#f7c8cb' },
  { petals: 6, length: 10.5, wide: 4.4, turn: 0.2, color: '#fdeae6' },
];

export function drawLotus(ctx, open = 1) {
  ctx.save();
  ctx.lineWidth = 0.8;
  for (const ring of RINGS) {
    for (let i = 0; i < ring.petals; i++) {
      ctx.save();
      ctx.rotate(ring.turn + (i / ring.petals) * Math.PI * 2);
      const length = ring.length * open;
      ctx.beginPath();
      ctx.moveTo(1.5, 0);
      ctx.bezierCurveTo(length * 0.35, -ring.wide * open, length * 0.8, -ring.wide * 0.75 * open, length, 0);
      ctx.bezierCurveTo(length * 0.8, ring.wide * 0.75 * open, length * 0.35, ring.wide * open, 1.5, 0);
      ctx.fillStyle = ring.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(122, 44, 66, 0.65)';
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.beginPath();
  ctx.arc(0, 0, 3.4 * open, 0, 7);
  ctx.fillStyle = '#eab843';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 66, 16, 0.8)';
  ctx.stroke();
  ctx.restore();
}

// One petal is one changed file.
const PETALS = {
  M: { fill: '#f4b3bd', line: '#8c3b52' },
  A: { fill: '#fdf6ee', line: '#7d6a70' },
  '?': { fill: '#fdf6ee', line: '#7d6a70' },
  D: { fill: '#a67648', line: '#4b3120' },
  U: { fill: '#dd3f2b', line: '#4e120b' },
};

export function drawPetal(ctx, letter, size = 9) {
  const { fill, line } = PETALS[letter] ?? PETALS.M;
  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.bezierCurveTo(-size * 0.5, -size * 0.95, size * 0.7, -size * 0.9, size, -size * 0.28);
  ctx.lineTo(size * 0.72, 0);
  ctx.lineTo(size, size * 0.28);
  ctx.bezierCurveTo(size * 0.7, size * 0.9, -size * 0.5, size * 0.95, -size, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.7, 0);
  ctx.quadraticCurveTo(0, -size * 0.12, size * 0.45, 0);
  ctx.globalAlpha *= 0.4;
  ctx.stroke();
}
