// Small maths used all over the pond.

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);

// Moves toward a goal, fast at first. Same speed on a 60 Hz and a 144 Hz screen.
export const ease = (value, goal, dt, speed) => goal + (value - goal) * Math.exp(-dt * speed);

export const at = (x, y, angle, distance) => ({ x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance });

// Angles from 0 to a full turn, and from half a turn left to half a turn right.
export const turn = (angle) => ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
export const wrap = (angle) => turn(angle + Math.PI) - Math.PI;

// The same text always gives the same numbers, so a branch keeps its koi and a
// commit keeps its pad.
export function seeded(text) {
  let seed = 2166136261;
  for (const letter of text) seed = Math.imul(seed ^ letter.codePointAt(0), 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// A bent path you can walk along by distance.
export function bend(...points) {
  const [a, b, c, d] = points;
  const steps = [];
  let length = 0;
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const u = 1 - t;
    const mixOf = (key) => u ** 3 * a[key] + 3 * u * u * t * b[key] + 3 * u * t * t * c[key] + t ** 3 * d[key];
    const step = { x: mixOf('x'), y: mixOf('y') };
    if (i) length += Math.hypot(step.x - steps[i - 1].x, step.y - steps[i - 1].y);
    steps.push({ ...step, length });
  }
  return {
    length,
    walk(distance) {
      const next = steps.findIndex((step) => step.length >= distance);
      if (next <= 0) return next ? steps.at(-1) : steps[0];
      const from = steps[next - 1];
      const to = steps[next];
      const t = (distance - from.length) / (to.length - from.length || 1);
      return { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) };
    },
  };
}
