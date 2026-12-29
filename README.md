<div align="center">

<img src="apps/web/public/fault-line.svg" width="68" height="68" alt="ThodJod’s split spade">

# ThodJod

**Split the stacks. Make them whole.**

2–8 players · 3 decks · 16 cards each by default

**[Play ThodJod on Google Cloud](https://thodjod.duckdns.org/)**

[How to play](#how-to-play) · [How it works](#how-it-works) · [Deployment](DEPLOYMENT.md)

</div>

![Four players at a ThodJod table with the 7♦ selected and a 4♦–6♦ run on the board](docs/assets/table.png)

**ThodJod means breaking and joining.** In this browser game, the whole table is yours to rearrange on your turn. Play the selected 7♦ on the 4♦–6♦ run above, or split a longer run to free a card you need. The first player to empty their hand wins.

## How to play

Choose **Create room** and share the five-character code or use **Copy link**. A link like `?room=ABCDE` opens **Join room** with the code filled in. It contains only the room code. A matching saved seat reconnects automatically, and opening another invite keeps your previous seat available by its code or link. To play both seats on one device, use a private window or a second browser profile.

![Two players in the lobby with the room code, critter picker, seat colors and Start game button](docs/assets/lobby.png)

Pick a critter and color. The host can set **Cards per player** in the lobby (3–30, default 16). At least one of the 156 cards must remain in the draw pile. If more players join, the host may need to lower the setting before starting. Once two players are seated, the host can lock the room and press **Start game**. A random player goes first.

A **same-rank set** has three or four cards in different suits. A **same-suit run** has at least three consecutive cards. Aces can go low or high, but K–A–2 cannot wrap around.

| On your turn | What to do |
| --- | --- |
| Open a stack | Select three cards in any order and choose **Play**. |
| Rearrange the table | Drag a card and everything below it, or click the card and then its destination. Aim at the top edge to prepend or the bottom card to append. |
| Change your mind | **Undo** steps back through 40 edits. **Reset turn** restores the starting board. |
| Finish your turn | Add one hand card to a stack, play a new trio or **Draw 1**. Plays require a valid board. Drawing keeps valid edits or restores the starting board if any set is invalid. |

**Try a split.** From a 3♥–9♥ run, move 7♥–9♥ to open space. Slide the exposed 6♥ onto a set of three sixes. That leaves two valid runs. Play 2♥ from your hand above 3♥ to finish.

**Suit** sorts ♦ → ♥ → ♣ → ♠. **Rank** breaks ties in that order. Both sort future draws too. Drag sideways for manual order. **History** finds the exact card played, even among identical copies. It keeps drawn cards private.

**Miss Review** opens as soon as you empty your hand. Choose a finisher and step through turns where they drew despite having a legal play. Cycle through the options and press **Play** to see the stacks move before the card lands. Identical copies light up together and count as one choice. **Spectate live** takes you back to the table. Once the game ends, everyone can review every player from **Final standings**.

<details>
<summary>Finishing order, timers and reconnecting</summary>

- **Placements** — Empty hands place immediately. The last player places automatically. If the pile runs out or the host ends play after a finisher, remaining players rank by fewest cards. Ties share a place (1, 2, 2, 4).
- **Time used** — The stopwatch under each name adds up that player’s turns, including extensions and overtime, even when the countdown is off. It survives refreshes, appears in Final standings and resets for a rematch. Collapsed seats show only the active player’s time.
- **Turn timer** — Off by default. Set 5–3,600 seconds in **Host controls**. With **Grace on**, overtime lasts until the player finishes or the host skips. **Grace off** ends the turn at zero. Both a skip and a timeout draw one card under the usual draw rule.
- **Rejoin** — Refresh in the same browser profile at the same address. After **Leave room**, rejoin with the original code. Clearing site data loses your seat.
- **Offline** — With others online, a disconnected player’s turn ends with the same draw rule after 60 seconds. Hosting transfers after the same delay. Fully offline rooms expire after 24 hours by default.

</details>

## How it works

### One server decides each turn

The React client sends moves over Socket.IO. Each move carries a unique ID and the room version the player saw. The [server](apps/server/src/tables.ts) processes one move at a time per room. It rejects duplicate commands, stale versions and plays from the wrong seat.

### A shared draft makes splitting possible

The [rules engine](packages/game-engine/src/index.ts) runs independently of the UI, network and database. It tracks every physical card across all three decks, so even identical cards stay distinct.

- **Start** — The engine saves the board as it stood at the beginning of the turn.
- **Rearrange** — Everyone sees the working board as stacks move. A pair can sit on its own while you find its third card. **Undo** steps back one edit. **Reset turn** restores the starting board.
- **Finish** — A play requires a valid board. Every draw commits a valid layout or restores the turn-start layout before passing.

### One room, a different view for each player

The server saves each accepted change, including draft edits, to PostgreSQL before broadcasting it. It builds a [separate view for each seat](apps/server/src/room.ts). You see the board, public history and everyone’s card counts. Only your own hand comes through.

A token in your browser lets you reclaim your seat after a refresh. After a restart, the server reloads saved rooms and checks their deadlines.

The server keeps time for everyone. At zero, it draws a card unless grace is enabled. With grace, the host can trigger that same draw in overtime.

### How Miss Review finds plays

Each actual draw saves the turn-start board and pre-draw hand privately with the room. The server checks both seats before sending a review. A worker [analyzes the saved turns](packages/game-engine/src/review.ts) on demand, outside the live turn queue.

The solver checks each distinct hand trio and single card. For singles, it first tries small rearrangements, then uses HiGHS to cover the exact counts of all 52 faces while keeping as many original stacks as possible. Sets use distinct suits. Runs of three to five cards suffice because every longer run can split into a trio and a shorter valid run. The solver restores physical card IDs and validates the resulting board before replay.

### Live deployment


A Google Compute Engine VM runs one Node.js container. Caddy handles HTTPS and forwards web requests and WebSocket connections to Fastify. Neon hosts PostgreSQL. Keeping one app instance gives each room a single queue and clock. See the [deployment guide](DEPLOYMENT.md) for configuration and backups.

## License and credits

ThodJod is released under the [MIT License](LICENSE).

ThodJod pairs its [Fault Line mark](apps/web/public/fault-line.svg) and [critter avatars](apps/web/src/shell/PlayerAvatar.tsx) with [Lucide icons](https://lucide.dev/).
