import { statSync, watch } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fingerprint, readRepo } from './repo.js';

const POLL = 700;
const SETTLE = 120;
const SETTLE_TRIES = 8;

// Calls onState with every new state of the repo until the returned stop() is called.
export function watchRepo(repo, { limit, onState, onError = () => {} }) {
  let key = null;
  let timer = null;
  let busy = false;
  let nudged = false;
  let stopped = false;
  // The poll alone would do. This makes commits and checkouts show up at once.
  const ear = listen(repo.gitDir, check);

  async function check() {
    if (busy) {
      nudged = true;
      return;
    }
    busy = true;
    nudged = false;
    clearTimeout(timer);
    ear.refresh();
    const began = performance.now();
    try {
      let seen = await fingerprint(repo);
      if (seen.key !== key) {
        if (key !== null) seen = await settled(repo, seen);
        const state = await readRepo(repo, { limit, seen });
        key = seen.key;
        if (!stopped) onState(state);
      }
    } catch (error) {
      // Forget what we know, so the state is sent again when Git is happy again.
      key = null;
      if (!stopped) onError(error);
    }
    busy = false;
    if (stopped) return;
    // A repo where `git status` is slow gets checked less often.
    const rest = Math.max(POLL, (performance.now() - began) * 3);
    timer = setTimeout(check, nudged ? SETTLE : rest);
  }

  check();
  return () => {
    stopped = true;
    clearTimeout(timer);
    ear.close();
  };
}

// Calls onChange soon after something in the folder changes. On Windows a watcher of
// a deleted folder never stops talking, so refresh() looks if it is still the same one.
function listen(folder, onChange) {
  let watcher = null;
  let known = null;
  let soon = null;
  const close = () => {
    watcher?.close();
    watcher = null;
  };
  return {
    refresh() {
      const { ino, birthtimeMs } = statSync(folder, { throwIfNoEntry: false }) ?? {};
      const same = ino && `${ino} ${birthtimeMs}`;
      if (same === known) return;
      close();
      known = same;
      if (!same) return;
      try {
        watcher = watch(folder, () => {
          soon ??= setTimeout(() => {
            soon = null;
            onChange();
          }, 40);
        });
        watcher.on('error', close);
      } catch {}
    },
    close() {
      clearTimeout(soon);
      close();
    },
  };
}

// A rebase or a merge writes many things in a row. Wait until it goes quiet, so
// the pond shows the result and not every step in between.
async function settled(repo, seen) {
  for (let i = 0; i < SETTLE_TRIES; i++) {
    await sleep(SETTLE);
    const next = await fingerprint(repo);
    if (next.key === seen.key) return next;
    seen = next;
  }
  return seen;
}
