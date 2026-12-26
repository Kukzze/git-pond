# Contributing

You need Git and Node 22.4 or newer. There is nothing to install and nothing to build. Fork the repo on GitHub, then:

```sh
git clone https://github.com/<your name>/git-pond
cd git-pond
npm test
npm start        # the stories, on http://localhost:4040. Ctrl+C stops it
```

Change a file in `public` and reload the page. After a change in `src`, stop it and start it again. To watch a real repo, run `node bin/git-pond.js ../some-repo`.

## Where things are

| File                | What it does                                                                         |
| ------------------- | ------------------------------------------------------------------------------------ |
| `src/repo.js`       | Reads the repo with Git and turns it into one plain object                           |
| `src/watch.js`      | Notices when the repo changes                                                        |
| `src/server.js`     | Serves the page and streams every new state to it                                    |
| `public/page.js`    | Starts everything in the browser: pond, mouse and keys                               |
| `public/explain.js` | Compares two states and says in words what happened                                  |
| `public/layout.js`  | Gives every commit a column and a lane                                               |
| `public/places.js`  | Turns that into places for pads, koi, petals and turtles                             |
| `public/pond.js`    | Moves everyone to their place                                                        |
| `public/painter.js` | Paints the pond                                                                      |
| `public/koi.js`     | One koi, and all the kinds                                                           |
| `public/pads.js`    | Pads, petals and the lotus. The dragonfly and the turtle are in `public/critters.js` |
| `public/water.js`   | The water shader                                                                     |
| `public/legend.js`  | The list of what is what. The small card is in `public/card.js`                      |
| `public/stories.js` | Plays the stories                                                                    |
| `public/live.js`    | Listens to a real repo                                                               |
| `scripts/record.js` | Turns the text files in `stories` into `public/stories.json`                         |

## Add a koi

All of them are in `KINDS` in `public/koi.js`. This one is black, with red and white marks:

```js
showa: {
  rim: '#8199a6',
  body: INK,
  marks: [
    [1, 3.4, 0.3, 0.8],
    [5, 8.4, -0.4, 0.8],
    [9.6, 12, 0.3, 0.8],
  ],
  color: RED,
  second: [[3.6, 5.4, 0.7, 0.5]],
  other: CREAM,
},
```

A mark is `[from, to, side, wide]`. `from` and `to` go along the body, from 0 at the nose to 15 at the tail. `side` moves it to the edge, 1 on one side and -1 on the other, and `wide` 1 covers the whole back.

- `marks` are painted in `color`, `second` in `other`
- `fins` gives the fins their own color
- `rim` is the outline. A dark koi needs a light one, or you cannot see it in the water
- `late: true` is for a koi that looks a lot like `main`, so it only comes when the others are taken

Open http://localhost:4040/kinds.html to see them all next to each other. Look at photos of real koi first, they have names and rules for this.

## Add a story

A story is a text file in `stories`, for example `stories/9-revert.txt`. The number is its place in the list.

```
# Lost commits, found again
> git reset --hard looks scary. Watch where the commits go.

. git init --quiet -b main
. echo "water" > chai.txt
. git add .
. git commit --quiet -m "Boil water"
. echo "tea leaves" >> chai.txt
. git commit --quiet -am "Add tea leaves"

$ git reset --hard HEAD~1
$ git branch rescue <HEAD@{1}>
```

- `.` runs without showing it, for everything that has to be there first
- `$` runs and is shown as a step
- `. remote` makes an `origin` and a second clone, and `friend git push` runs something in that clone
- `<HEAD@{1}>` becomes a short commit id
- only `git`, `echo` and `rm` work, so a story runs the same everywhere
- text goes in double quotes, and `>` needs a space on both sides

Then run `npm run record`. It plays the story with real Git and saves what happened to `public/stories.json`. Commit that file too. If it has a merge conflict, do not fix it by hand, run `npm run record` again.

Good stories are short, show one thing, and end well.

## Words

Write the way you would explain it to a friend. Keep sentences short, explain a Git word before you use it, and do not joke about the reader. A hint is a command worth knowing right now, usually the way back, and it must never throw work away.

## Pull requests

1. Say in the issue that you want to do it, so nobody does it twice. No issue yet? Open one.
2. One thing per pull request, with `Fixes #12` in the description.
3. Run `npx prettier@3 --write .` and `npm test` before you push.
4. If it changes how something looks, add a screenshot.
