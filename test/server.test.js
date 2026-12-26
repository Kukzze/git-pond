import assert from 'node:assert/strict';
import { request } from 'node:http';
import { test } from 'node:test';
import { isLocal, startServer } from '../src/server.js';
import { sandbox } from './sandbox.js';

// fetch() tidies up the address and the Host header, so ask by hand.
function get(url, { path = '/', host } = {}) {
  const { port } = new URL(url);
  return new Promise((resolve, reject) => {
    const asking = request({ port, host: '127.0.0.1', path, headers: host ? { host } : {} }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
    });
    asking.on('error', reject);
    asking.end();
  });
}

test('without a repo it plays the stories', async (t) => {
  const { url, close } = await startServer({ port: 0 });
  t.after(close);
  const page = await get(url);
  assert.equal(page.status, 200);
  assert.doesNotMatch(page.body, /data-live/);
  assert.match((await get(url, { path: '/stories.json' })).type, /json/);
  assert.equal((await get(url, { path: '/events' })).status, 404);
});

test('it only hands out what is in public', async (t) => {
  const { url, close } = await startServer({ port: 0 });
  t.after(close);
  for (const path of ['/../package.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/fonts', '/nope.js']) {
    assert.equal((await get(url, { path })).status, 404, path);
  }
  assert.equal((await get(url, { path: '/%' })).status, 400);
});

test('other websites cannot read your repo', async (t) => {
  const { repo } = await sandbox(t, 1);
  const { url, close } = await startServer({ port: 0, repo });
  t.after(close);
  assert.equal((await get(url, { path: '/events', host: 'evil.example' })).status, 403);
  assert.equal(isLocal('localhost:4040'), true);
  assert.equal(isLocal('127.0.0.1'), true);
  assert.equal(isLocal('localhost.evil.example'), false);
});

test('a commit in the terminal shows up in the browser', { timeout: 20000 }, async (t) => {
  const { repo, git } = await sandbox(t, 1);
  const { url, close } = await startServer({ port: 0, repo });
  t.after(close);
  assert.match((await get(url)).body, /<html data-live/);

  const stream = await fetch(`${url}/events`);
  const states = readStates(stream.body);
  assert.equal((await states.next()).value.commits.length, 1);
  git('commit', '--allow-empty', '-m', 'From the terminal');
  const { value } = await states.next();
  assert.equal(value.commits[0].subject, 'From the terminal');
  assert.equal(value.branches[0].commit, value.head.commit);
});

async function* readStates(body) {
  let text = '';
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    text += chunk;
    for (let end = text.indexOf('\n\n'); end !== -1; end = text.indexOf('\n\n')) {
      const data = /^event: state\ndata: (.*)$/m.exec(text.slice(0, end))?.[1];
      text = text.slice(end + 2);
      if (data) yield JSON.parse(data);
    }
  }
}
