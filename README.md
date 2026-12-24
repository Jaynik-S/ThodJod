# <img src="apps/web/public/fault-line.svg" width="32" height="32" alt=""> ThodJod

**Split the stacks. Make them whole.**

ThodJod means breaking and joining. At a private table for 2–8 players, you can split a run, move cards between stacks and build new sets. Leave every stack valid and race to empty your hand first.

One Node.js process serves the web build, owns the live rooms and saves every accepted change to PostgreSQL. There are no external runtime services beyond the database.

## Run locally

Use Node 24, npm and PostgreSQL 17. Run all commands at the repository root. On Windows use `npm.cmd` and `npx.cmd` if PowerShell blocks scripts.

**Already configured Windows checkout** — If `.local/data` is present, run `pwsh -File scripts/local-db.ps1` to ensure the portable PostgreSQL cluster is running on loopback port 55438. Keep the existing `.env`. Run `npm run build` after code changes, then `npm start`. Stop the app before running `pwsh -File scripts/local-db.ps1 stop`. The data, portable binaries and credentials stay outside Git. New clones can use the setup below.

1. Copy `.env.example` to `.env` if you do not already have one. Generate a password with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and replace both placeholders. For an existing database, set `DATABASE_URL` to its connection string. The database must exist and the role must be able to create schemas and tables.
2. Run `docker compose up -d db` if using the bundled database. Skip this for an existing PostgreSQL instance.
3. Run `npm ci`, then `npm run build` and `npm start`. Open **http://localhost:3017**. The server runs the checked-in Drizzle migrations before opening its listener.
4. For development use `npm run dev` instead of the compiled server. Open **http://localhost:5173**. Vite proxies Socket.IO to port 3017. Use the exact hostname shown, since WebSocket origins are checked.

For a Docker-only setup, complete step 1 and run `docker compose up --build -d`. Visit http://localhost:3017. Stop both services with `docker compose stop`. Keep the database volume. The password initializes the volume on first use only.

Create a room and share the five-character code. Join from a second browser profile or a private window. Tabs in the same profile share a seat. The host starts the game once at least two people have joined.

## Playing

- Each player gets 12 cards from three shuffled decks. The starting player is random. Start an empty board by selecting three cards and clicking **Play**, or draw one.
- A set has three or four cards of equal rank and distinct suits. A run ascends in one suit with at least three cards. Aces can start or end a run. K–A–2 is invalid.
- Drag a board card to move it and every card below it. You can also click a card and then click empty space or another stack. The insertion line follows your pointer regardless of legality. Click the top edge to prepend or the bottom card body to append. **Undo** steps back through up to 40 edits. **Reset turn** restores every starting stack and position.
- Split, move or join stacks until the whole board is valid. You may leave short or invalid groups while working. An accepted single hand card on a stack, a new independent three-card meld, or one draw commits the entire table and passes the turn. A rejected command keeps the draft. Three selected cards can be in any order.
- **Rank** and **Suit** keep the hand sorted through subsequent draws, including automatic draws. Drag sideways to switch back to manual order and append new cards on the right. A new card stays highlighted briefly in your hand. Refresh restores the same cards in server order.
- Open **History** and select a play to find the exact cards on the table, even after rearranging stacks. Only played cards are named. Draws stay private. Older entries saved without card IDs are still readable.
- Empty hands earn placements immediately. The last remaining player automatically places. If the pile runs out, or the host ends after a finisher, remaining players rank by fewest cards with competition ties (1, 2, 2, 4). Host end rolls back any current draft. Start a fresh room for another game.

## Recovery and time

The timer starts disabled. In **Host controls**, turn it on, set 5–3600 seconds and apply the change. Changing the settings during a game restarts the countdown. Each new turn has a fresh server deadline.

- **Grace on** allows the active player to keep working after zero. The host can then use **Skip turn** to undo the draft and pass without drawing. Previous Display only and Warning settings map to Grace on.
- **Grace off** restores the starting board, draws one card for the active player and passes the turn at zero. An overdue online turn is settled before a competing command or when restoring the server.

Refresh or reopen on the same browser and origin to recover the seat. After **Leave room** during a game, use **Join room** with the original code in that browser. A seat token determines identity. Losing site data loses access. The host can remove an offline unfinished player after confirmation. Their hand is shuffled back. A lobby departure releases the seat immediately.

An offline active seat gets 60 seconds from disconnection or the start of its turn, whichever is later. This takes precedence over drawing while disconnected. Reconnecting restores the original deadline, so an expired automatic timer can fire immediately. With nobody connected the table waits. The host transfers on departure or after 60 seconds offline to an online player. Fully offline rooms expire after 24 hours by default.

## Checks

```sh
npm run check
npm test
npm run build
npx playwright install chromium --only-shell
npm run e2e
```

The browser suite uses the compiled app, port 39471 and a new randomly named schema in a **loopback** PostgreSQL database. Set `TEST_DATABASE_URL` to choose a separate database. Otherwise it uses `DATABASE_URL`. Only its own temporary schema is dropped. It prepares explicit physical card IDs in PostgreSQL before launching the server. There is no fixture API. The restart scenario kills only the child process started by the test. Screenshots land in `test-results/`.

## Code map

| Path | Responsibility |
| --- | --- |
| `packages/shared/src/index.ts` | Zod input schemas, typed Socket.IO events, public room view and card identities |
| `packages/game-engine/src/` | Pure transitions, conservation, validation, placement and shuffling from supplied entropy |
| `apps/server/src/room.ts` | Host actions, clocks, history and per-seat projections |
| `apps/server/src/tables.ts` | Per-room queues, reconnects, expiry and durability before broadcast |
| `apps/server/src/store.ts` | Drizzle JSONB snapshots and compare-and-swap versions |
| `apps/web/src/main.tsx` | Browser session, acknowledgements and reconnect lifecycle |
| `apps/web/src/shell/` | Lobby, menus, placements, opponents and theme tokens in global.css |
| `apps/web/src/table/` | Pointer and click interactions, layout, animation and SVG cards |
| `e2e/game.spec.ts` | Multi-client production build tests |

See [deployment and security](DEPLOYMENT.md) before exposing the application.
