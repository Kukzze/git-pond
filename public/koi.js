// A koi seen from above. The body is a chain of joints that follows the nose, and
// everything you see is drawn along that chain. Want a new kind? Add it to KINDS.

import { at, bend, clamp, ease, mix, seeded, smooth } from './maths.js';

const JOINTS = 16;
const LENGTH = 86;
const GAP = LENGTH / (JOINTS - 1);
const HALF = 10.5;
// How wide the fish is at every joint, nose to tail.
const WIDTH = [0.34, 0.66, 0.86, 0.96, 1, 0.99, 0.95, 0.89, 0.81, 0.72, 0.62, 0.52, 0.42, 0.33, 0.27, 0.23];

const RED = '#d6402a';
const INK = '#262a33';
const CREAM = '#f7efe0';

// A mark goes from joint to joint. `side` pushes it left or right, `wide` 1 covers the back.
export const KINDS = {
  kohaku: {
    body: CREAM,
    marks: [
      [1.2, 4.2, 0, 0.8],
      [5.4, 9.2, -0.25, 1],
      [10.6, 12.8, 0.2, 0.9],
    ],
    color: RED,
  },
  ogon: { body: '#e9b13c', marks: [[2, 13, 0, 0.35]], color: '#f6d684' },
  showa: {
    rim: '#8199a6',
    body: INK,
    marks: [
      [1, 3.4, 0.3, 0.8],
      [5, 8.4, -0.4, 0.8],
      [9.6, 12, 0.3, 0.8],
    ],
    color: RED,
    second: [
      [3.6, 5.4, 0.7, 0.5],
      [8.4, 10, 0.5, 0.6],
      [12.4, 14, 0, 0.8],
    ],
    other: CREAM,
  },
  asagi: {
    body: '#a3bfcf',
    fins: '#e88450',
    marks: [[2.6, 13.8, 0, 0.74]],
    color: '#5580a0',
    second: [
      [1.4, 6.4, -1.4, 0.55],
      [1.4, 6.4, 1.4, 0.55],
    ],
    other: '#e06a38',
  },
  sanke: {
    late: true,
    body: CREAM,
    marks: [
      [1.4, 5, 0.2, 0.9],
      [7, 11.2, -0.2, 1],
    ],
    color: RED,
    second: [
      [5.2, 6.4, -0.7, 0.4],
      [8.2, 9.2, 0.8, 0.4],
      [11.8, 13, 0.4, 0.5],
    ],
    other: INK,
  },
  chagoi: { body: '#c08a52', marks: [[3, 12, 0, 0.5]], color: '#d9ac78' },
  kumonryu: {
    rim: '#8199a6',
    body: '#30343e',
    marks: [
      [0.4, 2.8, 0, 0.9],
      [5, 6.8, 0.8, 0.7],
      [7.4, 9.4, -0.8, 0.7],
      [11, 13.6, 0, 0.7],
    ],
    color: '#eee9df',
  },
  tancho: { late: true, body: CREAM, marks: [[1.3, 3.5, 0, 0.62]], color: RED },
  budo: {
    body: '#d9cfe0',
    marks: [
      [2.4, 5.6, -0.2, 0.9],
      [6.8, 9.6, 0.3, 0.9],
      [10.6, 12.6, -0.1, 0.8],
    ],
    color: '#7d4668',
  },
};

// main is always the red and white one. The others go by their name, or take the
// next kind that nobody has yet. The late ones look a lot like main, so they wait.
export function pickKind(name, used = new Set()) {
  if (/^(main|master)$/.test(name)) return 'kohaku';
  const kinds = Object.keys(KINDS).filter((kind) => kind !== 'kohaku' && !KINDS[kind].late);
  const start = Math.floor(seeded(name)() * kinds.length);
  const late = Object.keys(KINDS).filter((kind) => KINDS[kind].late);
  const order = [...kinds.slice(start), ...kinds.slice(0, start), ...late];
  return order.find((kind) => !used.has(kind)) ?? order[0];
}

export function createKoi({ name, kind, ghost = false, still = false, x, y }) {
  const random = seeded(name);
  const rest = mix(-0.16, 0.1, random());
  const habit = random() * 100;
  const { body, fins = body, rim = '#14202c', marks, color, second = [], other } = KINDS[kind];
  const joints = Array.from({ length: JOINTS }, (_, i) => ({ x: x - i * GAP, y }));
  let home = { x, y };
  let path = null;
  let went = 0;
  let wait = 0;
  let beat = habit;
  let energy = 0;
  let stroll = 6 + random() * 24;

  // Joints as they are drawn: the chain with the swing of the tail on it.
  function pose() {
    return joints.map((joint, i) => {
      const ahead = joints[Math.max(0, i - 1)];
      const behind = joints[Math.min(JOINTS - 1, i + 1)];
      const angle = Math.atan2(ahead.y - behind.y, ahead.x - behind.x);
      const swing = mix(2.6, 7, energy) * (i / JOINTS) ** 1.7 * Math.sin(beat - i * 0.5);
      return { ...at(joint.x, joint.y, angle + Math.PI / 2, swing), angle, half: WIDTH[i] * HALF };
    });
  }

  const koi = {
    kind,
    ghost,
    alpha: 0,
    goal: 1,
    get busy() {
      return Boolean(path) || wait > 0;
    },
    get home() {
      return home;
    },
    get back() {
      const joint = joints[4];
      const next = joints[5];
      return { x: joint.x, y: joint.y, angle: Math.atan2(joint.y - next.y, joint.x - next.x) };
    },
    get middle() {
      return joints[Math.floor(JOINTS / 2)];
    },

    // Be there right now, no swimming.
    put(place) {
      home = place;
      path = null;
      wait = 0;
      joints.forEach((joint, i) => Object.assign(joint, at(place.x + LENGTH / 2, place.y, rest + Math.PI, i * GAP)));
    },

    swim(place, delay = 0) {
      if (Math.hypot(place.x - home.x, place.y - home.y) < 1) return;
      home = place;
      wait = delay;
      path = null;
      koi.lost = true;
    },

    startle() {
      stroll = 0;
    },

    leave(delay = 0) {
      koi.gone = true;
      koi.swim({ x: home.x - 260, y: home.y + 220 }, delay);
    },

    step(dt, time) {
      koi.alpha = ease(koi.alpha, koi.gone && !wait ? 0 : 1, dt, koi.gone ? 1.6 : 3);
      wait = Math.max(0, wait - dt);
      if (koi.lost && !wait) {
        path = route(joints[0], joints[1], at(home.x + LENGTH / 2, home.y, 0, 0), rest);
        went = 0;
        koi.lost = false;
      }
      stroll -= dt;
      if (stroll < 0 && !path && !ghost && !still) {
        stroll = 14 + random() * 26;
        path = round(joints[0], rest, random() < 0.5 ? 1 : 1.4);
        went = 0;
      }

      energy = ease(energy, path ? 1 : 0, dt, path ? 6 : 1.6);
      beat += dt * mix(2.6, 13, energy);
      const nose = joints[0];
      if (path) {
        went += dt / path.time;
        Object.assign(nose, path.walk(path.length * smooth(clamp(went, 0, 1)) ** 0.9));
        if (went >= 1) path = null;
      } else {
        const float = at(home.x + LENGTH / 2, home.y, time * 0.5 + habit, 2.4);
        nose.x = ease(nose.x, float.x, dt, 2);
        nose.y = ease(nose.y, float.y, dt, 2);
      }
      for (let i = 1; i < JOINTS; i++) {
        const joint = joints[i];
        if (!path) {
          const straight = at(nose.x, nose.y, rest + Math.PI + 0.05 * Math.sin(time * 0.6 + habit), i * GAP);
          joint.x = ease(joint.x, straight.x, dt, 1.8);
          joint.y = ease(joint.y, straight.y, dt, 1.8);
        }
        const ahead = joints[i - 1];
        const angle = Math.atan2(joint.y - ahead.y, joint.x - ahead.x);
        Object.assign(joint, at(ahead.x, ahead.y, angle, GAP));
      }
    },

    shadow(ctx) {
      if (ghost) return;
      ctx.save();
      ctx.globalAlpha = 0.3 * koi.alpha;
      ctx.translate(9, 17);
      ctx.fillStyle = '#03131f';
      outline(ctx, pose());
      ctx.fill();
      ctx.restore();
    },

    draw(ctx) {
      const spine = pose();
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.globalAlpha = koi.alpha * (ghost ? 0.5 : 1);
      const skin = ghost ? '#b9d3da' : body;
      const web = ghost ? skin : fins;
      const line = ghost ? '#e6f3f2' : rim;

      tail(ctx, spine, web, line, beat, energy);
      for (const side of [-1, 1]) {
        const row = 0.28 * Math.sin(beat * 0.45 + side) * mix(1, 0.3, energy);
        fin(ctx, spine[4], side, 19, mix(2.15, 2.6, energy) + row, web, line);
        fin(ctx, spine[9], side, 10, 2.55 + row * 0.5, web, line);
      }

      outline(ctx, spine);
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.save();
      ctx.clip();
      if (ghost) ctx.globalAlpha *= 0.4;
      for (const each of marks) mark(ctx, spine, each, color, habit);
      for (const each of second) mark(ctx, spine, each, other, habit + 3);
      ctx.globalAlpha = koi.alpha * 0.2;
      along(ctx, spine, 1, 13, -0.35);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();

      outline(ctx, spine);
      ctx.strokeStyle = line;
      ctx.lineWidth = 1;
      ctx.stroke();

      // The fin on its back leans with the tail.
      along(ctx, spine, 5, 10, 0.12 * Math.sin(beat - 3));
      ctx.lineWidth = 2;
      ctx.globalAlpha *= 0.45;
      ctx.stroke();
      ctx.globalAlpha = koi.alpha * (ghost ? 0.5 : 1);
      face(ctx, spine, line);
      ctx.restore();
    },
  };
  return koi;
}

// From where it is to its new place. If that is behind it, it turns around in the open water below.
function route(nose, neck, goal, rest) {
  const heading = Math.atan2(nose.y - neck.y, nose.x - neck.x);
  const distance = Math.hypot(goal.x - nose.x, goal.y - nose.y);
  const reach = clamp(distance * 0.42, 50, 190);
  const behind = goal.x < nose.x + 30;
  const low = behind ? 70 + Math.min(70, distance * 0.16) : 0;
  const first = at(nose.x, nose.y, heading, behind ? 90 : reach);
  const last = at(goal.x, goal.y, rest + Math.PI, behind ? 130 : reach);
  const path = bend({ ...nose }, { x: first.x, y: first.y + low }, { x: last.x, y: last.y + low }, goal);
  return { ...path, time: clamp(path.length / 250, 1, 3) };
}

// Once in a while a koi swims a small round, for no reason.
function round(nose, rest, wide) {
  const far = at(nose.x, nose.y, rest, 120 * wide);
  const back = at(nose.x, nose.y, rest + Math.PI, 150 * wide);
  const path = bend({ ...nose }, { x: far.x, y: far.y + 70 * wide }, { x: back.x, y: back.y + 80 * wide }, { ...nose });
  return { ...path, time: path.length / 85 };
}

function outline(ctx, spine) {
  const sides = [...spine.map((joint) => edge(joint, 1)), ...spine.map((joint) => edge(joint, -1)).reverse()];
  const nose = at(spine[0].x, spine[0].y, spine[0].angle, 3.5);
  ctx.beginPath();
  ctx.moveTo(nose.x, nose.y);
  sides.forEach((point, i) => {
    const next = sides[i + 1] ?? nose;
    ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  });
  ctx.closePath();
}

const edge = (joint, side, share = 1) => at(joint.x, joint.y, joint.angle + (Math.PI / 2) * side, joint.half * share);

function between(spine, t) {
  const i = clamp(Math.floor(t), 0, JOINTS - 2);
  const [a, b] = [spine[i], spine[i + 1]];
  const f = t - i;
  return { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), angle: a.angle, half: mix(a.half, b.half, f) };
}

function along(ctx, spine, from, to, side) {
  ctx.beginPath();
  for (let i = from; i <= to; i++) {
    const point = edge(spine[i], 1, side);
    if (i === from) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
}

// Marks have wobbly edges, nobody painted them with a ruler.
function mark(ctx, spine, [from, to, side, wide], color, habit) {
  const steps = 9;
  const points = [];
  for (const edgeSide of [1, -1]) {
    for (let i = 0; i <= steps; i++) {
      const u = edgeSide === 1 ? i / steps : 1 - i / steps;
      const wobble = 1 + 0.16 * Math.sin(u * 9 + habit + edgeSide * 2);
      const share = side + edgeSide * wide * 1.15 * Math.sin(Math.PI * clamp(u, 0.04, 0.96)) ** 0.45 * wobble;
      points.push(edge(between(spine, mix(from, to, u)), 1, share));
    }
  }
  ctx.beginPath();
  points.forEach((point, i) => {
    const next = points[(i + 1) % points.length];
    if (!i) ctx.moveTo((point.x + points.at(-1).x) / 2, (point.y + points.at(-1).y) / 2);
    ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  });
  ctx.fillStyle = color;
  ctx.fill();
}

function fin(ctx, joint, side, length, open, skin, line) {
  const base = edge(joint, side, 0.8);
  const root = at(base.x, base.y, joint.angle + Math.PI, length * 0.36);
  const angle = joint.angle + open * side;
  const tip = at(base.x, base.y, angle, length);
  const low = at(base.x, base.y, angle + 0.55 * side, length * 0.86);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.quadraticCurveTo(...Object.values(at(base.x, base.y, angle - 0.35 * side, length * 0.7)), tip.x, tip.y);
  ctx.quadraticCurveTo(...Object.values(at(base.x, base.y, angle + 0.3 * side, length * 1.04)), low.x, low.y);
  ctx.quadraticCurveTo(...Object.values(at(root.x, root.y, angle + 0.3 * side, length * 0.3)), root.x, root.y);
  ctx.closePath();
  sheer(ctx, skin, line);
  rays(
    ctx,
    base,
    [-0.12, 0.14, 0.38].map((turn) => at(base.x, base.y, angle + turn * side, length * 0.84)),
  );
}

function tail(ctx, spine, skin, line, beat, energy) {
  const end = spine.at(-1);
  const angle = end.angle + Math.PI + mix(0.16, 0.42, energy) * Math.sin(beat - JOINTS * 0.5 - 0.9);
  const tips = [-1, 1].map((side) => at(end.x, end.y, angle + 0.52 * side, 29));
  const fork = at(end.x, end.y, angle, 17);
  const [left, right] = [-1, 1].map((side) => at(end.x, end.y, angle + (Math.PI / 2) * side, end.half * 1.1));
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.quadraticCurveTo(...Object.values(at(end.x, end.y, angle - 0.75, 15)), tips[0].x, tips[0].y);
  ctx.quadraticCurveTo(...Object.values(at(end.x, end.y, angle - 0.22, 24)), fork.x, fork.y);
  ctx.quadraticCurveTo(...Object.values(at(end.x, end.y, angle + 0.22, 24)), tips[1].x, tips[1].y);
  ctx.quadraticCurveTo(...Object.values(at(end.x, end.y, angle + 0.75, 15)), right.x, right.y);
  ctx.closePath();
  sheer(ctx, skin, line);
  rays(
    ctx,
    end,
    [-0.42, -0.24, 0.24, 0.42].map((turn) => at(end.x, end.y, angle + turn, 23)),
  );
}

// Fins let some water through.
function sheer(ctx, skin, line) {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.72;
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.globalAlpha = alpha * 0.6;
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.globalAlpha = alpha;
}

function rays(ctx, from, ends) {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.28;
  ctx.beginPath();
  for (const end of ends) {
    ctx.moveTo(mix(from.x, end.x, 0.25), mix(from.y, end.y, 0.25));
    ctx.lineTo(end.x, end.y);
  }
  ctx.stroke();
  ctx.globalAlpha = alpha;
}

function face(ctx, spine, line) {
  const nose = at(spine[0].x, spine[0].y, spine[0].angle, 2);
  ctx.beginPath();
  for (const side of [-1, 1]) {
    const start = at(nose.x, nose.y, spine[0].angle + side * 1.2, 2.4);
    const end = at(start.x, start.y, spine[0].angle + side * 0.8, 4.5);
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  for (const side of [-1, 1]) {
    const eye = edge(spine[2], side, 0.8);
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, 1.5, 0, 7);
    ctx.fillStyle = line;
    ctx.fill();
  }
}
