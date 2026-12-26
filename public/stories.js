// Plays the recorded stories. They come from real Git, see scripts/record.js.

import { explain } from './explain.js';

export async function playStories({ pond, slip, card, root, still }) {
  const find = (selector) => root.querySelector(selector);
  const list = find('.stories');
  const play = find('.play');
  const stories = await (await fetch('stories.json')).json();

  let story = 0;
  let step = 0;
  let playing = !still;
  // How long to read the step you see, or 0 while its command is still being typed.
  let reading = 0;
  let timer = null;
  let turn = 0;

  for (const [i, { title }] of stories.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.addEventListener('click', () => {
      setPlaying(!still);
      go(i, 0);
      if (find('.pond').getBoundingClientRect().top < 0) find('.pond').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
    });
    list.append(document.createElement('li'));
    list.lastElementChild.append(button);
  }

  const last = () => stories[story].steps.length - 1;

  async function go(toStory, toStep) {
    const mine = ++turn;
    [story, step, reading] = [toStory, toStep, 0];
    wait();
    const { id, title, about, steps } = stories[story];
    const { command, output, state } = steps[step];

    [...list.children].forEach((item, i) =>
      i === story ? item.firstChild.setAttribute('aria-current', 'true') : item.firstChild.removeAttribute('aria-current'),
    );
    find('.where').textContent = step ? title : `Story ${story + 1} of ${stories.length}`;
    find('.count').textContent = `${step} / ${last()}`;
    find('.back').disabled = !story && !step;
    history.replaceState(null, '', `#${id}${step ? `/${step}` : ''}`);
    card.hide();

    if (command && !(await slip.type(command))) return;
    if (mine !== turn) return;
    const news = step ? explain(steps[step - 1].state, state) : { say: title, more: about };
    slip.say(news, { text: command, output });
    pond.show(state);
    reading = timeToRead(news, output);
    wait();
  }

  // Goes on by itself, but not while nobody is looking.
  function wait() {
    clearTimeout(timer);
    if (playing && reading && !document.hidden) timer = setTimeout(forward, reading);
  }

  function forward() {
    if (step < last()) go(story, step + 1);
    else go((story + 1) % stories.length, 0);
  }

  function backward() {
    if (step) go(story, step - 1);
    else if (story) go(story - 1, stories[story - 1].steps.length - 1);
  }

  function setPlaying(on) {
    playing = on;
    play.classList.toggle('playing', on);
    play.setAttribute('aria-label', on ? 'Pause' : 'Play');
    play.title = on ? 'Pause' : 'Play';
    wait();
  }

  const byHand = (move) => {
    setPlaying(false);
    move();
  };
  const toggle = () => {
    setPlaying(!playing);
    if (playing && reading) forward();
  };
  find('.next').addEventListener('click', () => byHand(forward));
  find('.back').addEventListener('click', () => byHand(backward));
  play.addEventListener('click', toggle);
  document.addEventListener('visibilitychange', wait);

  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.key === 'ArrowRight') byHand(forward);
    else if (event.key === 'ArrowLeft') byHand(backward);
    else if (event.key === ' ' && !event.target.closest?.('button, a')) {
      event.preventDefault();
      toggle();
    }
  });
  addEventListener('hashchange', () => go(...fromAddress()));

  // #rebase/2 opens the rebase story at step 2.
  function fromAddress() {
    const [id, at] = location.hash.slice(1).split('/');
    const found = Math.max(
      0,
      stories.findIndex((each) => each.id === id),
    );
    return [found, Math.min(Math.max(0, Math.floor(Number(at)) || 0), stories[found].steps.length - 1)];
  }

  setPlaying(playing);
  go(...fromAddress());
}

function timeToRead(news, output) {
  const text = [news?.say, news?.more, news?.hint?.label, news?.hint?.run, news ? '' : output].filter(Boolean).join(' ');
  return Math.max(4200, 1900 + text.split(/\s+/).length * 270);
}
