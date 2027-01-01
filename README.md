<div align="center">

<img src="apps/web/public/fault-line.svg" width="68" height="68" alt="ThodJod’s split spade">

# ThodJod

**Split the stacks. Make them whole.**

2–8 players · 3 decks · 16 cards each by default

**[Play ThodJod on Google Cloud](https://thodjod.duckdns.org/)**

[How to play](#how-to-play) · [How it works](#how-it-works) · [Local setup](#local-setup) · [Deployment](DEPLOYMENT.md)

</div>

https://github.com/user-attachments/assets/18677b1a-3ef4-4251-8ab0-012485bb8a9e

**ThodJod means breaking and joining.** On your turn, every stack on the shared table is yours to split and rearrange. In the clip above, Alex opens a `4♠–6♠` run, then splits `7♥–9♥` off `3♥–9♥`, slides the exposed `6♥` onto `6♣ 6♦ 6♠`, and plays `2♥` above `3♥` to empty their hand and finish 1st—before opening **Miss Review** to replay an earlier turn where peeling `7♦` and `7♣` off two runs unlocked a legal `7♦ 7♣ 7♠` set.

## What makes ThodJod different

| Capability | What it does |
| --- | --- |
| **Live shared draft** | Split any run or rearrange stacks while everyone watches the table update in real time. **Undo** (up to 40 edits) and **Reset turn** let you explore boldly without losing the board. |
| **Miss Review** | Unlocks the moment your hand empties (and for everyone from **Final standings**). An on-demand HiGHS solver finds legal plays you drew past and animates the stacks rearranging before the card lands. |
| **Turn History & Replay** | Filter the turn ledger by category, **Locate** the exact physical card played across all three decks, **Replay** past turns on the board, and see your own drawn cards privately. |
| **Spectator hands & personal polish** | Choose from 18 table themes and five hand layouts, toggle synthesized Web Audio card cues, and track cumulative player stopwatches. Once you finish, browse remaining players’ hands via tabs. |

## How to play

### 1. Create or join a room

Choose **Create room** and share the five-character code or use **Copy link**. A link like `?room=ABCDE` opens **Join room** with the code filled in. A matching saved seat reconnects automatically, and opening another invite keeps your previous seat available by its code or link. To play two seats on one device, use a private window or a second browser profile.

![Two players in the lobby with the room code, critter picker, seat colors and Start game button](docs/assets/lobby.png)

Pick a critter and seat color. The host can set **Cards per player** in the lobby (`3–30`, default `16`), leaving at least one of the 156 cards in the draw pile. Once two players are seated, the host can lock the room and press **Start game**. A random player goes first.

### 2. Build, split, and finish

A **same-rank set** has three or four cards in different suits. A **same-suit run** has at least three consecutive cards. Aces can go low or high, but `K–A–2` cannot wrap around.

| On your turn | What to do |
| --- | --- |
| **Open a stack** | Select three cards in any order and choose **Play**. |
| **Rearrange the table** | Drag a card and everything below it, or click the card and then its destination. Aim at the top edge to prepend or the bottom card to append. Shift+drag to lasso and move multiple stacks together. |
| **Change your mind** | **Undo** steps back through 40 edits. **Reset turn** restores the turn-start board. |
| **Finish your turn** | Play one hand card onto a stack, lay a new trio, or **Draw 1**. Plays require a valid board; drawing keeps valid edits or restores the starting board if any stack is invalid. |

**Hand display.** Use the cards button beside the theme palette to choose **Classic** (default), **Sidecar**, **Island**, **Index**, or **Fan**. Your browser remembers both preferences. Classic keeps sorting visible. In the other layouts, open the small sort button beside your cards.

**Hand sorting & History.** **Suit** sorts `♦ → ♥ → ♣ → ♠`, and **Rank** breaks ties in that order—future draws follow the active sort, or drag sideways for manual order. **History** keeps opponents’ drawn cards private while showing yours alongside **Locate** and **Replay** controls.

**Miss Review & Spectating.** Emptying your hand places you immediately, reveals remaining players’ hands in spectator tabs, and unlocks **Miss Review** in the header. Step through or press **Play** on any missed turn to watch the solver rearrange the board; identical copies light up together and count as one choice. **Spectate live** returns to the table.

<details>
<summary>Finishing order, timers, extensions and reconnecting</summary>

- **Placements** — Empty hands place immediately. The last player places automatically. If the pile runs out or the host ends play after a finisher, remaining players rank by fewest cards. Ties share a place (`1, 2, 2, 4`).
- **Time used** — The stopwatch under each name totals that player’s turns, including extensions and overtime, even when the countdown is off. It survives refreshes, appears in **Final standings**, and resets for a rematch.
- **Turn timer & extensions** — Off by default. Set `5–3,600` seconds in **Host controls**. With **Grace on**, overtime lasts until the player finishes or the host skips; **Grace off** ends the turn at zero. Players get up to 3 time extensions per game on timed turns. Both a skip and a timeout draw one card under the usual draw rule.
- **Rejoin** — Refresh in the same browser profile at the same address. After **Leave room**, rejoin with the original code. Clearing site data loses your seat.
- **Offline** — With others online, a disconnected player’s turn ends with the same draw rule after 60 seconds, and hosting transfers after the same delay. Fully offline rooms expire after 24 hours by default.

</details>

## How it works

```mermaid
flowchart LR
  Client["React Client (Socket.IO)"] -->|"Command (id + room version)"| Queue["Per-Room Queue (tables.ts)"]
  Queue --> Engine["Rules Engine (3 decks, physical IDs)"]
  Engine --> DB[("PostgreSQL")]
  DB -->|"Per-seat RoomView"| Client
  DB -.->|"Saved draws (on demand)"| Solver["HiGHS Miss Review Worker"]
  Solver -.->|"Validated replay"| Client
```

### One server decides each turn

The React client sends moves over Socket.IO, each carrying a unique command ID and the room version the player saw. The [server](apps/server/src/tables.ts) serializes one move at a time per room and rejects duplicate commands, stale versions, and plays from the wrong seat.

### A shared draft makes splitting possible

The [rules engine](packages/game-engine/src/index.ts) runs independently of the UI, network, and database. It tracks every physical card across all three decks so identical faces stay distinct.

- **Start** — Saves the board snapshot at the beginning of the turn.
- **Rearrange** — Broadcasts working board edits live so temporary pairs can sit on the felt while you free their third card. **Undo** steps back one edit; **Reset turn** restores the snapshot.
- **Finish** — Every play requires a valid board. Every draw commits a valid layout or restores the turn-start layout before passing.

### One room, a different view for each player

The server writes every accepted change—including draft edits—to PostgreSQL before broadcasting a [separate view for each seat](apps/server/src/room.ts). Everyone sees the board, public history, and card counts, while only your own hand and drawn cards come through. A browser token reclaims your seat after refresh, and server restarts reload saved rooms and active deadlines.

### How Miss Review finds plays

Each actual draw privately stores the turn-start board and pre-draw hand with the room. A dedicated worker [analyzes saved turns](packages/game-engine/src/review.ts) on demand outside the live turn queue.

The solver checks every distinct hand trio and single card. For singles, it tries small rearrangements first, then uses HiGHS to cover exact counts across all 52 faces while preserving as many original stacks as possible (runs of 3–5 cards suffice because any longer run splits into a trio and a shorter run). The solver maps results back to physical card IDs and validates the final board before replay.

### Live deployment

A Google Compute Engine VM runs a single Node.js container. Caddy terminates HTTPS and proxies web and WebSocket traffic to Fastify, while Neon hosts PostgreSQL. Keeping one app instance gives each room a single queue and clock. See the [deployment guide](DEPLOYMENT.md) for configuration and backups.

## Local setup

<details>
<summary>Prerequisites, commands and tests</summary>

**Prerequisites:** Node.js `>= 24` and a local PostgreSQL database.

```bash
cp .env.example .env   # set DATABASE_URL to your local PostgreSQL instance
npm install
npm run migrate
npm run dev            # starts Fastify server + Vite web app
```

Other scripts:

- `npm test` — Run unit and rules-engine tests (Vitest)
- `npm run check` — Type-check all workspaces (`tsc --noEmit`)
- `npm run build` — Type-check, build the Vite web bundle, and bundle the server
- `npm run e2e` — Run Playwright end-to-end tests against a local test database

</details>

## License and credits

ThodJod is released under the [MIT License](LICENSE).

ThodJod pairs its [Fault Line mark](apps/web/public/fault-line.svg) and [critter avatars](apps/web/src/shell/PlayerAvatar.tsx) with [Lucide icons](https://lucide.dev/) and the [HiGHS](https://highs.dev/) optimization solver.
