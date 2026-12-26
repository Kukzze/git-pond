// The paper slip that says what just happened.

const LETTER = 34;

export function createSlip(slip, { still, onSay }) {
  const find = (selector) => slip.querySelector(selector);
  const command = find('.command');
  const typed = command.firstElementChild;
  let turn = 0;

  return {
    // Types a command like you would. Resolves to false if something else came first.
    async type(text) {
      const mine = ++turn;
      command.classList.add('typing');
      if (still) return true;
      for (let end = 1; end <= text.length; end++) {
        typed.textContent = text.slice(0, end);
        await sleep(text[end - 1] === ' ' ? LETTER * 1.8 : LETTER);
        if (mine !== turn) return false;
      }
      await sleep(320);
      return mine === turn;
    },

    // `news` is what explain() returns.
    say(news, { text = '', output = '' } = {}) {
      turn++;
      command.classList.remove('typing');
      typed.textContent = text;
      // Letter by letter is no fun with a screen reader. It gets the whole command here.
      find('.typed').textContent = text;
      find('.say').textContent = news?.say ?? 'Nothing moved.';
      find('.more').textContent = news?.more ?? (output ? 'This one only prints.' : '');
      find('.output').hidden = Boolean(news) || !output;
      find('.output').textContent = output;
      find('.hint').hidden = !news?.hint;
      find('.hint span').textContent = news?.hint?.label ?? '';
      find('.hint code').textContent = news?.hint?.run ?? '';
      onSay();
    },
  };
}

const sleep = (time) => new Promise((done) => setTimeout(done, time));
