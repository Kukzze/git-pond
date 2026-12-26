// A plum branch hangs into the picture. It blooms in winter, and the petals of
// your changed files fall from it. Places are pixels from the top right corner.

import { at, clamp, mix, seeded } from './maths.js';

// Where the petals let go.
export const TREE = { x: -215, y: 95 };

export const treeSize = (width) => clamp(width / 1150, 0.5, 1.15);

const LIMBS = [
  {
    from: 15,
    to: 2.6,
    points: [
      [30, 104],
      [-52, 82],
      [-112, 94],
      [-182, 63],
      [-256, 73],
      [-318, 50],
      [-352, 53],
    ],
  },
  {
    from: 7,
    to: 1.5,
    points: [
      [-104, 92],
      [-146, 124],
      [-204, 134],
      [-243, 163],
      [-279, 168],
    ],
  },
  {
    from: 8,
    to: 2.4,
    points: [
      [-46, 84],
      [-84, 46],
      [-131, 22],
      [-164, -14],
    ],
  },
  {
    from: 4.4,
    to: 1.2,
    points: [
      [-178, 65],
      [-205, 32],
      [-226, 21],
      [-247, -4],
    ],
  },
  {
    from: 3.2,
    to: 1.1,
    points: [
      [-250, 73],
      [-284, 99],
      [-314, 104],
    ],
  },
  {
    from: 2.6,
    to: 1,
    points: [
      [-198, 133],
      [-216, 172],
      [-212, 196],
    ],
  },
];

const FLOWERS = [
  [-352, 52, 1],
  [-322, 40, 0.72],
  [-296, 62, 0.9],
  [-316, 105, 1.02],
  [-282, 95, 0.62],
  [-281, 170, 1],
  [-246, 158, 0.78],
  [-212, 198, 0.92],
  [-219, 168, 0.66],
  [-204, 128, 0.94],
  [-150, 120, 0.72],
  [-228, 18, 0.98],
  [-206, 40, 0.66],
  [-240, 78, 0.62],
  [-130, 20, 0.95],
  [-94, 50, 0.7],
  [-166, 74, 0.8],
  [-60, 92, 0.75],
];
const BUDS = [
  [-369, 47],
  [-330, 98],
  [-296, 176],
  [-263, 152],
  [-204, 210],
  [-251, -2],
  [-187, 24],
  [-176, 139],
  [-112, 7],
  [-271, 60],
  [-118, 104],
];

const BARK = '#4b3529';
const BARK_LIGHT = '#8a6a4c';
const INK = '#1b1410';

// The whole tree as one picture, for a pond this wide.
export function paintTree(width, sharp) {
  const size = treeSize(width);
  const canvas = document.createElement('canvas');
  const tree = { canvas, width: 390 * size, height: 225 * size };
  canvas.width = Math.ceil(tree.width * sharp);
  canvas.height = Math.ceil(tree.height * sharp);
  const paper = canvas.getContext('2d');
  paper.setTransform(size * sharp, 0, 0, size * sharp, canvas.width, 0);
  drawTree(paper);
  return tree;
}

function drawTree(ctx) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const limb of LIMBS) drawLimb(ctx, limb);
  for (const [x, y] of BUDS) drawBud(ctx, x, y);
  for (const [x, y, size] of FLOWERS) drawFlower(ctx, x, y, size * 11);
  ctx.restore();
}

function drawLimb(ctx, { from, to, points }) {
  const spine = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    for (let step = 0; step < 6; step++) {
      const t = step / 6;
      const curve = (k) =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      spine.push({ x: curve(0), y: curve(1) });
    }
  }
  spine.push({ x: points.at(-1)[0], y: points.at(-1)[1] });

  const random = seeded(`${points}`);
  const sides = [[], []];
  spine.forEach((spot, i) => {
    const next = spine[i + 1] ?? spot;
    const last = spine[i - 1] ?? spot;
    const across = Math.atan2(next.y - last.y, next.x - last.x) + Math.PI / 2;
    // Old wood is knotty.
    const half = (mix(from, to, i / (spine.length - 1)) / 2) * (0.88 + random() * 0.3);
    sides[0].push(at(spot.x, spot.y, across, half));
    sides[1].unshift(at(spot.x, spot.y, across, -half));
  });
  ctx.beginPath();
  for (const { x, y } of sides.flat()) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = BARK;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Light falls on the upper side.
  ctx.beginPath();
  for (const [i, { x, y }] of spine.entries()) if (i % 7 !== 6) ctx[i % 7 ? 'lineTo' : 'moveTo'](x, y - mix(from, to, i / spine.length) * 0.2);
  ctx.strokeStyle = BARK_LIGHT;
  ctx.lineWidth = Math.max(0.7, to * 0.6);
  ctx.stroke();
}

function drawFlower(ctx, x, y, size) {
  const random = seeded(`${x} ${y}`);
  const start = random() * 6.28;
  ctx.save();
  ctx.translate(x, y);
  // Most look straight at you, some lean away.
  ctx.rotate(random() * 3);
  ctx.scale(1, 0.78 + random() * 0.22);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = '#8c3b52';
  for (let i = 0; i < 5; i++) {
    const petal = at(0, 0, start + (i / 5) * 6.283, size * 0.56);
    ctx.beginPath();
    ctx.arc(petal.x, petal.y, size * 0.47, 0, 7);
    ctx.fillStyle = i % 2 ? '#f9d3d6' : '#f4b9c2';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.34, 0, 7);
  ctx.fillStyle = '#f7c9ce';
  ctx.fill();
  ctx.strokeStyle = '#a63a4e';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const tip = at(0, 0, start + i * 0.7, size * (0.42 + random() * 0.18));
    ctx.moveTo(0, 0);
    ctx.lineTo(tip.x, tip.y);
  }
  ctx.stroke();
  ctx.fillStyle = '#eab843';
  for (let i = 0; i < 9; i++) {
    const tip = at(0, 0, start + i * 0.7, size * 0.54);
    ctx.fillRect(tip.x - 0.7, tip.y - 0.7, 1.4, 1.4);
  }
  ctx.restore();
}

function drawBud(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, 7);
  ctx.fillStyle = '#d8576b';
  ctx.fill();
  ctx.strokeStyle = '#5c1c2b';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 1.6, y + 1, 1.7, 0, 7);
  ctx.fillStyle = '#6d2a2a';
  ctx.fill();
}
