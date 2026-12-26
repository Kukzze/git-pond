// How the dragonfly and the turtles get around: along a bent path, then rest.

import { bend, clamp, ease, smooth, wrap } from './maths.js';

export function createTraveller({ x, y, rest = 0, speed, lift }) {
  let path = null;
  let went = 0;
  let wait = 0;
  let next = null;

  const me = {
    x,
    y,
    angle: rest,
    // 0 when it sits, 1 when it is on its way.
    haste: 0,
    goal: { x, y },
    get busy() {
      return Boolean(path || next);
    },

    go(goal, delay = 0) {
      if (Math.hypot(goal.x - me.goal.x, goal.y - me.goal.y) < 1) return;
      me.goal = { x: goal.x, y: goal.y };
      next = me.goal;
      wait = delay;
    },

    put(goal) {
      Object.assign(me, { x: goal.x, y: goal.y, goal: { x: goal.x, y: goal.y } });
      path = next = null;
    },

    step(dt) {
      wait = Math.max(0, wait - dt);
      if (next && !wait) {
        const far = Math.hypot(next.x - me.x, next.y - me.y);
        const up = lift * (30 + Math.min(110, far * 0.3));
        const third = (next.x - me.x) / 3;
        path = bend({ x: me.x, y: me.y }, { x: me.x + third * 0.6, y: me.y + up }, { x: next.x - third * 0.6, y: next.y + up }, next);
        path.time = clamp(path.length / speed, 0.7, 2.6);
        went = 0;
        next = null;
      }
      if (path) {
        went = Math.min(1, went + dt / path.time);
        const spot = path.walk(path.length * smooth(went));
        const [dx, dy] = [spot.x - me.x, spot.y - me.y];
        if (Math.hypot(dx, dy) > 0.05) me.angle += wrap(Math.atan2(dy, dx) - me.angle) * (1 - Math.exp(-dt * 9));
        Object.assign(me, { x: spot.x, y: spot.y });
        if (went === 1) path = null;
      } else {
        me.angle += wrap(rest - me.angle) * (1 - Math.exp(-dt * 3));
      }
      me.haste = ease(me.haste, path ? 1 : 0, dt, path ? 12 : 4);
    },
  };
  return me;
}
