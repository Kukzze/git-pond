# git-pond

Your Git repo, as a koi pond.

![main moves back three commits, the lost pads sink, and a new branch brings them up again](docs/pond.webp)

Start it next to your terminal and use Git like you always do. Commits are lily pads, branches are koi, and the dragonfly is you. Run `git reset --hard HEAD~2` and you can see where the commits go: they sink. Then the pond tells you how to get them back.

**[Watch a few stories here](https://kukzze.github.io/git-pond/)**, nothing to install.

## Run it

Inside any repo:

```sh
npx github:Kukzze/git-pond
```

It opens in your browser and follows along while you work. You need Git and Node 22.4 or newer, nothing else. git-pond only reads. It never changes your repo, and nothing leaves your machine.

To keep it, run `npm install -g github:Kukzze/git-pond`. After that the command is just `git-pond`:

```
git-pond            watch the repo you are in
git-pond <folder>   watch another one
git-pond --demo     no repo, just the recorded stories
-p, --port <n>      port to use (4040, or the next free one)
-n, --limit <n>     how many commits to show (80)
    --no-open       do not open the browser
```

## What is what

| In the pond       | In Git                                                        |
| ----------------- | ------------------------------------------------------------- |
| Lily pad          | A commit. The notch points to its parent.                     |
| Koi               | A branch. `main` or `master` is always the red and white one. |
| See-through koi   | A branch on the remote, as it was at your last fetch or push  |
| Dragonfly         | `HEAD`, so you                                                |
| Petals            | Changed files                                                 |
| Half-open leaf    | The next commit, with the staged files in it                  |
| Lotus             | A tag                                                         |
| Turtle            | A stash                                                       |
| Pad at the bottom | A commit that is on no branch any more                        |

Point at a pad, a koi, a petal or a turtle to see what it is. Click it to get a Git command that shows more. Drag to move, scroll to zoom, `0` to go back to the dragonfly.

## Teaching with it

Put it on the projector, press "Only the pond", and type Git in a normal terminal. Everyone sees what each command does to a real repo.

Once it is installed, the stories also work offline: `git-pond --demo`. They are small text files in [stories](stories), and every step was recorded with real Git. Writing your own takes a few minutes, see [CONTRIBUTING](CONTRIBUTING.md#add-a-story).

## How it works

1. `src/` asks Git for the state of the repo whenever something changes, and sends it to the page.
2. `public/explain.js` compares it with the state before and says what happened.
3. `public/layout.js` and `public/places.js` decide where everything goes, `public/pond.js` moves it there, and `public/painter.js` paints it.

There is no build step. The water is a WebGL shader, everything else is drawn on a canvas.

## Contributing

Yes please: a new koi, a new story, a clearer sentence. Start with [CONTRIBUTING](CONTRIBUTING.md) or pick an [open issue](https://github.com/Kukzze/git-pond/issues).

## License

[MIT](LICENSE). The fonts are [Klee One](public/fonts/klee-one-OFL.txt) and [M PLUS 1 Code](public/fonts/mplus-1-code-OFL.txt), both under the SIL Open Font License.
