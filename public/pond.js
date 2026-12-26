// Who lives in the pond and where they are going. show(state) says what is true now,
// and every pad, koi and petal finds its own way there. painter.js draws it.

import { createCamera } from './camera.js';
import { createKoi, pickKind } from './koi.js';
import { clamp, ease, mix, smooth } from './maths.js';
import { padLook, placeOf, RADIUS } from './pads.js';
import { createPainter } from './painter.js';
import { arrange } from './places.js';
import { TREE, treeSize } from './tree.js';
import { createTraveller } from './travel.js';

// The dragonfly does not sit right on the middle of the pad, so you can still see the pad.
const PERCH = { x: -3, y: -7 };

export function createPond({ waterCanvas, airCanvas, still = false }) {
  const camera = createCamera();
  const painter = createPainter({ waterCanvas, airCanvas });
  const pads = new Map();
  const fish = new Map();
  const petals = new Map();
  const turtles = new Map();
  const bud = { x: 0, y: 0, angle: Math.PI, open: 0 };
  const tree = { width: 0, height: 0, shy: 0 };
  // `now` is what arrange() made of the last state.
  const scene = { camera, pads, fish, petals, turtles, bud, tree, dragonfly: null, now: null, marked: null, time: 0 };
  let views = null;

  function show(state, { follow = true } = {}) {
    const first = !scene.now;
    scene.now = arrange(state, scene.now ?? {});
    const { now } = scene;
    const changed = [];
    const grown = showPads(changed);
    showFish(grown, changed, first);
    showTurtles(changed);
    showPetals();

    // The names of files stand to the right of their petals.
    const named = [...now.petals.values()].map((petal) => ({ x: petal.x + (petal.side === 'in' ? 65 : 45), y: petal.y }));
    // On a phone there is no space for places where nothing is yet.
    const free = camera.width < 560 ? [] : [now.bud, now.loose];
    const you = [now.head, ...free, ...named, ...now.turtles.values()];
    const everything = [...now.pads.values(), ...now.koi.values(), ...you];
    views = [around(everything), around(first ? you : [...you, ...changed]), around(you)];
    if (first || follow) camera.aim(...views);
    if (first) camera.jump();
    showDragonfly(state, grown);
    // For people who asked for less motion: play 6.5 seconds at once, so everyone has arrived.
    if (still) for (let i = 0; i < 260; i++) step(1 / 40);
  }

  // Returns the seconds until the last new pad is there. The others wait for it.
  // Everything that moves is added to `changed`, so the camera can follow.
  function showPads(changed) {
    const { now } = scene;
    const fresh = [];
    const sinking = [];
    for (const [id, spot] of now.pads) {
      const pad = pads.get(id);
      if (!pad) {
        const made = { ...spot, id, look: padLook(id), age: 0, depth: spot.sunk ? 1 : 0, alpha: 0, bloom: 0, wait: 0, goal: spot };
        pads.set(id, made);
        if (!spot.sunk) fresh.push(made);
        continue;
      }
      if (spot.sunk && !pad.sunk) sinking.push(pad);
      if (!spot.sunk && pad.sunk) changed.push(spot);
      Object.assign(pad, { stems: spot.stems, tags: spot.tags, commit: spot.commit, sunk: spot.sunk, goal: spot, gone: false, wait: 0 });
    }
    for (const [id, pad] of pads) if (!now.pads.has(id)) pad.gone = true;

    const gap = Math.min(0.34, 1.5 / fresh.length);
    fresh.sort((a, b) => a.x - b.x).forEach((pad, i) => (pad.wait = i * gap));
    const grown = fresh.length * gap;
    sinking.sort((a, b) => b.x - a.x).forEach((pad, i) => (pad.wait = grown + 0.55 + i * 0.24));
    changed.push(...fresh, ...sinking);
    return grown;
  }

  function showFish(grown, changed, first) {
    const { koi: refs } = scene.now;
    const gone = [...fish.values()].filter((koi) => !koi.gone && !refs.has(koi.ref.key));
    const fresh = [...refs.values()].filter((ref) => !fish.has(ref.key) || fish.get(ref.key).gone);
    // Same commit, another name: that is the same fish.
    if (gone.length === 1 && fresh.length === 1 && gone[0].ref.commit === fresh[0].commit && gone[0].ghost === fresh[0].ghost) {
      fish.delete(gone[0].ref.key);
      fish.set(fresh[0].key, gone.pop());
    }
    for (const koi of gone) koi.leave(0.2);

    // Your own branches come first, so a remote one can copy its looks.
    for (const ref of [...refs.values()].sort((a, b) => a.ghost - b.ghost)) {
      const place = { x: ref.x, y: ref.y };
      let koi = fish.get(ref.key);
      if (!koi || koi.gone) {
        koi = createKoi({ name: ref.key, kind: kindFor(ref), ghost: ref.ghost, still, ...place });
        koi.put(first ? { x: place.x - 330, y: place.y + 90 } : { x: place.x - 34, y: place.y + 26 });
        fish.set(ref.key, koi);
      }
      if (!first && Math.hypot(koi.home.x - place.x, koi.home.y - place.y) > 60) changed.push({ ...koi.home }, place);
      koi.ref = ref;
      koi.swim(place, first ? grown * 0.4 : grown + 0.05);
    }
  }

  function kindFor(ref) {
    const mine = [...fish.values()].filter((koi) => !koi.ghost && !koi.gone);
    const twin = ref.ghost && mine.find((koi) => ref.name.endsWith(`/${koi.ref.name}`));
    return twin ? twin.kind : pickKind(ref.name, new Set(mine.map((koi) => koi.kind)));
  }

  function showDragonfly(state, grown) {
    if (!state.head.commit && !scene.dragonfly) return;
    const { x, y } = scene.now.head;
    // The first time it comes from somewhere outside the picture.
    scene.dragonfly ??= createTraveller({ ...camera.toWorld(-60, camera.height * 0.1), rest: -0.5, speed: 330, lift: -1 });
    scene.dragonfly.go({ x: x + PERCH.x, y: y + PERCH.y }, grown + 0.15);
  }

  function showTurtles(changed) {
    const { turtles: spots } = scene.now;
    for (const [id, spot] of spots) {
      let turtle = turtles.get(id);
      if (!turtle) {
        turtle = createTraveller({ x: spot.x - 190, y: spot.y + 70, rest: -0.12, speed: 105, lift: 0.4 });
        // It gets its load from the petals. Without any around it has it already.
        Object.assign(turtle, { alpha: 0, loaded: turtles.size > 0 || !petals.size });
        turtles.set(id, turtle);
        changed.push(spot);
      }
      turtle.stash = spot;
      turtle.go(spot);
    }
    for (const [id, turtle] of turtles) {
      if (spots.has(id) || turtle.gone) continue;
      turtle.gone = true;
      turtle.go({ x: turtle.x - 240, y: turtle.y + 130 }, 0.7);
    }
  }

  function showPetals() {
    const { petals: spots } = scene.now;
    const all = [...turtles.values()];
    const takes = all.find((turtle) => !turtle.gone && !turtle.loaded);
    const gives = all.find((turtle) => turtle.gone && turtle.loaded);
    let falling = 0;
    for (const [key, spot] of spots) {
      const same = petals.get(key);
      if (same && !same.gone) {
        same.goal = spot;
        continue;
      }
      const petal = { x: 0, y: 0, spin: spot.turn - 5, alpha: 0, told: 0, goal: spot };
      // Staging a file moves its petal into the bud, it is not a new one.
      const [oldKey, old] = [...petals].find(([other, each]) => each.goal.path === spot.path && (each.gone || !spots.has(other))) ?? [];
      if (old) {
        petals.delete(oldKey);
        Object.assign(petal, { x: old.x, y: old.y, spin: old.spin, alpha: old.alpha });
      } else if (gives) {
        Object.assign(petal, { x: gives.x, y: gives.y });
      } else {
        const twig = camera.toWorld(camera.width + TREE.x * treeSize(camera.width), TREE.y * treeSize(camera.width));
        Object.assign(petal, twig, { fall: { ...twig, done: -0.12 * falling++ } });
      }
      petals.set(key, petal);
    }
    for (const [key, petal] of petals) {
      if (spots.has(key) || petal.gone) continue;
      Object.assign(petal, { gone: true, left: takes ? 1.5 : 0.05, follow: takes });
      if (!takes && petal.goal.side === 'out') petal.goal = { ...petal.goal, x: petal.goal.x + 30, y: petal.goal.y + 24 };
    }
  }

  function step(dt) {
    scene.time += dt;
    for (const pad of pads.values()) stepPad(pad, dt);
    for (const petal of petals.values()) stepPetal(petal, dt);
    for (const koi of fish.values()) koi.step(dt, scene.time);
    for (const turtle of turtles.values()) {
      turtle.step(dt);
      turtle.alpha = ease(turtle.alpha, turtle.gone ? 0 : 1, dt, turtle.gone ? 0.9 : 2.4);
    }
    scene.dragonfly?.step(dt);
    stepBud(dt);
    camera.step(dt);
    stepTree(dt);
    for (const things of [pads, petals, fish, turtles]) {
      for (const [key, thing] of things) if (thing.gone && thing.alpha < 0.02) things.delete(key);
    }
  }

  function stepPad(pad, dt) {
    pad.wait = Math.max(0, pad.wait - dt);
    pad.x = ease(pad.x, pad.goal.x, dt, 3);
    pad.y = ease(pad.y, pad.goal.y, dt, 3);
    if (!pad.age && pad.wait) return;
    if (!pad.age && !pad.gone && !pad.sunk) splash(pad, 0.55);
    pad.age += dt;
    pad.alpha = ease(pad.alpha, pad.gone ? 0 : 1, dt, pad.gone ? 5 : 8);
    if (pad.age > 0.5) pad.bloom = ease(pad.bloom, pad.tags.length ? 1 : 0, dt, 3);
    if (pad.wait) return;
    const depth = clamp(pad.depth + (pad.sunk ? dt : -dt) / 1.5, 0, 1);
    if (pad.sunk && !pad.depth) splash(pad, 1);
    if (!pad.sunk && pad.depth > 0.3 && depth <= 0.3) splash(pad, 0.9);
    pad.depth = depth;
  }

  function stepPetal(petal, dt) {
    petal.told = ease(petal.told, petal.fall || petal.gone ? 0 : 1, dt, 5);
    if (petal.fall && !petal.gone) return flutter(petal, dt);
    if (petal.gone) petal.left -= dt;
    const leaving = petal.gone && petal.left <= 0;
    if (leaving && petal.follow) petal.follow.loaded = true;
    const goal = petal.follow ?? petal.goal;
    petal.x = ease(petal.x, goal.x, dt, 3);
    petal.y = ease(petal.y, goal.y, dt, 3);
    petal.spin = ease(petal.spin, petal.goal.turn, dt, 1.6);
    petal.alpha = ease(petal.alpha, leaving ? 0 : 1, dt, 5);
  }

  // Down from the tree, left and right and left again.
  function flutter(petal, dt) {
    const { fall, goal } = petal;
    fall.done += dt / 1.9;
    if (fall.done < 0) return;
    const t = smooth(Math.min(1, fall.done));
    const swing = Math.sin(fall.done * 9 + goal.turn) * 26 * (1 - t);
    petal.x = mix(fall.x, goal.x, t) + swing;
    petal.y = mix(fall.y, goal.y, t) + Math.abs(swing) * 0.4;
    petal.spin = goal.turn - 5 * (1 - t) + swing * 0.03;
    petal.alpha = Math.min(1, fall.done * 8);
    if (fall.done >= 1) {
      petal.fall = null;
      splash(petal, 0.28);
    }
  }

  function stepBud(dt) {
    const { now } = scene;
    const staged = now && [...now.petals.values()].some((petal) => petal.side === 'in');
    if (staged && !bud.open) Object.assign(bud, now.bud);
    if (staged) for (const key of ['x', 'y', 'angle']) bud[key] = ease(bud[key], now.bud[key], dt, 4);
    // When you commit, the new pad opens right where the bud was.
    bud.open = staged ? ease(bud.open, 1, dt, 5) : Math.max(0, bud.open - dt * 5);
  }

  // The tree makes room when a pad needs the corner.
  function stepTree(dt) {
    const crowded = [...pads.values(), ...(bud.open ? [bud] : [])].some((spot) => {
      const { x, y } = camera.toScreen(spot.x, spot.y);
      return x > camera.width - tree.width * 0.95 && x < camera.width + 40 && y > -40 && y < tree.height + 20;
    });
    tree.shy = ease(tree.shy, crowded ? 1 : 0, dt, 2);
  }

  function splash({ x, y }, strength) {
    if (!still) painter.ripple(x, y, strength);
  }

  return {
    show,
    camera,

    // Back to where things happen, after someone looked around.
    follow() {
      if (views) camera.aim(...views);
      if (still) camera.jump();
    },

    frame(seconds) {
      const dt = still ? 0 : Math.min(seconds, 0.05);
      if (dt) step(dt);
      if (scene.now) painter.draw(scene, dt, seconds);
    },

    resize(width, height) {
      Object.assign(camera, { width, height });
      Object.assign(tree, painter.resize(width, height));
    },

    // What is under the pointer? The smallest things first.
    pick(x, y) {
      const spot = camera.toWorld(x, y);
      const near = (thing, far) => Math.hypot(thing.x - spot.x, thing.y - spot.y) < far;
      const find = (things, test) => [...things.values()].find((thing) => !thing.gone && test(thing));
      const petal = find(petals, (each) => near(each, 13));
      if (petal) return { kind: 'file', ...petal.goal };
      const koi = find(fish, (each) => near(each.back, 20) || near(each.middle, 22));
      if (koi) return { kind: 'branch', ...koi.ref };
      const turtle = find(turtles, (each) => near(each, 34));
      if (turtle) return { kind: 'stash', ...turtle.stash };
      const pad = find(pads, (each) => near(placeOf(each, scene.time), RADIUS));
      return pad ? { kind: 'commit', ...pad.commit } : null;
    },

    // Puts a ring around a commit.
    mark(id) {
      scene.marked = id;
    },

    // Someone put a finger in the water.
    touch(x, y) {
      const spot = camera.toWorld(x, y);
      splash(spot, 1.1);
      for (const koi of fish.values()) if (Math.hypot(koi.middle.x - spot.x, koi.middle.y - spot.y) < 150) koi.startle();
    },
  };
}

function around(spots) {
  const xs = spots.map((spot) => spot.x);
  const ys = spots.map((spot) => spot.y);
  return { left: Math.min(...xs) - 90, right: Math.max(...xs) + 90, top: Math.min(...ys) - 105, bottom: Math.max(...ys) + 95 };
}
