<div align="center">

<img src="apps/web/public/fault-line.svg" width="68" height="68" alt="ThodJod’s split spade">

# ThodJod

**Split the stacks. Make them whole.**

2–8 players · 3 decks · 12 cards each

[Quick start](#quick-start) · [How to play](#how-to-play) · [How it works](#how-it-works) · [Deployment](DEPLOYMENT.md)

</div>

![Four players at a ThodJod table with the 7♦ selected and a 4♦–6♦ run on the board](docs/assets/table.png)

**ThodJod means breaking and joining.** In this browser game, the whole table is yours to rearrange on your turn. Play the selected 7♦ on the 4♦–6♦ run above, or split a longer run to free a card you need. The first player to empty their hand wins.

## Quick start

Use **Node.js 24**, npm and **PostgreSQL 17**.

1. For a fresh checkout, copy [`.env.example`](.env.example) to `.env`.
2. Point `DATABASE_URL` at a database where your role can create schemas and tables. Alternatively, replace both `replace_me` values with the same random hex password and run `docker compose up -d db --wait`.
3. Run the following from the repository root. Startup applies migrations automatically.

```sh
npm ci
npm run build
npm start
```

Open [localhost:3017](http://localhost:3017) and **Create room**. Try **Join room** in a private window using the five-character code. Regular tabs share a seat.

![Two players in the lobby with the room code, critter picker, seat colors and Start game button](docs/assets/lobby.png)

Pick a critter and color. Once two players are seated, the host can lock the room and press **Start game**. Each player gets 12 private cards. A random player goes first.

<details>
<summary>Development, Docker and Windows setup</summary>

- **Development** — Run `npm run dev` after `npm ci`. Open [localhost:5173](http://localhost:5173) exactly as shown. Vite proxies WebSockets and the server checks the origin.
- **Docker only** — Set `POSTGRES_PASSWORD` in `.env` before first launch. Run `docker compose up --build -d`, open [localhost:3017](http://localhost:3017) and use `docker compose stop` when done.
- **Windows** — Use `npm.cmd` and `npx.cmd` if PowerShell blocks scripts. For an existing `.local/data` cluster, run `pwsh -File scripts/local-db.ps1` and verify both database settings target loopback port 55438. Stop the app before `pwsh -File scripts/local-db.ps1 stop`.
- **Pooled connections** — Set `DATABASE_URL_UNPOOLED` for direct migrations to the same database. It defaults to `DATABASE_URL`.

</details>

## How to play

A **set** has three or four cards of one rank in different suits. A **run** has at least three consecutive cards of one suit. Aces can go low or high, but K–A–2 cannot wrap around.

| On your turn | What to do |
| --- | --- |
| Open a stack | Select three cards in any order and choose **Play**. |
| Rearrange the table | Drag a card and everything below it, or click the card and then its destination. Aim at the top edge to prepend or the bottom card to append. |
| Change your mind | **Undo** steps back through 40 edits. **Reset turn** restores the starting board. |
| Finish your turn | Add one hand card to a stack, play a new trio or **Draw 1**. Every stack must be valid before the turn passes. |

**Try a split.** From a 3♥–9♥ run, move 7♥–9♥ to open space. Slide the exposed 6♥ onto a set of three sixes. That leaves two valid runs. Play 2♥ from your hand above 3♥ to finish.

**Rank** and **Suit** sort future draws too. Drag sideways for manual order. **History** finds the exact card played, even among identical copies. Draws stay private.

<details>
<summary>Finishing order, timers and reconnecting</summary>

- **Placements** — Empty hands place immediately. The last player places automatically. If the pile runs out or the host ends play after a finisher, remaining players rank by fewest cards. Ties share a place (1, 2, 2, 4).
- **Timer** — Off by default. Set 5–3,600 seconds in **Host controls**. With **Grace on**, overtime lasts until the player finishes or the host skips without drawing. **Grace off** resets the draft, draws one and passes at zero.
- **Rejoin** — Refresh in the same browser profile at the same address. After **Leave room**, rejoin with the original code. Clearing site data loses your seat.
- **Offline** — With others online, a disconnected player’s turn resets and passes after 60 seconds. Hosting transfers after the same delay. Fully offline rooms expire after 24 hours by default.

</details>

## How it works

Play the 7♦ and the [React client](apps/web/src/main.tsx) sends a command with a unique ID and room version. The [Fastify server](apps/server/src/server.ts) accepts Socket.IO connections from the configured origin and checks commands against [Zod schemas](packages/shared/src/index.ts).

The [room queue](apps/server/src/tables.ts) handles one move at a time. The [game engine](packages/game-engine/src/index.ts) checks the stacks and accounts for all 156 cards. [Drizzle saves the snapshot](apps/server/src/store.ts) in PostgreSQL before the server sends [each player a separate view](apps/server/src/room.ts). Refreshing restores your hand without revealing it to others.

Run **one server instance** per database. See the [deployment guide](DEPLOYMENT.md) for HTTPS, WebSocket forwarding, backups and room retention.

<details>
<summary>Run the checks</summary>

Set `TEST_DATABASE_URL` to a loopback PostgreSQL URL or use a local `DATABASE_URL`. Unset `DATABASE_URL_UNPOOLED` in both your shell and `.env` for these tests. The test server inherits it for migrations.

```sh
npm run check
npm test
npm run build
npx playwright install chromium --only-shell
npm run e2e
```

[Playwright](e2e/game.spec.ts) runs the app on port 39471, cleans up its temporary schema and saves screenshots in `test-results/`. See [CI](.github/workflows/check.yml) for Linux setup.

</details>

## License and credits

The repository includes no root license file. The [package manifest](package.json) marks the project private and declares no license.

ThodJod pairs its [Fault Line mark](apps/web/public/fault-line.svg) and [critter avatars](apps/web/src/shell/PlayerAvatar.tsx) with [Lucide icons](https://lucide.dev/).
