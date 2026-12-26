// The dragonfly is HEAD, the turtle carries a stash.

import { at, mix } from './maths.js';

const WINGS = [
  { x: 4, turn: 1.42, length: 33, wide: 5.4 },
  { x: -0.5, turn: 1.84, length: 31, wide: 6.6 },
];

// Drawn looking right. `flap` 0 is sitting still, 1 is flying.
export function drawDragonfly(ctx, time, flap = 0) {
  ctx.save();
  ctx.lineCap = 'round';
  const beat = flap > 0.05 ? Math.sin(time * 70) * 0.34 * flap : 0.05 * Math.max(0, Math.sin(time * 1.7)) ** 12;
  for (const side of [-1, 1]) {
    for (const wing of WINGS) {
      const angle = side * (wing.turn + beat * (wing.x > 0 ? 1 : -1));
      ctx.save();
      ctx.translate(wing.x, side * 2);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(wing.length * 0.35, -wing.wide * 0.65, wing.length * 0.85, -wing.wide * 0.9, wing.length, -wing.wide * 0.1);
      ctx.bezierCurveTo(wing.length * 0.95, wing.wide * 0.7, wing.length * 0.4, wing.wide * 0.8, 0, 0);
      ctx.fillStyle = 'rgba(238, 248, 250, 0.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(18, 28, 38, 0.75)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.quadraticCurveTo(wing.length * 0.5, -wing.wide * 0.25, wing.length * 0.94, -wing.wide * 0.1);
      ctx.moveTo(wing.length * 0.4, -wing.wide * 0.55);
      ctx.lineTo(wing.length * 0.52, wing.wide * 0.55);
      ctx.moveTo(wing.length * 0.66, -wing.wide * 0.6);
      ctx.lineTo(wing.length * 0.74, wing.wide * 0.45);
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.fillStyle = '#1b2230';
      ctx.fillRect(wing.length * 0.82, -wing.wide * 0.66, 3.6, 1.7);
      ctx.restore();
    }
  }

  // Black and yellow, like the big ones that patrol real ponds.
  ctx.strokeStyle = '#191d26';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.quadraticCurveTo(-18, 1.2 * Math.sin(time * 0.9), -31, 0);
  ctx.stroke();
  ctx.fillStyle = '#f2c230';
  for (let i = 0; i < 6; i++) ctx.fillRect(-9 - i * 4, -2.1, 1.6, 4.2);
  ctx.fillStyle = '#191d26';
  ctx.beginPath();
  ctx.ellipse(3, 0, 7, 4.6, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = '#f2c230';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0.4, -3.4);
  ctx.lineTo(3.4, 3.6);
  ctx.moveTo(4.6, -3.6);
  ctx.lineTo(7, 2.6);
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(12, side * 2.5, 3.2, 2.9, side * 0.4, 0, 7);
    ctx.fillStyle = '#2f9d6b';
    ctx.fill();
    ctx.strokeStyle = '#0e2a20';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

export function shadeDragonfly(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(-12, 0, 23, 3.6, 0, 0, 7);
  for (const side of [-1, 1]) {
    for (const wing of WINGS) {
      const middle = at(wing.x, side * 2, side * wing.turn, wing.length / 2);
      ctx.moveTo(middle.x, middle.y);
      ctx.ellipse(middle.x, middle.y, wing.length / 2, wing.wide * 0.7, side * wing.turn, 0, 7);
    }
  }
  ctx.fillStyle = 'rgba(5, 24, 28, 0.2)';
  ctx.fill();
  ctx.restore();
}

const SHELL = '#7c7440';
const SHELL_LIGHT = '#b3a45c';
const SKIN = '#93a262';
const LINE = '#262a1b';

// Drawn looking right, a bit bigger than a koi is wide.
export function drawTurtle(ctx, time, haste = 0) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.2;
  const row = Math.sin(time * mix(1.6, 5, haste));
  const limb = (x, y, turn, length, wide) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.moveTo(-2, -wide * 0.7);
    ctx.quadraticCurveTo(length * 0.7, -wide, length, -wide * 0.1);
    ctx.quadraticCurveTo(length * 0.7, wide * 0.95, -2, wide * 0.7);
    ctx.fillStyle = SKIN;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  for (const side of [-1, 1]) {
    limb(14, side * 15, side * (1.05 + row * 0.3), 22, 6.5);
    limb(-17, side * 13, side * (2.35 - row * 0.22), 15, 5.5);
  }
  limb(-27, 0, Math.PI + row * 0.12, 9, 2.6);
  limb(24, 0, row * 0.07, 17, 6.4);
  for (const side of [-1, 1]) {
    const eye = at(24, 0, row * 0.07 + side * 0.32, 12.5);
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, 1.4, 0, 7);
    ctx.fillStyle = LINE;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 24, 0, 0, 7);
  ctx.fillStyle = SHELL;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Five plates down the middle, ribs to the rim.
  ctx.strokeStyle = SHELL_LIGHT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const x of [-22, -9, 4, 17]) {
    ctx.moveTo(x, -8);
    ctx.lineTo(x + 6, 0);
    ctx.lineTo(x, 8);
    for (const side of [-1, 1]) {
      ctx.moveTo(x, side * 8);
      ctx.lineTo(x * 1.25, side * 26);
    }
  }
  ctx.moveTo(-26, -8);
  ctx.lineTo(24, -8);
  ctx.moveTo(-26, 8);
  ctx.lineTo(24, 8);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 24, 0, 0, 7);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 26.5, 20.5, 0, 0, 7);
  ctx.strokeStyle = SHELL_LIGHT;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
