# ninth-lantern-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/donglin3800/ninth-lantern-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/donglin3800/ninth-lantern-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

The Ninth Lantern: a maze game of tide and ember. Carry a lantern through five flooded archive depths, gather ember shards from the dead ends, chart the map as you walk, dodge wardens who hunt your light, and reach the exit gate before the tide floods the corridors. Chalk marks, blinding flares, echo pings and a stamina sprint change your route; every run is timed, step-counted and scored.

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 in a desktop browser
```

Controls: WASD / arrow keys move, mouse aims the lantern and click chalks a mark, Space chalk, F flare, Q echo ping, Shift sprint, P pause, R restart, H help, M sound, N new maze. No build step and no network requests: the game is plain static files under `game/`, with synthesised WebAudio sound.

`node main.ts` (Node 22.18+) copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes the `dossier.json` hand-in.

---

<sub>Entered on [make.fun](https://make.fun/?ref=frrbny3y&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
