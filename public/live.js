// Listens to the git-pond server and shows every new state of the repo.

import { explain } from './explain.js';

const KEEP = 14;

export function watchLive({ pond, slip, card, root }) {
  const log = root.querySelector('.log');
  let before = null;
  let trouble = '';

  // Say it once, not on every try.
  const complain = (news) => {
    if (trouble !== news.say) slip.say(news);
    trouble = news.say;
  };

  const events = new EventSource('events');
  events.addEventListener('state', ({ data }) => {
    const now = JSON.parse(data);
    // Another repo on the same address. Start over, or we would tell nonsense.
    if (before && before.root !== now.root) return location.reload();
    const news = explain(before, now) ?? (trouble ? explain(null, now) : null);
    root.title = `${now.name} (${now.head.branch ?? now.head.commit?.slice(0, 7) ?? 'empty'})`;
    root.querySelector('.repo').textContent = now.name;
    if (!card.pinned) card.hide();
    if (news) slip.say(news);
    // If you are looking at something else right now, the picture stays where it is.
    pond.show(now, { follow: !pond.camera.free });
    if (news && before && !trouble) {
      const line = document.createElement('li');
      line.textContent = news.say;
      log.prepend(line);
      while (log.children.length > KEEP) log.lastChild.remove();
    }
    before = now;
    trouble = '';
  });
  events.addEventListener('trouble', ({ data }) => complain({ say: 'Git said no.', more: JSON.parse(data).message }));
  // The browser keeps trying, so the pond goes on by itself when git-pond is back.
  events.addEventListener('error', () => {
    complain({ say: 'git-pond is not running.', more: 'Start it again in your terminal and this page goes on.' });
  });
}
