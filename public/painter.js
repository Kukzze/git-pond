// Paints the scene that pond.js keeps. Whatever is under water goes into `below`,
// which the water shader then bends. What floats goes straight onto the canvas on top.

import { drawDragonfly, drawTurtle, shadeDragonfly } from './critters.js';
import { drawMessage, drawNote, drawSlip } from './labels.js';
import { at, clamp, ease, smooth } from './maths.js';
import { drawLotus, drawPad, drawPetal, drawStem, padLook, padShape, padTime, placeOf, RADIUS } from './pads.js';
import { COLUMN } from './places.js';
import { paintTree } from './tree.js';
import { createWater } from './water.js';

const NAMES_SHOWN = 3;
const BUD = padLook('the next commit');
// How the petals lie on a turtle: x, y and turn.
const LOAD = [
  [-8, -5, 0.5],
  [7, 4, 2.4],
  [2, -11, 4.2],
];

export function createPainter({ waterCanvas, airCanvas }) {
  const air = airCanvas.getContext('2d');
  const belowCanvas = document.createElement('canvas');
  const below = belowCanvas.getContext('2d');
  // Pictures of things that never change, painted once.
  let pictures = new WeakMap();
  let tree = null;
  const water = createWater(waterCanvas, () => {
    // The graphics card forgot everything, so paint it again.
    pictures = new WeakMap();
    tree = paintTree(size.width, sharp);
  });
  let size = { width: 1, height: 1 };
  let sharp = 1;
  let quality = 1;
  let slow = 0;

  function resize(width, height) {
    size = { width, height };
    sharp = Math.min(window.devicePixelRatio || 1, 2);
    airCanvas.width = Math.round(width * sharp);
    airCanvas.height = Math.round(height * sharp);
    quality = 1;
    fitWater();
    tree = paintTree(width, sharp);
    return { width: tree.width, height: tree.height };
  }

  function fitWater() {
    belowCanvas.width = Math.round(size.width * sharp * quality);
    belowCanvas.height = Math.round(size.height * sharp * quality);
  }

  // `took` is how long the last frame really took. On a slow machine the water
  // gets fewer pixels, and the rest stays sharp.
  function draw(scene, dt, took) {
    slow = ease(slow, Math.min(took, 0.1), 0.1, 0.6);
    if (scene.time > 3 && slow > 1 / 25 && quality > 0.5) {
      quality *= 0.75;
      slow = 0;
      fitWater();
    }

    const { x, y } = scene.camera;
    const lookAt = (ctx, canvas, zoom) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Without WebGL there is no water to show what is below it, so it goes here.
      if (ctx === air && !water?.works) ctx.drawImage(belowCanvas, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(zoom, 0, 0, zoom, canvas.width / 2 - x * zoom, canvas.height / 2 - y * zoom);
    };

    const zoom = scene.camera.zoom * sharp;
    lookAt(below, belowCanvas, zoom * quality);
    drawStems(scene);
    drawDeepPads(scene);
    drawSwimmers(scene);
    water?.draw(belowCanvas, { width: belowCanvas.width, height: belowCanvas.height, x, y, zoom: zoom * quality }, scene.time, dt);

    lookAt(air, airCanvas, zoom);
    drawFloatingPads(scene);
    drawBud(scene);
    drawPetals(scene);
    drawMark(scene);
    drawYou(scene);
    air.setTransform(sharp, 0, 0, sharp, 0, 0);
    drawWords(scene);
    drawTree(scene);
  }

  // Under water

  function drawStems({ camera, pads, bud, dragonfly, now }) {
    for (const pad of pads.values()) {
      for (const { to, angle } of pad.stems) {
        // The parent of the oldest commits is out of view, so their stem fades out.
        const parent = to ? pads.get(to) : { ...at(pad.x, pad.y, Math.PI, 120), ending: true };
        if (!parent || !camera.sees({ x: (pad.x + parent.x) / 2, y: (pad.y + parent.y) / 2 }, Math.abs(pad.x - parent.x))) continue;
        drawStem(below, parent, pad, { angle, grown: clamp(pad.age / 0.7, 0, 1), alpha: pad.alpha * (1 - 0.45 * pad.depth), seed: pad.look.wave });
      }
    }
    if (bud.open > 0.02 && dragonfly && now.head.x !== now.bud.x) {
      drawStem(below, now.head, bud, { angle: bud.angle, grown: bud.open, alpha: 1, thin: true, seed: 1 });
    }
  }

  // Lost commits, and the shadows of the others.
  function drawDeepPads({ camera, pads, time }) {
    for (const pad of pads.values()) {
      if (!pad.age || !camera.sees(pad)) continue;
      if (pad.depth) {
        const spot = placeOf(pad, time);
        const small = 1 - 0.1 * pad.depth;
        painted(
          below,
          { ...spot, turn: 0.06 * Math.sin(time * 0.35 + pad.look.wave), zoom: small, alpha: pad.alpha * smooth(clamp(pad.depth * 2, 0, 1)) },
          () => stamp(below, pad, true),
        );
      }
      if (pad.depth < 1) {
        const { open, size } = padTime(pad.age);
        painted(below, { x: pad.x + 8, y: pad.y + 15, alpha: 0.3 * pad.alpha * (1 - pad.depth) }, () => {
          below.fillStyle = '#03131f';
          padShape(below, pad.look, anglesOf(pad), open, RADIUS * size);
          below.fill();
        });
      }
    }
  }

  function drawSwimmers({ camera, fish, turtles, time }) {
    const koi = [...fish.values()].filter((each) => camera.sees(each.middle));
    for (const each of koi) each.shadow(below);
    for (const turtle of turtles.values()) {
      if (!camera.sees(turtle)) continue;
      painted(below, { x: turtle.x, y: turtle.y + 2 * Math.sin(time * 0.8), turn: turtle.angle, alpha: turtle.alpha }, () => {
        drawTurtle(below, time, turtle.haste);
        if (turtle.loaded) for (const [x, y, turn] of LOAD) painted(below, { x, y, turn }, () => drawPetal(below, 'M', 8));
      });
    }
    for (const each of koi) each.draw(below);
  }

  // On the water

  function drawFloatingPads({ camera, pads, time }) {
    for (const pad of pads.values()) {
      const alpha = pad.alpha * (1 - smooth(clamp(pad.depth / 0.6, 0, 1)));
      if (alpha < 0.01 || !camera.sees(pad)) continue;
      const { wave } = pad.look;
      const rocking = {
        x: pad.x + 0.7 * Math.sin(time * 0.6 + wave),
        y: pad.y + 0.7 * Math.cos(time * 0.5 + wave),
        turn: 0.012 * Math.sin(time * 0.45 + wave * 2),
      };
      painted(air, { ...rocking, alpha }, () => {
        stamp(air, pad, false);
        if (pad.bloom > 0.02) painted(air, { x: 18, y: 15, zoom: 0.8 }, () => drawLotus(air, pad.bloom));
      });
    }
  }

  function drawBud({ bud, time }) {
    if (bud.open < 0.02) return;
    painted(air, { x: bud.x, y: bud.y, alpha: Math.min(1, bud.open * 1.6) }, () => {
      drawPad(air, BUD, [bud.angle], 0.4 + 0.03 * Math.sin(time * 1.1), RADIUS * (0.4 + 0.52 * bud.open));
    });
  }

  function drawPetals({ petals, time }) {
    for (const { x, y, spin, alpha, goal } of petals.values()) {
      const drift = {
        x: x + 1.4 * Math.sin(time * 0.7 + goal.turn),
        y: y + 1.4 * Math.cos(time * 0.6 + goal.turn),
        turn: spin + 0.08 * Math.sin(time * 0.5 + goal.turn),
      };
      painted(air, { ...drift, alpha }, () => drawPetal(air, goal.letter));
    }
  }

  function drawMark({ marked, pads, time }) {
    const pad = pads.get(marked);
    if (!pad?.age) return;
    painted(air, placeOf(pad, time), () => {
      padShape(air, pad.look, anglesOf(pad), 1, RADIUS + 5);
      air.strokeStyle = '#f7efd9';
      air.lineWidth = 2;
      air.stroke();
    });
  }

  function drawYou({ dragonfly, time }) {
    if (!dragonfly) return;
    const { x, y, angle, haste } = dragonfly;
    shadeDragonfly(air, x + 4 + haste * 12, y + 6 + haste * 26, angle);
    painted(air, { x, y: y - haste * 8, turn: angle, zoom: 1 + haste * 0.14 }, () => drawDragonfly(air, time, haste));
  }

  // Words, in screen pixels

  function drawWords({ camera, pads, fish, turtles, petals, bud, now, time }) {
    const { zoom } = camera;
    const small = clamp(13 * zoom, 10, 15);
    const showing = [...pads.values()].filter((pad) => pad.age && camera.sees(pad));
    if (zoom > 0.38) {
      for (const pad of showing) {
        const { x, y } = placeOf(pad, time);
        drawMessage(air, {
          ...camera.toScreen(x, y - RADIUS - 9),
          text: pad.commit.subject,
          id: zoom > 0.6 ? pad.commit.id.slice(0, 7) : '',
          width: COLUMN * zoom - 8,
          rows: zoom > 0.6 ? 2 : 1,
          size: clamp(15.5 * zoom, 10.5, 18),
          alpha: pad.alpha * (1 - 0.35 * pad.depth),
        });
      }
      if (bud.open > 0.5) drawNote(air, { ...camera.toScreen(bud.x, bud.y - RADIUS - 9), text: 'next commit', size: small, alpha: bud.open * 0.9 });
      nameFiles(camera, petals, 'in', { x: bud.x + 48, y: bud.y }, small);
      nameFiles(camera, petals, 'out', { x: now.loose.x + 15, y: now.loose.y }, small);
    }
    for (const pad of showing) {
      const more = pad.tags.length > 1 ? ` +${pad.tags.length - 1}` : '';
      if (pad.tags.length)
        drawSlip(air, {
          ...camera.toScreen(pad.x + 20, pad.y + 39),
          text: pad.tags[0] + more,
          size: small * 0.92,
          alpha: pad.bloom * (1 - pad.depth),
        });
      if (pad.goal.hidden)
        drawNote(air, { ...camera.toScreen(pad.goal.hiddenAt.x, pad.goal.hiddenAt.y), text: `${pad.goal.hidden} more`, size: small });
    }
    for (const { ref, ghost, middle, alpha } of fish.values()) {
      if (!camera.sees(middle)) continue;
      const kind = ghost ? 'ghost' : ref.current ? 'here' : 'plain';
      drawSlip(air, { ...camera.toScreen(middle.x, middle.y + 27), text: ref.name, kind, size: small, alpha, width: Math.max(150, COLUMN * zoom) });
    }
    for (const { x, y, stash, alpha } of turtles.values()) {
      drawNote(air, { ...camera.toScreen(x, y + 40), text: stash.name, size: small, alpha });
    }
  }

  function nameFiles(camera, petals, side, { x, y }, size) {
    const list = [...petals.values()].filter((petal) => petal.goal.side === side && !petal.gone);
    if (!list.length) return;
    const names = list.slice(0, NAMES_SHOWN).map((petal) => petal.goal.path.split('/').filter(Boolean).at(-1));
    if (list.length > NAMES_SHOWN) names.push(`${list.length - NAMES_SHOWN} more`);
    // The loose ones spread out, so their names move away with them.
    const spot = camera.toScreen(x + (side === 'out' ? 15 * Math.sqrt(list.length - 1) : 0), y);
    const alpha = Math.max(...list.map((petal) => petal.told));
    names.forEach((text, i) =>
      drawNote(air, { text, x: spot.x, y: spot.y + (i - (names.length - 1) / 2) * size * 1.35, size, alpha, align: 'left' }),
    );
  }

  function drawTree({ tree: { shy }, time }) {
    const turn = 0.006 * Math.sin(time * 0.6) + 0.003 * Math.sin(time * 1.7);
    painted(air, { x: size.width + shy * 40, y: -shy * 60, turn, alpha: 1 - 0.9 * shy }, () => {
      air.drawImage(tree.canvas, -tree.width, 0, tree.width, tree.height);
    });
  }

  function stamp(ctx, pad, deep) {
    const { open, size } = padTime(pad.age);
    if (open < 1 && !deep) return drawPad(ctx, pad.look, anglesOf(pad), open, RADIUS * size);
    const half = RADIUS * 1.2;
    const key = `${anglesOf(pad).map((angle) => angle.toFixed(2))} ${sharp}`;
    const slot = deep ? 'deep' : 'flat';
    const mine = pictures.get(pad) ?? {};
    pictures.set(pad, mine);
    if (mine[slot]?.key !== key) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.ceil(half * 2 * sharp * 1.3);
      const paper = canvas.getContext('2d');
      const zoom = canvas.width / (half * 2);
      paper.setTransform(zoom, 0, 0, zoom, canvas.width / 2, canvas.width / 2);
      drawPad(paper, pad.look, anglesOf(pad));
      if (deep) {
        // Deep down everything turns blue.
        paper.globalCompositeOperation = 'source-atop';
        paper.fillStyle = 'rgba(14, 66, 88, 0.66)';
        paper.fillRect(-half, -half, half * 2, half * 2);
      }
      mine[slot] = { key, canvas };
    }
    ctx.drawImage(mine[slot].canvas, -half, -half, half * 2, half * 2);
  }

  return { draw, resize, ripple: (x, y, strength) => water?.ripple(x, y, strength) };
}

const anglesOf = (pad) => pad.stems.map((stem) => stem.angle);

// Moves the paper, paints, and puts everything back.
function painted(ctx, { x, y, turn = 0, zoom = 1, alpha = 1 }, paint) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(zoom, zoom);
  ctx.globalAlpha *= alpha;
  paint();
  ctx.restore();
}
