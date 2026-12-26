// Which part of the pond you see. It follows what happens until you drag or zoom.

import { clamp, ease } from './maths.js';

const CLOSEST = 1.9;
const FURTHEST = 0.3;
// So close that you can read the messages. Closer still when everything fits.
const READABLE = 0.5;
const READABLE_ON_A_PHONE = 0.4;
const NORMAL = 0.92;
const CLOSE = 1.25;

export function createCamera() {
  const goal = { x: 0, y: 0, zoom: 1 };
  const camera = {
    x: 0,
    y: 0,
    zoom: 1,
    width: 1,
    height: 1,
    // Screen edges that are covered by text.
    inset: { top: 0, right: 0, bottom: 0, left: 0 },
    free: false,

    toWorld: (x, y) => ({ x: (x - camera.width / 2) / camera.zoom + camera.x, y: (y - camera.height / 2) / camera.zoom + camera.y }),
    toScreen: (x, y) => ({ x: (x - camera.x) * camera.zoom + camera.width / 2, y: (y - camera.y) * camera.zoom + camera.height / 2 }),

    // Is this place in the picture?
    sees({ x, y }, margin = 90) {
      const spot = camera.toScreen(x, y);
      const extra = margin * camera.zoom;
      return spot.x > -extra && spot.y > -extra && spot.x < camera.width + extra && spot.y < camera.height + extra;
    },

    // Shows everything if it fits. If not, what just changed. If that is too much
    // as well, only you. The past runs out of the picture on the left.
    aim(all, changed, you) {
      const { inset } = camera;
      const room = { width: camera.width - inset.left - inset.right, height: camera.height - inset.top - inset.bottom };
      const fit = (box) => Math.min(room.width / (box.right - box.left), room.height / (box.bottom - box.top));
      const least = camera.width < 560 ? READABLE_ON_A_PHONE : READABLE;
      const box = [all, changed].find((each) => fit(each) >= least) ?? you;
      goal.zoom = clamp(fit(box), least, box === all ? CLOSE : NORMAL);
      const half = room.width / goal.zoom / 2;
      const right = Math.min(all.right, box.right + half / 2);
      const x = box === all ? (box.left + box.right) / 2 : Math.min(box.left + half, Math.max(right - half, all.left + half));
      goal.x = x + (inset.right - inset.left) / 2 / goal.zoom;
      goal.y = (box.top + box.bottom) / 2 + (inset.bottom - inset.top) / 2 / goal.zoom;
      camera.free = false;
    },

    jump() {
      Object.assign(camera, goal);
    },

    pan(dx, dy) {
      camera.free = true;
      goal.x = camera.x -= dx / camera.zoom;
      goal.y = camera.y -= dy / camera.zoom;
      goal.zoom = camera.zoom;
    },

    // Keeps the place under the pointer where it is.
    zoomAt(times, x, y) {
      camera.free = true;
      const before = camera.toWorld(x, y);
      camera.zoom = clamp(camera.zoom * times, FURTHEST, CLOSEST);
      const after = camera.toWorld(x, y);
      goal.x = camera.x += before.x - after.x;
      goal.y = camera.y += before.y - after.y;
      goal.zoom = camera.zoom;
    },

    step(dt) {
      if (camera.free) return;
      for (const key of ['x', 'y', 'zoom']) camera[key] = ease(camera[key], goal[key], dt, 2.6);
    },
  };
  return camera;
}
