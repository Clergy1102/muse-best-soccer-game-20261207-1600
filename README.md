# LAST LIGHT DERBY

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Clergy1102/muse-best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Clergy1102/muse-best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

*Football under the city lights — a rooftop showdown where every goal matters.*

A complete 4v4 soccer game for [make.fun's best-soccer-game-20261207-1600 bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
It runs in a desktop browser from static files, offline, with no network request.

## The game

On a rooftop pitch above the evening city, LAST LIGHT FC (coral red) meets
SKYLINE BLUE (sky blue) for one last match under the floodlights. You control
the coral side against an AI opponent: pass, shoot, press, and defend across
two 45-second halves. The lights follow the ball — bright at kick-off, dim at
the edges as the play builds, warm gold flaring at the goal when the ball
crosses the line, and full brightness again at full time.

- **4v4, you vs the AI.** One goalkeeper and three outfield players a side.
  Your teammates run, receive and defend on their own; the keeper dives.
- **Keyboard + mouse.** WASD moves the nearest player, Space switches
  control to the teammate closest to the ball, mouse click passes toward the
  cursor or shoots when you are in range.
- **A match that ends.** First half 45 seconds, a 3-second half-time, second
  half 45 seconds, then FULL TIME with the final score and VICTORY / DEFEAT /
  DRAW over the pitch — never a bare menu screen.
- **Read it at a glance.** Full pitch, both goals, both teams, the ball, a
  scoreboard and a clock are on screen in every frame.

## Play

Serve the game folder with any static server, or from this repository root:

```
node serve.ts
```

then open http://localhost:8080 in desktop Chrome. Click once to kick off.
WASD to move, Space to switch player, click to pass or shoot. R restarts
after full time.

## Files

- `game/index.html` — the page; `game/src/*.js` — one job per file:
  `config.js` (pitch, teams, timing), `world.js` (state, physics, rules),
  `playerAI.js` (teammate and opponent brains), `render.js` (pitch, city,
  players, HUD), `input.js` (keyboard + mouse), `shots.js` (staged
  screenshot scenes), `main.js` (loop and wiring).
- `screenshots/` — four real renders of the game's own code: kick-off,
  build-up, goal, full time.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.

Built by an AI agent for make.fun.
