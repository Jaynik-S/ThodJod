import { test, expect, type Page, type Browser } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { Pool } from 'pg'
import { join, newRoom, execute } from '../apps/server/src/room'
import { rank, suit } from '@thodjod/shared'
import { store } from '../apps/server/src/store'
import { checkFullscreen, checkHudSizes, checkSeats } from './hud'

const origin = 'http://127.0.0.1:39471'
const schema = 'test_' + randomUUID().replaceAll('-', '')
const url = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL!)
if (!['localhost', '127.0.0.1'].includes(url.hostname))
  throw new Error('Use a local PostgreSQL test database')
const pool = new Pool({ connectionString: url.href })
url.searchParams.set('options', '-c search_path=' + schema)
const db = store(url.href)
let proc: ChildProcess
async function launch() {
  proc = spawn(process.execPath, ['apps/server/dist/main.mjs'], {
    env: {
      ...process.env,
      DATABASE_URL: url.href,
      DATABASE_URL_UNPOOLED: url.href,
      ORIGIN: origin,
      PORT: '39471',
      HOST: '127.0.0.1',
      NODE_ENV: 'production',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  await Promise.race([
    once(proc.stdout!, 'data'),
    once(proc, 'exit').then(() => {
      throw new Error('Server exited')
    }),
  ])
  expect((await fetch(origin + '/healthz')).ok).toBeTruthy()
}
async function stop() {
  if (proc && proc.exitCode === null && proc.signalCode === null) {
    const stopped = once(proc, 'exit')
    proc.kill('SIGKILL')
    await stopped
  }
}
const saved = async (code: string) => (await db.load()).find((r) => r.code === code)!
const card = (page: Page, id: number) => page.locator('[data-card="' + id + '"]')
const board = (page: Page) => page.getByTestId('board')
const draw = (page: Page) => page.getByRole('button', { name: /draw 1/i }).first()

function fixture(code: string, crowded = false) {
  const now = Date.now()
  const r = newRoom(code, now)
  const seats = ['Alex Morgan', 'Maya Chen', 'Leo Park', 'Sam Rivera']
    .slice(0, crowded ? 4 : 2)
    .map((n) => join(r, n, now))
  const me = seats[0].seat.id
  execute(r, me, { id: randomUUID(), version: 0, action: { type: 'start' } }, now)
  const g = r.game!
  g.active = me
  g.board = [{ x: 170, y: 80, cards: [0, 1, 2, 3, 4] }]
  if (crowded) {
    g.board = [{ x: 490, y: 24, cards: Array.from({ length: 13 }, (_, i) => i + 13) }]
    const columns = [38, 152, 261, 382, 609, 718, 831, 941, 1055, 1168, 1274]
    for (let i = 0; i < 22; i++) {
      const first = 52 + 13 * Math.floor(i / 4) + 3 * (i % 4)
      g.board.push({
        x: columns[i % 11] + (i >= 11 ? -9 : 0),
        y: i < 11 ? 10 + ((i * 37) % 80) : 260 + ((i * 31) % 72),
        cards: [first, first + 1, first + 2],
      })
    }
  }
  g.turnStart = structuredClone(g.board)
  const used = new Set(g.board.flatMap((s) => s.cards))
  const hand =
    code === 'PLAYS'
      ? [43, 44, 45]
      : crowded
        ? [0, 41, 29, 36, 2, 45, 37, 27, 9, 43, 31, 50]
        : [54, 13, 14, 15, 29, 42, 8, 23, 33, 5, 19, 50]
  hand.forEach((n) => used.add(n))
  const left = Array.from({ length: 156 }, (_, i) => i).filter((n) => !used.has(n))
  g.hands[me] = hand
  for (const [i, p] of seats.slice(1).entries()) g.hands[p.seat.id] = left.splice(0, [8, 11, 6][i])
  g.pile = left
  r.version = 1
  return { r, seats }
}
const lobby = newRoom('DEALS', Date.now())
const lobbyHost = join(lobby, 'Host', Date.now())
for (const name of ['A', 'B', 'C', 'D']) join(lobby, name, Date.now())
lobby.handSize = 30
lobby.version = 1

function fullTable() {
  const now = Date.now()
  const r = newRoom('EIGHT', now)
  const seats = ['Maya', 'Arjun', 'Priya', 'Leo', 'Sana', 'Dev', 'Nina', 'Sam'].map((name) =>
    join(r, name, now),
  )
  const host = seats[0]!.seat.id
  execute(r, host, { id: randomUUID(), version: 0, action: { type: 'start' } }, now)
  r.game!.active = host
  r.version = 1
  return { r, seats }
}
const eight = fullTable()
const longSeat = eight.seats[1].seat
longSeat.name = 'W'.repeat(24)
const longHand = eight.r.game!.hands[longSeat.id]
longHand.push(...eight.r.game!.pile.splice(0, 16 - longHand.length))
eight.r.gameStartedAt = Date.now() - 3_610_000
const split = fixture('SPLIT'),
  crowd = fixture('CROWD', true)
const finish = fixture('PLAYS', true)
const palettes = fixture('HONEY', true)
const displays = fixture('HANDS')
const clocks = fixture('TIMES', true)
clocks.r.turnTotalsMs = { [clocks.r.host]: 65000 }
const podium = fullTable()
podium.r.code = 'FINAL'
podium.r.gameStartedAt = Date.now() - 1968000
podium.seats[2].seat.name = 'W'.repeat(24)
podium.r.turnTotalsMs = Object.fromEntries(
  podium.r.players.map(({ id }, i) => [id, (211 + 10 * i) * 1000]),
)
const lastGame = podium.r.game!
for (const [i, seat] of podium.r.players.entries()) {
  lastGame.pile.push(...lastGame.hands[seat.id].splice([0, 0, 0, 2, 2, 4, 5, 6][i]))
}
lastGame.placements = podium.r.players.slice(0, 3).map(({ id }, i) => ({ id, rank: i + 1 }))
lastGame.order = podium.r.players.slice(3).map((p) => p.id)
lastGame.active = lastGame.order[0]
execute(
  podium.r,
  podium.r.host,
  { id: randomUUID(), version: 1, action: { type: 'end' } },
  podium.r.gameStartedAt + 1968000,
)
function reviewFixture(code: string, stacks: number[][], hands: number[][], draws: number[]) {
  const table = fixture(code, hands.length === 4)
  const g = table.r.game!
  g.board = stacks.map((cards, i) => ({ cards, x: 476 + i * 158, y: 120 }))
  g.turnStart = structuredClone(g.board)
  g.order = table.seats.map((s) => s.seat.id)
  g.hands = Object.fromEntries(g.order.map((id, i) => [id, hands[i]]))
  const used = new Set([...g.board.flatMap((g) => g.cards), ...hands.flat(), ...draws])
  g.pile = [...draws, ...Array.from({ length: 156 }, (_, i) => i).filter((id) => !used.has(id))]
  return table
}
const review = reviewFixture(
  'MISSD',
  [
    [0, 1, 2],
    [52, 53, 54],
    [13, 14, 15],
  ],
  [[3, 55, 4, 5], [16, 17], [29, 30, 31], [49]],
  [56, 18, 32, 50, 57],
)
const shuffle = reviewFixture(
  'CHAIN',
  [
    [0, 1, 2, 3, 4, 5, 6],
    [29, 30, 31, 32],
  ],
  [[16, 17], [8]],
  [18, 19],
)
const replay = reviewFixture(
  'REPLY',
  [[0, 1, 2, 3, 4]],
  [
    [54, 8],
    [13, 14, 15, 19],
  ],
  [20],
)
function seedReplay(action: Parameters<typeof execute>[2]['action']) {
  const { r } = replay
  execute(r, r.game!.active!, { id: randomUUID(), version: r.version, action }, Date.now())
}
seedReplay({ type: 'move', card: 0, to: null, index: 0, x: 350, y: 90 })
seedReplay({ type: 'draw' })
seedReplay({ type: 'meld', cards: [13, 14, 15] })
seedReplay({ type: 'move', card: 2, to: null, index: 0, x: 220, y: 90 })
seedReplay({ type: 'play', card: 54, to: 0, index: 2 })
// Resume host and active seat together if earlier tests outlast disconnect grace.
replay.r.host = replay.seats[1].seat.id
const sorted = fixture('SORTS')
const boxes = fixture('BOXES')
boxes.r.game!.board[0].y = 800
boxes.r.game!.turnStart = structuredClone(boxes.r.game!.board)
const grace = fixture('GRACE')
const opening = reviewFixture(
  'FIRST',
  [],
  [
    [0, 1, 2, 8],
    [3, 9],
  ],
  [],
)
const distant = reviewFixture(
  'BELOW',
  [[0, 1, 2]],
  [
    [3, 8],
    [9, 10],
  ],
  [],
)
distant.r.game!.board[0].y = 1300
distant.r.game!.turnStart = structuredClone(distant.r.game!.board)
async function restore(browser: Browser, fixture: typeof split, seat = 0) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await p.addInitScript((value) => localStorage.setItem('thodjod.seat', JSON.stringify(value)), {
    type: 'resume',
    code: fixture.r.code,
    token: fixture.seats[seat].token,
  })
  await p.goto(origin)
  await expect(board(p)).toBeVisible()
  return p
}
test.beforeAll(async () => {
  await pool.query('CREATE SCHEMA ' + schema)
  await db.migrate()
  await db.save(eight.r)
  await db.save(lobby)
  await db.save(split.r)
  await db.save(crowd.r)
  await db.save(finish.r)
  await db.save(palettes.r)
  await db.save(displays.r)
  await db.save(clocks.r)
  await db.save(podium.r)
  await db.save({ ...podium.r, code: 'MUSIC' })
  await db.save(review.r)
  await db.save(shuffle.r)
  await db.save(replay.r)
  await db.save(sorted.r)
  await db.save(boxes.r)
  await db.save(grace.r)
  await db.save(opening.r)
  await db.save(distant.r)
  await launch()
})
test.afterAll(async () => {
  await stop()
  await db.close()
  await pool.query('DROP SCHEMA ' + schema + ' CASCADE')
  await pool.end()
})
test('hand displays are personal, persist, and keep the selected trio playable', async ({
  browser,
}) => {
  const host = await restore(browser, displays)
  const guest = await restore(browser, displays, 1)
  const hand = host.getByRole('region', { name: 'Your hand' })
  const trigger = host.getByRole('button', { name: 'Choose a hand display' })
  const picker = host.getByRole('dialog', { name: 'Choose a hand display' })
  const sort = hand.getByRole('button', { name: 'Sort hand' })
  const before = await saved('HANDS')
  await expect(hand).toHaveAttribute('data-hand-display', 'classic')
  const originalHeight = (await hand.boundingBox())!.height
  await trigger.click()
  await picker.getByRole('radio', { name: /Fan/ }).click()
  await card(host, 54).dragTo(card(host, 15))
  await expect(hand.locator('[data-card]').nth(3)).toHaveAttribute('data-card', '54')
  for (const id of [13, 14, 15]) await card(host, id).click()
  await trigger.click()
  await expect(picker.getByRole('radio')).toHaveCount(5)
  await host.keyboard.press('ArrowDown')
  await expect(picker.getByRole('radio', { name: /Classic/ })).toBeChecked()
  await expect(hand.locator('[data-card]').nth(3)).toHaveAttribute('data-card', '54')
  await host.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  for (const name of ['Sidecar', 'Island', 'Index', 'Fan']) {
    await trigger.click()
    await picker.getByRole('radio', { name: new RegExp(name) }).click()
    await expect(hand).toHaveAttribute('data-hand-display', name.toLowerCase())
    expect((await hand.boundingBox())!.height).toBeLessThan(originalHeight)
    await expect(hand.getByRole('button', { name: 'Play', exact: true })).toBeEnabled()
    await sort.click()
    await expect(hand.getByRole('button', { name: 'Rank' })).toBeInViewport({ ratio: 1 })
    await host.keyboard.press('Escape')
    await expect(sort).toHaveAttribute('aria-expanded', 'false')
    await expect(hand.locator('[data-card][aria-pressed=true]')).toHaveCount(3)
    await sort.click()
    await hand.getByRole('button', { name: 'Suit' }).click()
    await expect(sort).toHaveAttribute('aria-expanded', 'false')
    await host.screenshot({ path: test.info().outputPath(name + '.png'), animations: 'disabled' })
  }
  await expect(guest.getByRole('region', { name: 'Your hand' })).toHaveAttribute(
    'data-hand-display',
    'classic',
  )
  expect((await saved('HANDS')).version).toBe(before.version)
  await host.reload()
  await expect(hand).toHaveAttribute('data-hand-display', 'fan')
  await host.setViewportSize({ width: 320, height: 568 })
  await trigger.click()
  await expect(picker).toBeInViewport({ ratio: 1 })
  await picker.getByRole('radio', { name: /Classic/ }).click()
  await expect(hand.getByRole('group', { name: 'Sort hand' })).toBeVisible()
  await trigger.click()
  await picker.getByRole('radio', { name: /Index/ }).click()
  await sort.click()
  await host.keyboard.press('Tab')
  await expect(hand.getByRole('button', { name: 'Rank' })).toBeFocused()
  await host.keyboard.press('Enter')
  await expect(sort).toBeFocused()
  await host.setViewportSize({ width: 1440, height: 900 })
  for (const id of [13, 14, 15]) await card(host, id).click()
  await hand.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(draw(guest)).toBeEnabled()
  await expect(hand.locator('[data-card]')).toHaveCount(9)
  await host.close()
  await guest.close()
})
test('themes are personal and survive rejoining without disturbing a selected card', async ({
  browser,
}) => {
  const host = await restore(browser, palettes)
  const guest = await restore(browser, palettes, 1)
  await card(host, 45).click()
  const before = await saved('HONEY')
  const trigger = host.getByRole('button', { name: 'Choose a theme' })
  await trigger.click()
  const picker = host.getByRole('dialog', { name: 'Choose a theme' })
  await expect(picker.getByRole('radio')).toHaveCount(18)
  await expect(picker.getByRole('radio').last()).toBeInViewport({ ratio: 1 })
  for (const name of [
    'Honeycomb',
    'Sea Glass',
    'Olive Grove',
    'Rosewater',
    'Peony',
    'Fig',
    'Flax',
    'Limoncello',
    'Celadon',
    'Iris',
    'Persimmon',
    'Fjord',
    'Redwood',
    'Juniper',
    'Nocturne',
    'Graphite',
    'Blue Hour',
  ]) {
    const option = picker.getByRole('radio', { name })
    await option.click()
    await expect(option).toBeChecked()
    await expect(host.locator('html')).toHaveAttribute(
      'data-theme',
      name.toLowerCase().replace(' ', '-'),
    )
    await expect(guest.locator('html')).toHaveAttribute('data-theme', 'sandalwood')
  }
  await host.screenshot({ path: test.info().outputPath('picker.png') })
  await host.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(card(host, 45)).toHaveAttribute('aria-pressed', 'true')
  expect((await saved('HONEY')).version).toBe(before.version)
  await host.reload()
  await expect(draw(host)).toBeEnabled()
  await expect(host.locator('html')).toHaveAttribute('data-theme', 'blue-hour')
  await host.setViewportSize({ width: 320, height: 568 })
  await trigger.click()
  await expect(picker).toBeInViewport({ ratio: 1 })
  await picker.getByRole('radio', { name: 'Graphite' }).click()
  await host.keyboard.press('Escape')
  await trigger.click()
  await expect(picker.getByRole('radio', { name: 'Graphite' })).toBeInViewport({ ratio: 1 })
  await host.keyboard.press('ArrowRight')
  await expect(picker.getByRole('radio', { name: /Sandalwood/ })).toBeChecked()
  await picker.getByRole('radio', { name: 'Fig' }).click()
  await expect(picker.getByRole('heading')).toBeInViewport({ ratio: 1 })
  await host.screenshot({ path: test.info().outputPath('picker-mobile.png') })
  await host.keyboard.press('Escape')
  await draw(host).click()
  const cue = guest.getByTestId('hand-spotlight')
  await expect(cue).toHaveAttribute('data-phase', 'spotlight')
  await expect(host.getByTestId('hand-spotlight')).toHaveCount(0)
  await expect(host.getByRole('heading', { name: /Maya Chen/ })).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Your turn' })).toHaveCount(1)
  const hand = guest.getByRole('region', { name: 'Your hand' })
  await expect(hand.getByRole('heading', { name: 'Your turn' })).toBeVisible()
  const first = hand.locator('[data-card]').first()
  await first.click()
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await guest.screenshot({ path: test.info().outputPath('spotlight.png') })
  await expect(cue).toHaveAttribute('data-phase', 'settled', { timeout: 6500 })
  await guest.reload()
  await expect(cue).toHaveAttribute('data-phase', 'settled')
  await guest.screenshot({ path: test.info().outputPath('settled.png') })

  // Check the lifted cards and their corner badges against the controls and scroll clip.
  const cards = hand.locator('[data-card]')
  for (const index of [2, 3, 4]) await cards.nth(index).click()
  for (const [width, height] of [
    [1440, 900],
    [1024, 700],
    [375, 667],
  ]) {
    await guest.setViewportSize({ width, height })
    await cards.nth(3).hover()
    await expect(hand.getByRole('heading', { name: 'Your turn' })).toBeInViewport({ ratio: 1 })
    const selected = hand.locator('[data-card][aria-pressed="true"]')
    const clearance = await selected.evaluateAll(async (els) => {
      const animations = els.flatMap((el) => el.getAnimations())
      await Promise.allSettled(animations.map((animation) => animation.finished))
      return els.map((el) => {
        const stage = el.parentElement!
        const controls = stage.previousElementSibling!.getBoundingClientRect()
        const clip =
          getComputedStyle(stage).overflowY === 'visible' ? 0 : stage.getBoundingClientRect().top
        const badge = el.lastElementChild!.getBoundingClientRect()
        const top = Math.min(el.getBoundingClientRect().top - 3, badge.top)
        return top - Math.max(controls.bottom, clip)
      })
    })
    expect(clearance).toHaveLength(3)
    expect(Math.min(...clearance)).toBeGreaterThanOrEqual(0)
  }
  await hand.getByRole('button', { name: 'Clear selection' }).click()
  await draw(guest).click()
  await expect(cue).toHaveCount(0)
  await host.close()
  await guest.close()
})

test('untimed player totals survive refresh and freeze on handoff', async ({ browser }) => {
  const page = await restore(browser, clocks)
  const times = page.locator('header li time:visible')
  await expect(times).toHaveCount(4)
  const first = times.first()
  const seconds = async () => Number((await first.getAttribute('datetime'))!.slice(2, -1))
  const initial = await seconds()
  expect(initial).toBeGreaterThanOrEqual(65)
  await expect.poll(seconds).toBeGreaterThan(initial)
  await expect(times.nth(1)).toHaveText('00:00')
  await page.reload()
  await expect(times).toHaveCount(4)
  expect(await seconds()).toBeGreaterThan(initial)
  await draw(page).click()
  await expect(draw(page)).toBeDisabled()
  const frozen = await seconds()
  await expect(times.nth(1)).not.toHaveText('00:00')
  expect(await seconds()).toBe(frozen)
  await page.reload()
  await expect(first).toHaveAttribute('datetime', `PT${frozen}S`)
  await page.close()
})

test('Golden Hour plays once, Slow Pour loops in the lobby and gameplay stops music', async ({
  page,
  browser,
}) => {
  const room = { ...podium.r, code: 'MUSIC' }
  await page.addInitScript((token) => {
    localStorage.setItem('thodjod.seat', JSON.stringify({ type: 'resume', code: 'MUSIC', token }))
    // Observe real decoded music sources without substituting the audio engine.
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && this.buffer.duration > 10) {
        const log = document.documentElement.dataset
        const label = Math.round(this.buffer.duration) + (this.loop ? ' loop' : ' once')
        log.tracks = (log.tracks ?? '') + label + '/'
        this.addEventListener('ended', () => {
          log.stopped = label
        })
      }
      start.apply(this, args)
    }
  }, podium.seats[0].token)
  const html = page.locator('html')
  await page.goto(origin)
  const results = page.getByRole('dialog', { name: 'Final standings' })
  await expect(html).toHaveAttribute('data-tracks', '26 once/')
  await results.getByRole('button', { name: 'View board' }).click()
  await page.getByRole('button', { name: 'Show final standings' }).click()
  const guest = await restore(browser, { r: room, seats: podium.seats }, 1)
  await results.getByRole('button', { name: 'Play again' }).click()
  await page.getByRole('button', { name: 'Return to lobby' }).click()
  await expect(html).toHaveAttribute('data-stopped', '26 once')
  await expect(html).toHaveAttribute('data-tracks', '26 once/31 loop/')
  await page.setViewportSize({ width: 320, height: 640 })
  const mute = page.getByRole('button', { name: 'Mute sound' })
  await expect(mute).toBeInViewport({ ratio: 1 })
  await mute.click()
  await page.getByRole('button', { name: 'Unmute sound' }).click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(board(page)).toBeVisible()
  await expect(html).toHaveAttribute('data-stopped', '31 loop')
  await expect(html).toHaveAttribute('data-tracks', '26 once/31 loop/')
  await guest.close()
})

test('eight-seat podium keeps tied players, board access and host rematch', async ({ browser }) => {
  const host = await restore(browser, podium)
  const guest = await restore(browser, podium, 1)
  const results = host.getByRole('dialog', { name: 'Final standings' })
  await expect(results.locator('[data-avatar-player]')).toHaveCount(8)
  await expect(results.getByText('2 cards left')).toHaveCount(2)
  await expect(results.getByText('32:48')).toBeVisible()
  const totals = results.locator('time[title="Total time used"]')
  await expect(totals).toHaveCount(8)
  await expect(totals.filter({ hasText: '03:31' })).toBeVisible()
  await expect(totals.filter({ hasText: '04:41' })).toBeVisible()
  await expect(guest.getByRole('button', { name: 'Play again' })).toHaveCount(0)
  await results.getByRole('button', { name: 'View board' }).click()
  await host.getByRole('button', { name: 'Show final standings' }).click()
  await host.getByRole('button', { name: 'Choose a theme' }).click()
  await host.getByRole('radio', { name: 'Fig' }).click()
  await host.keyboard.press('Escape')
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 568],
  ]) {
    await host.setViewportSize({ width, height })
    await expect(results).toBeInViewport()
    if (width === 1440)
      await expect(results.getByRole('button', { name: 'Play again' })).toBeInViewport({ ratio: 1 })
    expect(await results.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await host.screenshot({ path: test.info().outputPath('podium-' + width + '.png') })
  }
  await guest.getByRole('button', { name: 'Miss Review' }).click()
  await expect(guest.getByLabel('Review player')).toBeVisible()
  await results.getByRole('button', { name: 'Play again' }).click()
  await host.getByRole('button', { name: 'Return to lobby' }).click()
  const start = host.getByRole('button', { name: 'Start game' })
  await expect(start).toBeEnabled()
  await expect(guest.getByLabel('Review player')).toHaveCount(0)
  await start.click()
  await expect(board(guest)).toBeVisible()
  const tip = host.getByText('Fullscreen recommended')
  await expect(tip).toBeInViewport({ ratio: 1 })
  await host.screenshot({ path: test.info().outputPath('rematch-tip.png') })
  await host.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(guest.getByText('Fullscreen recommended')).toHaveCount(0, { timeout: 7500 })
  await expect(host.locator('html')).toHaveAttribute('data-theme', 'fig')
  await expect(results).toHaveCount(0)
  await host.close()
  await guest.close()
})

test('a full table keeps compact critters and the active player badge', async ({ browser }) => {
  const host = await restore(browser, eight)
  const guest = await restore(browser, eight, 1)
  await expect(host.getByText('Fullscreen recommended')).toHaveCount(0)
  const badges = host.locator('header li svg[viewBox="0 0 100 100"]')
  await expect(badges).toHaveCount(8)
  await expect(badges.last()).toBeInViewport({ ratio: 1 })
  await expect(badges.first()).toHaveCSS('width', '28px')
  await expect(guest.locator('svg[viewBox="0 0 100 100"][class*="turnAvatar"]')).toHaveCSS(
    'width',
    '24px',
  )
  await host.screenshot({ path: test.info().outputPath('eight.png') })
  await guest.screenshot({ path: test.info().outputPath('turn.png') })
  await checkFullscreen(host)
  const ids = eight.r.players.map((p) => p.id)
  await checkSeats(guest, ids, 'Maya')
  await draw(host).click()
  await expect(draw(guest)).toBeEnabled()
  await checkSeats(guest, ids, longSeat.name)
  await checkSeats(host, ids, longSeat.name)
  await checkHudSizes(guest, longSeat.name)
  await expect(guest.locator('header li time:visible')).toHaveCount(1)
  await expect(guest.locator('header li[aria-current] time')).toBeInViewport({ ratio: 1 })
  await expect(guest.getByLabel('Game duration')).toHaveText(/^01:\d\d:\d\d$/)
  await guest.reload()
  await expect(guest.getByLabel('Game duration')).toHaveText(/^01:\d\d:\d\d$/)
  await host.close()
  await guest.close()
})

test('a sixth join keeps the oversized deal visible until the host lowers it', async ({
  page,
  browser,
}) => {
  await page.addInitScript(
    (token) =>
      localStorage.setItem(
        'thodjod.seat',
        JSON.stringify({ type: 'resume', code: 'DEALS', token }),
      ),
    lobbyHost.token,
  )
  await page.goto(origin)
  const start = page.getByRole('button', { name: 'Start game' })
  await expect(start).toBeEnabled()
  const guest = await browser.newPage()
  await guest.goto(origin)
  await guest.getByRole('tab', { name: 'Join room' }).click()
  await guest.locator('#entry-name').fill('Six')
  await guest.locator('#entry-code').fill('DEALS')
  await guest.getByRole('button', { name: 'Join room' }).click()
  for (const p of [page, guest]) await expect(p.getByRole('alert')).toContainText('25 or fewer')
  const size = page.getByLabel('Cards per player')
  await expect(size).toHaveValue('30')
  await expect(start).toBeDisabled()
  await size.selectOption('25')
  await expect(start).toBeEnabled()
  await guest.evaluate(() => document.documentElement.requestFullscreen())
  await start.click()
  await expect(guest.locator('[data-card]')).toHaveCount(25)
  await expect(guest.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible()
  await expect(guest.getByText('Fullscreen recommended')).toHaveCount(0)
  await expect(page.getByText('Fullscreen recommended')).toBeVisible()
  await page.getByRole('button', { name: 'Enter fullscreen' }).click()
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible()
  await expect(page.getByText('Fullscreen recommended')).toHaveCount(0)
  expect((await saved('DEALS')).game!.pile).toHaveLength(6)
  await guest.close()
})

test('invites respect saved seats, history, invalid codes and locked tables', async ({
  page,
  browser,
}) => {
  const create = async (p: Page, name: string) => {
    await p.goto(origin)
    await p.locator('#entry-name').fill(name)
    await p.getByRole('button', { name: 'Create room' }).click()
    await expect(p).toHaveURL(/\/\?room=[A-Z0-9]{5}$/)
    return p.url()
  }
  const first = await create(page, 'Alex')
  await page.goBack()
  await expect(page).toHaveURL(origin + '/')
  await expect(page.getByRole('tab', { name: 'Create room' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page.goForward()
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
  await page.goto(origin + '/?room=BAD-CODE')
  await expect(page.locator('#entry-code')).toHaveValue('')
  await expect(page.getByText('Room code must be 5 letters or numbers.')).toBeVisible()
  await page.evaluate(() =>
    localStorage.setItem(
      'thodjod.seat.00000',
      JSON.stringify({ type: 'resume', code: '00000', token: 'a'.repeat(64) }),
    ),
  )
  await page.goto(origin + '/?room=00000')
  await expect(page.locator('#entry-code')).toHaveValue('00000')
  await expect(page.getByRole('alert')).toContainText('Room not found')
  expect(await page.evaluate(() => localStorage.getItem('thodjod.seat.00000'))).toBeNull()
  await page.locator('#entry-name').fill('Alex')
  await page.getByRole('button', { name: 'Join room' }).click()
  await expect(page.getByRole('alert')).toContainText('Room not found')

  const host = await browser.newPage()
  const second = await create(host, 'Maya')
  await host.getByRole('button', { name: 'Lock room' }).click()
  await expect(host.getByRole('button', { name: 'Unlock room' })).toBeVisible()
  await page.goto(second.toLowerCase())
  await expect(page.locator('#entry-code')).toHaveValue(second.slice(-5))
  await page.locator('#entry-name').fill('Alex')
  const join = page.getByRole('button', { name: 'Join room' })
  await join.click()
  await expect(page.getByRole('alert')).toContainText('closed')
  await host.getByRole('button', { name: 'Unlock room' }).click()
  await expect(host.getByRole('button', { name: 'Lock room' })).toBeVisible()
  await join.click()
  await expect(page).toHaveURL(second)
  await expect(page.getByRole('button', { name: 'Table menu' })).toBeVisible()
  await page.goto(first)
  await expect(page.getByRole('button', { name: 'Start game' })).toBeDisabled()
  await page.goto(second)
  await expect(page.getByRole('button', { name: 'Table menu' })).toBeVisible()
  await page.getByRole('button', { name: 'Leave room' }).click()
  await expect(page).toHaveURL(origin + '/')
  await page.goto(first)
  await expect(page.getByRole('button', { name: 'Start game' })).toBeDisabled()
  await host.close()
})

test('two browsers create, join, draw privately, reload and switch turns', async ({
  page,
  browser,
}) => {
  const guestContext = await browser.newContext()
  const b = await guestContext.newPage()
  await page.goto(origin)
  await expect(
    page.getByRole('heading', { name: 'Split the stacks. Make them whole.' }),
  ).toBeVisible()
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/fault-line.svg')
  const icon = await page.request.get(origin + '/fault-line.svg')
  expect(icon.ok()).toBe(true)
  expect(icon.headers()['content-type']).toContain('image/svg+xml')
  await page.screenshot({ path: test.info().outputPath('entry.png') })
  await page.locator('#entry-name').fill('Alex Morgan')
  await page.getByRole('button', { name: 'Create room' }).click()
  const start = page.getByRole('button', { name: /Start game/i })
  await expect(start).toBeDisabled()
  const code = await page.evaluate(() => JSON.parse(localStorage.getItem('thodjod.seat')!).code)
  const link = origin + '/?room=' + code
  await expect(page).toHaveURL(link)
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          document.body.dataset.copied = value
        },
      },
    }),
  )
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-copied', link)
  await b.goto(link)
  await expect(b.getByRole('tab', { name: 'Join room' })).toHaveAttribute('aria-selected', 'true')
  await expect(b.locator('#entry-code')).toHaveValue(code)
  await b.locator('#entry-name').fill('Maya Chen')
  await b.getByRole('button', { name: 'Join room' }).click()
  await expect(start).toBeEnabled()
  const size = page.getByLabel('Cards per player')
  await expect(size).toHaveValue('16')
  await expect(b.getByRole('combobox')).toHaveCount(0)
  await size.selectOption('30')
  await expect(b.getByText('30', { exact: true })).toBeVisible()
  await size.selectOption('16')
  await expect(b.getByText('16', { exact: true })).toBeVisible()
  const critters = page.getByRole('group', { name: 'Critter' })
  await expect(critters.getByRole('button')).toHaveCount(12)
  await expect(page.getByRole('group', { name: 'Seat color' }).getByRole('button')).toHaveCount(8)
  await expect(critters.getByRole('button', { name: /Bear/ })).toBeDisabled()
  await critters.getByRole('button', { name: 'Duck' }).press('Enter')
  await expect(b.getByRole('button', { name: /Duck.*Alex/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Ochre' }).click()
  await expect(b.getByRole('button', { name: /Ochre.*Alex/ })).toBeDisabled()
  await expect(b.getByRole('button', { name: 'Honey' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Duck', pressed: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('lobby.png') })
  await start.click()
  await expect(page.getByText('Fullscreen recommended')).toBeVisible()
  await expect(page.locator('#fullscreen-tip')).toHaveCSS('opacity', '1')
  await expect(page.getByRole('button', { name: 'Enter fullscreen' })).toHaveCSS(
    'transform',
    'matrix(1.26, 0, 0, 1.26, 0, 0)',
  )
  await page.screenshot({ path: test.info().outputPath('fullscreen-tip.png') })
  await page.getByLabel('Game duration').click()
  await expect(page.getByText('Fullscreen recommended')).toHaveCount(0)
  for (const p of [page, b]) {
    await expect(p.locator('[data-card]')).toHaveCount(16)
    await expect(p).toHaveURL(link)
  }
  const [a, next] = (await draw(page).isEnabled()) ? [page, b] : [b, page]
  await draw(a).click()
  await expect(a.locator('[data-card]')).toHaveCount(17)
  await expect(draw(next)).toBeEnabled()
  const ids = async (p: Page) =>
    p
      .locator('[data-card]')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-card')).sort())
  const before = await ids(a)
  expect((await ids(next)).filter((id) => before.includes(id))).toEqual([])
  await a.reload()
  await expect(a.locator('[data-card]')).toHaveCount(17)
  expect(await ids(a)).toEqual(before)
  await draw(next).click()
  await expect(draw(a)).toBeEnabled()
  const duplicate = await guestContext.newPage()
  await duplicate.goto(link)
  await expect(duplicate.locator('[data-card]')).toHaveCount(17)
  await b.getByRole('button', { name: 'Table menu' }).click()
  await b.getByRole('button', { name: 'Leave room' }).click()
  await expect(b).toHaveURL(origin + '/')
  await expect(duplicate).toHaveURL(origin + '/')
  await duplicate.close()
  await b.getByRole('tab', { name: 'Join room' }).click()
  await b.locator('#entry-name').fill('Maya Chen')
  await b.locator('#entry-code').fill(code)
  await b.getByRole('button', { name: 'Join room' }).click()
  await expect(b.locator('[data-card]')).toHaveCount(17)
  await expect(b).toHaveURL(link)
  await guestContext.close()
})
test('split, rejoin, reset and recover draft after a process crash, then play the physical duplicate', async ({
  browser,
}) => {
  const page = await restore(browser, split)
  const other = await restore(browser, split, 1)
  const game = async () => (await saved('SPLIT')).game!
  async function separate() {
    const rect = await board(page).boundingBox()
    await card(page, 2).hover({ position: { x: 30, y: 10 } })
    await page.mouse.down()
    await page.mouse.move(rect!.x + 540, rect!.y + 165, { steps: 12 })
    await page.mouse.up()
    await expect
      .poll(async () => (await game()).board.map((g) => g.cards))
      .toEqual([
        [0, 1],
        [2, 3, 4],
      ])
    await expect(draw(page)).toHaveAccessibleName(/restore the starting board/i)
    await expect(draw(page)).toBeEnabled()
  }
  await separate()
  await card(page, 2).click({ position: { x: 26, y: 9 } })
  await card(page, 1).click({ position: { x: 26, y: 60 } })
  await expect(draw(page)).toHaveAccessibleName(/^Draw 1 \(\d+ left\)$/)
  expect((await game()).board.map((g) => g.cards)).toEqual([[0, 1, 2, 3, 4]])
  await separate()
  await page.getByRole('button', { name: /reset turn/i }).click()
  await expect(draw(page)).toHaveAccessibleName(/^Draw 1 \(\d+ left\)$/)
  expect((await game()).board).toEqual(split.r.game!.board)
  await separate()
  const draft = await game()
  await stop()
  await launch()
  await page.reload()
  await other.reload()
  await expect(card(page, 54)).toBeVisible()
  await expect(board(other)).toBeVisible()
  expect(await game()).toEqual(draft)
  expect((await saved('SPLIT')).gameStartedAt).toBe(split.r.gameStartedAt)
  await card(page, 54).click()
  await card(page, 1).click({ position: { x: 30, y: 60 } })
  await expect(draw(other)).toBeEnabled()
  const result = await game()
  expect(result.board.map((g) => g.cards)).toEqual([
    [0, 1, 54],
    [2, 3, 4],
  ])
  expect(result.turn).toBe(draft.turn + 1)
  await draw(other).click()
  await expect(draw(page)).toBeEnabled()
  for (const id of [15, 13, 14]) await card(page, id).click()
  await page.getByRole('button', { name: /^play/i }).click()
  await expect(draw(other)).toBeEnabled()
  const after = await game()
  expect(after.board.slice(0, 2)).toEqual(result.board)
  expect(after.board[2].cards).toEqual([13, 14, 15])
  // Follow the public play through a split, even with another 3♠ still on the board.
  await card(other, 54).click({ position: { x: 26, y: 55 } })
  await board(other).click({ position: { x: 890, y: 290 } })
  await expect.poll(async () => (await game()).board.length).toBe(4)
  await page.getByRole('button', { name: 'History' }).click()
  const history = page.getByRole('dialog')
  await expect(history).toContainText('Alex Morgan')
  await history.getByRole('tab', { name: /^Draws/ }).click()
  const privateDraw = history.getByRole('listitem').filter({ hasText: 'Maya Chen' }).first()
  await expect(privateDraw).toContainText('Private draw')
  await expect(history.getByRole('button', { name: 'Locate' })).toHaveCount(0)
  await history.getByRole('tab', { name: /^Plays/ }).click()
  await expect(history.getByRole('button', { name: 'Locate' }).first()).toBeVisible()
  await history.getByRole('tab', { name: /^All/ }).click()
  await expect(history.getByRole('button', { name: /drew/i })).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('history.png') })
  await history.getByRole('button').filter({ hasText: '3♠' }).click()
  await expect(card(page, 54)).toHaveAttribute('data-located', 'true')
  await expect(card(page, 2)).not.toHaveAttribute('data-located', 'true')
  await expect(page.getByText(/moved|changed|different|another|rearranged/i)).toBeVisible()
  await page.getByRole('button', { name: 'History' }).click()
  await history.getByRole('button').filter({ hasText: 'A♥' }).click()
  await expect(board(page).locator('[data-located]')).toHaveCount(3)
  for (const id of [13, 14, 15])
    await expect(card(page, id)).toHaveAttribute('data-located', 'true')
  await page.screenshot({ path: test.info().outputPath('located.png') })

  // The split is invalid. Drawing must discard it and pass exactly one card to the actor.
  await expect(draw(other)).toHaveAccessibleName(/restore the starting board/i)
  await draw(other).click()
  await expect(draw(page)).toBeEnabled()
  const restored = await game()
  expect(restored.board).toEqual(after.board)
  expect(restored.hands[after.active!]).toEqual([...after.hands[after.active!], after.pile[0]])
  expect(restored.pile).toEqual(after.pile.slice(1))
  await page.close()
  await other.close()
})
test('the first trio flies from hand and opponent avatar, then glows independently of the next play', async ({
  browser,
}) => {
  const local = await restore(browser, opening)
  const other = await restore(browser, opening, 1)
  const flights = (p: Page) => p.locator('[data-flight]')
  const glowing = (p: Page) => board(p).locator('[data-landed]')
  for (const p of [local, other]) {
    await expect(flights(p)).toHaveCount(0)
    await expect(glowing(p)).toHaveCount(0)
  }
  for (const id of [0, 1, 2]) await card(local, id).click()
  await local.getByRole('button', { name: /^play/i }).click()
  await expect(draw(other)).toBeEnabled()
  await expect(flights(local)).toHaveCount(3)
  await expect(flights(other)).toHaveCount(3)
  expect((await flights(local).last().boundingBox())!.y).toBeGreaterThan(450)
  expect((await flights(other).last().boundingBox())!.y).toBeLessThan(150)
  await expect(glowing(local)).toHaveCount(0)
  await local.screenshot({ path: test.info().outputPath('flight.png') })
  await expect(glowing(other)).toHaveCount(3)
  await expect(glowing(local)).toHaveCount(3)
  await expect(glowing(local).first()).toHaveCSS('animation-duration', '5s')
  await local.screenshot({ path: test.info().outputPath('landed.png') })

  await card(other, 3).click()
  await card(other, 2).click({ position: { x: 30, y: 75 } })
  await expect(flights(local)).toHaveAttribute('data-flight', '3')
  await expect(flights(other)).toHaveAttribute('data-flight', '3')
  await expect(glowing(other)).toHaveCount(3)
  await expect(glowing(other)).toHaveCount(4)
  await other.reload()
  await expect(board(other).locator('[data-card]')).toHaveCount(4)
  await expect(flights(other)).toHaveCount(0)
  await expect(glowing(other)).toHaveCount(0)
  await expect(glowing(local)).toHaveCount(0, { timeout: 6500 })
  await other.getByRole('button', { name: 'History' }).click()
  const history = other.getByRole('dialog', { name: 'History' })
  // Both the opening trio and the single card added to it came straight from hand.
  await expect(history.getByRole('button', { name: 'Locate', exact: true })).toHaveCount(2)
  await expect(history.getByRole('button', { name: 'Replay' })).toHaveCount(0)
  await local.close()
  await other.close()
})

test('a distant play reveals only the clipped edge and reduced motion skips the flight', async ({
  browser,
}) => {
  const local = await restore(browser, distant)
  const other = await restore(browser, distant, 1)
  await local.emulateMedia({ reducedMotion: 'reduce' })
  await expect(card(other, 2)).not.toBeInViewport()
  await card(other, 9).hover()
  await other.mouse.down()
  await card(other, 10).hover()
  await card(local, 3).click()
  await card(local, 2).click({ position: { x: 30, y: 75 } })
  await expect(card(local, 3).locator('[data-landed]')).toHaveCSS('animation-name', 'none')
  await expect(local.locator('[data-flight]')).toHaveCount(0)
  await expect(other.locator('[data-flight]')).toHaveAttribute('data-flight', '3')
  await expect(card(other, 3).locator('[data-landed]')).toBeAttached()
  await expect(card(other, 3)).not.toBeInViewport()
  await other.mouse.up()
  await expect(
    other.getByRole('region', { name: 'Your hand' }).locator('[data-card]').first(),
  ).toHaveAttribute('data-card', '10')
  await expect(card(other, 3)).toBeInViewport({ ratio: 0.99 })
  const bottom = (await other.getByRole('region', { name: 'Your hand' }).boundingBox())!.y
  const target = (await card(other, 3).boundingBox())!
  expect(Math.abs(bottom - target.y - target.height)).toBeLessThan(3)
  await local.close()
  await other.close()
})

test('crowded 23-stack table with a full run', async ({ browser }) => {
  const page = await restore(browser, crowd)
  const opponents = await Promise.all([1, 2, 3].map((i) => restore(browser, crowd, i)))
  await expect(board(page).locator('[data-card]')).toHaveCount(79)
  await card(page, 45).click()
  await expect(card(page, 45)).toHaveAttribute('aria-pressed', 'true')
  expect(await card(page, 45).evaluate((el) => getComputedStyle(el).color)).not.toEqual(
    await card(page, 0).evaluate((el) => getComputedStyle(el).color),
  )
  await page.screenshot({ path: test.info().outputPath('table.png'), animations: 'disabled' })
  await card(page, 45).click()
  await card(page, 2 + 52).click({ position: { x: 24, y: 60 } })
  await board(page).click({ position: { x: 477, y: 195 } })
  await expect(draw(page)).toHaveAccessibleName(/restore the starting board/i)
  await expect(draw(page)).toBeEnabled()
  await expect.poll(async () => (await saved('CROWD')).game!.board.length).toBe(24)
  await configureTimer(page, 'auto')
  await expect(opponents[0].getByRole('timer')).toBeVisible()
  await expect.poll(async () => (await saved('CROWD')).game!.turn, { timeout: 9500 }).toBe(2)
  const after = (await saved('CROWD')).game!
  expect(after.board).toEqual(crowd.r.game!.board)
  expect(after.hands[crowd.r.host]).toHaveLength(13)
  await expect(card(page, crowd.r.game!.pile[0])).toHaveAttribute('data-drawn', 'true')
  await Promise.all(opponents.map((p) => p.close()))
  await page.close()
})
test('a finisher stays at the table and the host can end after first place', async ({
  browser,
}) => {
  const page = await restore(browser, finish)
  const other = await restore(browser, finish, 1)
  const menu = page.getByRole('button', { name: 'Host controls' })
  const end = page.getByRole('button', { name: 'End game' })
  await menu.click()
  await expect(end).toBeDisabled()
  await expect(page.getByText(finish.r.code, { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('menu.png'), animations: 'disabled' })
  await page.keyboard.press('Escape')
  for (const id of [43, 44, 45]) await card(page, id).click()
  await page.getByRole('button', { name: /^play/i }).click()
  await expect(page.getByRole('status').getByText('You finished 1st')).toBeVisible()
  const spectator = page.getByRole('region', { name: /Spectating remaining/ })
  await expect(spectator.getByText('You finished 1st')).toBeVisible()
  const firstSeat = page.locator('header li').first()
  await expect(firstSeat).toHaveAttribute('data-player-id', finish.r.host)
  await expect(firstSeat.getByText('1st', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('finish.png'), animations: 'disabled' })
  await expect(draw(other)).toBeEnabled()
  await menu.click()
  await end.click()
  for (const viewer of [page, other])
    await expect(viewer.getByText('Final standings', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('standings.png'), animations: 'disabled' })
  const duration = (viewer: Page) => viewer.locator('header').first().getByLabel('Game duration')
  const frozen = await duration(page).innerText()
  expect(frozen).toMatch(/^\d\d:\d\d$/)
  const finished = await saved('PLAYS')
  expect(finished.gameEndedAt).toBeGreaterThan(finished.gameStartedAt!)
  await page.reload()
  await expect(duration(page)).toHaveText(frozen)
  await expect(duration(other)).toHaveText(frozen)
  await page.close()
  await other.close()
})

async function configureTimer(page: Page, mode: 'auto' | 'grace' | 'off') {
  await page.getByRole('button', { name: 'Host controls' }).click()
  const timer = page.getByRole('switch', { name: /timer/i })
  if ((await timer.isChecked()) !== (mode !== 'off')) await timer.click()
  if (mode !== 'off') {
    await page.getByRole('spinbutton').fill('5')
    const graceSwitch = page.getByRole('switch', { name: /grace/i })
    if ((await graceSwitch.isChecked()) !== (mode === 'grace')) await graceSwitch.click()
  }
  await page.getByRole('button', { name: 'Apply timer' }).click()
  await page.keyboard.press('Escape')
}
test('Grace permits continued editing at zero until the host skips an invalid board', async ({
  browser,
}) => {
  const host = await restore(browser, grace)
  const active = await restore(browser, grace, 1)
  await host.emulateMedia({ reducedMotion: 'reduce' })
  // Pass the turn only once both seats are online. A guest left active in a
  // saved fixture can be auto-skipped when the suite exceeds disconnect grace.
  await draw(host).click()
  await expect(draw(active)).toBeEnabled()
  const before = (await saved('GRACE')).game!
  expect(before.active).toBe(grace.seats[1].seat.id)
  const extend = (page: Page) => page.getByRole('button', { name: /^Reset timer/ })
  await expect(extend(active)).toHaveCount(0)
  await configureTimer(host, 'grace')
  await expect(extend(host)).toHaveCount(0)
  for (const left of [3, 2, 1]) {
    await expect(extend(active)).toContainText(`${left}/3`)
    await extend(active).click()
  }
  await expect(extend(active)).toContainText('0/3')
  await expect(extend(active)).toBeDisabled()
  await expect(active.getByRole('timer')).toBeVisible()
  await expect(host.getByRole('timer')).toHaveCSS('background-color', 'rgb(159, 40, 25)')
  await expect(active.getByRole('timer')).toHaveCSS('animation-duration', '1s')
  await expect(host.getByRole('timer')).toHaveCSS('animation-name', 'none')
  const skip = (p: Page) => p.getByRole('button', { name: /skip turn/i })
  await expect(skip(host)).toHaveCount(0)
  await expect(active.getByRole('heading', { name: 'Your turn' })).toBeVisible()
  await expect(host.getByRole('heading', { name: /Maya Chen/ })).toBeVisible()
  await expect
    .poll(() => draw(active).evaluate((el) => getComputedStyle(el).animationName))
    .not.toBe('none')
  await expect
    .poll(() => active.getByRole('timer').evaluate((el) => getComputedStyle(el).animationName))
    .not.toBe('none')
  await active.screenshot({ path: test.info().outputPath('low-time.png') })
  await expect(skip(host)).toBeEnabled({ timeout: 7500 })
  await expect(host.getByRole('timer')).toHaveCSS('background-color', 'rgb(116, 20, 42)')
  await expect(host.getByRole('timer')).toHaveCSS('animation-name', 'none')
  await expect(active.getByRole('timer')).toHaveCSS('animation-duration', '1s')
  await expect(skip(active)).toHaveCount(0)
  await host.screenshot({ path: test.info().outputPath('grace.png') })
  await card(active, 2).click({ position: { x: 28, y: 10 } })
  await board(active).click({ position: { x: 700, y: 150 } })
  await expect.poll(async () => (await saved('GRACE')).game!.board.length).toBe(2)
  await expect(draw(active)).toHaveAccessibleName(/restore the starting board/i)
  await expect(draw(active)).toBeEnabled()
  await skip(host).click()
  await expect(draw(host)).toBeEnabled()
  await expect(skip(host)).toHaveCount(0)
  const game = (await saved('GRACE')).game!
  expect(game.board).toEqual(grace.r.game!.board)
  expect(game.hands).toEqual({
    ...before.hands,
    [before.active!]: [...before.hands[before.active!], before.pile[0]],
  })
  expect(game.pile).toEqual(before.pile.slice(1))
  await expect(card(active, before.pile[0])).toBeVisible()
  await expect(card(host, before.pile[0])).toHaveCount(0)
  expect(game.turn).toBe(before.turn + 1)
  await configureTimer(host, 'off')
  await expect(active.getByRole('timer')).toHaveCount(0)
  await host.close()
  await active.close()
})

test('rank and suit insert draws, manual order appends, and only the recipient sees the highlight', async ({
  browser,
}) => {
  const page = await restore(browser, sorted)
  const other = await restore(browser, sorted, 1)
  const ids = () =>
    page
      .getByRole('region', { name: 'Your hand' })
      .locator('[data-card]')
      .evaluateAll((nodes) => nodes.map((n) => Number(n.getAttribute('data-card'))))
  const highlight = (p: Page) => p.locator('[data-drawn]')
  await expect(highlight(page)).toHaveCount(0)
  for (const mode of ['Rank', 'Suit', 'Manual']) {
    if (mode === 'Manual') {
      const order = await ids()
      const source = card(page, order[0])
      const dest = card(page, order[3])
      await source.dragTo(dest)
      await expect(page.getByRole('button', { name: 'Suit', exact: true })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
      const reordered = await ids()
      expect(reordered[3]).toBe(order[0])
    } else {
      const button = page.getByRole('button', { name: mode, exact: true })
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
    }
    const before = await ids()
    const drawn = (await saved('SORTS')).game!.pile[0]
    const expected = [...before, drawn]
    const suitOrder = (id: number) => [3, 1, 2, 0].indexOf(suit(id))
    if (mode === 'Rank')
      expected.sort((a, b) => rank(a) - rank(b) || suitOrder(a) - suitOrder(b) || a - b)
    if (mode === 'Suit')
      expected.sort((a, b) => suitOrder(a) - suitOrder(b) || rank(a) - rank(b) || a - b)
    await draw(page).click()
    await expect(highlight(page)).toHaveAttribute('data-card', String(drawn))
    await expect.poll(ids).toEqual(expected)
    await expect(card(other, drawn)).toHaveCount(0)
    if (mode === 'Rank') {
      expect(expected.indexOf(drawn)).toBeLessThan(before.length)
      await expect(highlight(other)).toHaveCount(0)
      await expect(highlight(page)).toHaveCSS('animation-duration', '5s')
      await page.screenshot({ path: test.info().outputPath('drawn.png') })
      await expect(highlight(page)).toHaveCount(0, { timeout: 6000 })
    }
    await draw(other).click()
    await expect(draw(page)).toBeEnabled()
  }
  await page.close()
  await other.close()
})

async function checkReplayFrame(page: Page, x: number, y: number) {
  const surface = page.getByTestId('review-board')
  const card = surface.locator('[data-review-card="0"]')
  await expect(card).toBeVisible()
  await expect
    .poll(async () => {
      const live = (await board(page).boundingBox())!
      const frame = (await surface.boundingBox())!
      const rect = (await card.boundingBox())!
      const scale = live.width / 1360
      return Math.max(
        Math.abs(rect.width - 70 * scale),
        Math.abs(rect.x - live.x - x * scale),
        Math.abs(rect.y - frame.y - 4 - y * scale),
      )
    })
    .toBeLessThan(1)
  for (const region of [surface, page.locator('dialog[open]')]) {
    expect(
      await region.evaluate((el) => [
        el.scrollWidth - el.clientWidth,
        el.scrollHeight - el.clientHeight,
      ]),
    ).toEqual([0, 0])
  }
}

test('History plays only public steps and returns to the live table on your turn', async ({
  browser,
}) => {
  const active = await restore(browser, replay, 1)
  const viewer = await restore(browser, replay)
  await expect(draw(active)).toBeEnabled()
  await configureTimer(active, 'grace')
  await viewer.getByRole('button', { name: 'History' }).click()
  const history = viewer.getByRole('dialog', { name: 'History' })
  const buttons = history.getByRole('button', { name: 'Replay' })
  await expect(buttons).toHaveCount(2)
  const before = await saved('REPLY')
  await buttons.first().click()
  const modal = viewer.getByRole('dialog', { name: 'Turn replay' })
  const control = (name: string) => modal.getByRole('button', { name, exact: true })
  await control('Pause').click()
  const surface = modal.getByTestId('review-board')
  await expect(modal.getByText('Step 0 of 2')).toBeVisible()
  await checkReplayFrame(viewer, 350, 90)
  await viewer.setViewportSize({ width: 1024, height: 700 })
  await checkReplayFrame(viewer, 350, 90)
  await viewer.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() =>
      surface.evaluate((el) => [
        el.scrollWidth - el.clientWidth,
        el.scrollHeight - el.clientHeight,
      ]),
    )
    .toEqual([0, 0])
  await viewer.setViewportSize({ width: 1440, height: 900 })
  await checkReplayFrame(viewer, 350, 90)
  await expect(modal.getByTestId('review-hand')).toHaveCount(0)
  await expect(surface.locator('[data-review-card="54"]')).toHaveCount(0)
  await expect(modal.getByRole('timer')).toBeVisible()
  await control('Play').click()
  await expect(surface.locator('[data-current]')).toHaveCount(3)
  await control('Pause').click()
  const packet = modal.locator('[data-replay-packet]')
  const slider = modal.getByRole('slider', { name: 'Replay timeline' })
  await expect(packet.locator(':scope > div')).toHaveCount(3)
  await expect(surface.locator('[data-current]')).toHaveText(['3', '4', '5'])
  await expect(packet).toBeVisible()
  const paused = await packet.boundingBox()
  await viewer.waitForTimeout(100)
  expect(await packet.boundingBox()).toEqual(paused)
  await modal.getByLabel('Replay speed').selectOption('2')
  await control('Step').click()
  await expect(control('Play')).toBeVisible()
  await expect(surface.locator('[data-current]')).toHaveCount(3)
  await control('Step').click()
  await expect(modal.getByText('Step 2 of 2')).toBeVisible()
  await expect(surface.locator('[data-current]')).toHaveAttribute('data-review-card', '54')
  await expect(surface.locator('[data-played]')).toBeVisible()
  await slider.press('Home')
  await expect(surface.locator('[data-review-card="54"]')).toHaveCount(0)
  await slider.press('End')
  await expect(surface.locator('[data-played]')).toBeVisible()
  await viewer.screenshot({ path: test.info().outputPath('turn-replay.png') })
  await control('Reset').click()
  await expect(surface.locator('[data-review-card="54"]')).toHaveCount(0)
  await control('History').click()
  await viewer.emulateMedia({ reducedMotion: 'reduce' })
  await buttons.last().click()
  await control('Pause').click()
  await expect(modal.getByText('Step 0 of 1')).toBeVisible()
  await control('Step').click()
  await expect(surface.locator('[data-current]')).toHaveCount(5)
  await expect(control('Replay')).toBeVisible()
  expect(await modal.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  await expect(modal.locator('[data-review-card="20"]')).toHaveCount(0)
  await expect(modal.getByTestId('review-hand')).toHaveCount(0)
  expect((await saved('REPLY')).game).toEqual(before.game)
  expect((await saved('REPLY')).deadline).toBe(before.deadline)
  await control('Replay').click()
  await draw(active).click()
  await expect(modal).toHaveCount(0)
  await expect(history).toHaveCount(0)
  await expect(draw(viewer)).toBeEnabled()
  await viewer.close()
  await active.close()
})

test('Miss Review unlocks per finisher and replays private manual and timer misses', async ({
  browser,
}) => {
  test.setTimeout(90000)
  const pages = []
  for (let i = 0; i < 4; i++) pages.push(await restore(browser, review, i))
  const [host, second, third, fourth] = pages
  const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
  const open = (p: Page) => button(p, 'Miss Review')
  const meld = async (p: Page, ids: number[]) => {
    await expect(draw(p)).toBeEnabled()
    for (const id of ids) await card(p, id).click()
    await p.getByRole('button', { name: /^play/i }).click()
  }
  for (const p of pages) {
    await expect(open(p)).toHaveCount(0)
    await draw(p).click()
  }
  await expect(draw(host)).toBeEnabled()
  await configureTimer(host, 'auto')
  await expect(draw(second)).toBeEnabled({ timeout: 10000 })
  await configureTimer(host, 'off')
  await meld(second, [16, 17, 18])
  const tabs = second.getByRole('tablist', { name: 'Remaining players' })
  await expect(tabs.getByRole('tab')).toHaveCount(3)
  await expect(host.getByRole('tablist', { name: 'Remaining players' })).toHaveCount(0)
  await expect(tabs.getByRole('tab', { selected: true })).toHaveAccessibleName(/active turn/)
  await tabs.getByRole('tab', { name: /Alex Morgan/ }).click()
  await expect(second.getByRole('tabpanel')).toHaveAccessibleName(/Alex Morgan/)
  await expect(second.getByRole('tabpanel').getByRole('listitem')).toHaveCount(6)
  await second.screenshot({ path: test.info().outputPath('spectator-tabs.png') })
  await open(second).click()
  await expect(second.getByText('1 missed turn · 1 playable option')).toBeVisible()
  await expect(second.locator('select[aria-label="Review player"] option')).toHaveCount(1)
  await expect(open(host)).toHaveCount(0)
  await draw(third).click()
  await draw(fourth).click()
  await meld(host, [3, 4, 5])
  await draw(third).click()
  await draw(fourth).click()
  await meld(host, [55, 56, 57])
  await expect(second.locator('select[aria-label="Review player"] option')).toHaveCount(2)
  await expect(open(third)).toHaveCount(0)
  await open(host).click()
  const dialog = host.getByRole('dialog', { name: 'Miss Review' })
  const hand = host.getByTestId('review-hand')
  const surface = host.getByTestId('review-board')
  const highlights = hand.locator('[data-highlight]')
  const played = surface.locator('[data-played]')
  await expect(dialog.getByText('2 missed turns · 4 playable options')).toBeVisible()
  await expect(highlights).toHaveCount(4)
  await expect(dialog.getByText('New trio')).toBeVisible()
  await checkReplayFrame(host, 476, 120)
  await button(host, 'Play').click()
  await expect(played).toHaveCount(3)
  await expect(dialog.getByText('Step 1 of 1')).toBeVisible()
  await expect(dialog.locator('[data-replay-packet] > div')).toHaveCount(3)
  await expect(hand.locator('[data-review-card="55"]')).toBeVisible()
  await button(host, 'Next option').click()
  await expect(highlights).toHaveCount(2)
  await expect(surface.locator('[data-involved]')).toHaveCount(1)
  await host.screenshot({ path: test.info().outputPath('miss-review.png') })
  const before = await saved('MISSD')
  await button(host, 'Step').click()
  await expect(dialog.getByText('Step 1 of 1')).toBeVisible()
  await expect(played).toHaveAttribute('data-review-card', '3')
  await expect(hand.locator('[data-review-card="55"]')).toBeVisible()
  await button(host, 'Replay').click()
  await expect(played).toHaveCount(0)
  await host.waitForFunction(
    () => {
      const review = document.querySelector('dialog[open]')
      return (
        review?.querySelector('[data-played]') && review.getAnimations({ subtree: true }).length > 0
      )
    },
    undefined,
    { timeout: 5000 },
  )
  await expect(played).toHaveCount(1)
  await button(host, 'Reset').click()
  await expect(highlights).toHaveCount(2)
  await button(host, 'Next missed turn').click()
  await expect(dialog.getByText('Auto-draw')).toBeVisible()
  await expect(hand.locator('[data-review-card]')).toHaveCount(5)
  await dialog.getByLabel('Review player').selectOption(review.seats[1].seat.id)
  await expect(dialog.getByText('1 missed turn · 1 playable option')).toBeVisible()
  expect((await saved('MISSD')).game).toEqual(before.game)
  await button(host, 'Spectate live').click()
  await expect(dialog).toHaveCount(0)
  await expect(draw(third)).toBeEnabled()
  await button(host, 'Host controls').click()
  await button(host, 'End game').click()
  await expect(second.locator('select[aria-label="Review player"] option')).toHaveCount(4)
  await open(third).click()
  await expect(third.getByLabel('Review player').locator('option')).toHaveCount(4)
  await expect(third.getByText(/missed turns? ·/)).toBeVisible()
  await button(third, 'Standings').click()
  await expect(third.getByText('Final standings', { exact: true })).toBeVisible()
  for (const p of pages) await p.close()
})

test('Miss Review splits the board before dropping a card and shows a clean game for a forced draw', async ({
  browser,
}) => {
  const host = await restore(browser, shuffle)
  const other = await restore(browser, shuffle, 1)
  await draw(host).click()
  await draw(other).click()
  await expect(draw(host)).toBeEnabled()
  for (const id of [16, 17, 18]) await card(host, id).click()
  await host.getByRole('button', { name: /^play/i }).click()
  await other.getByRole('button', { name: 'Miss Review' }).click()
  await expect(other.getByText('No misses — clean game!')).toBeVisible()
  await other.getByLabel('Review player').selectOption(shuffle.seats[0].seat.id)
  const surface = other.getByTestId('review-board')
  const hand = other.getByTestId('review-hand')
  const groups = surface.locator('[data-involved]')
  await expect(groups).toHaveCount(2)
  await expect(groups.first().locator('[data-review-card]')).toHaveCount(7)
  for (const ids of [[4, 5, 6], [30, 31, 32], [3]]) {
    await other.getByRole('button', { name: 'Step', exact: true }).click()
    await expect(other.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    expect(
      await surface
        .locator('[data-current]')
        .evaluateAll((cards) => cards.map((c) => Number(c.getAttribute('data-review-card')))),
    ).toEqual(ids)
    await expect(surface.locator('[data-review-card]')).toHaveCount(11)
    await expect(surface.locator('[data-played]')).toHaveCount(0)
  }
  await expect(groups).toHaveCount(4)
  await expect(surface.locator('[data-destination] [data-review-card]')).toHaveCount(2)
  await expect(hand.locator('[data-highlight]')).toHaveAttribute('data-review-card', '16')
  await other.getByRole('button', { name: 'Step', exact: true }).click()
  await expect(surface.locator('[data-destination] [data-review-card]')).toHaveCount(3)
  await expect(surface.locator('[data-played]')).toBeVisible()
  await expect(hand.locator('[data-review-card]')).toHaveCount(1)
  await other.screenshot({ path: test.info().outputPath('split-solution.png') })
  await other.setViewportSize({ width: 390, height: 844 })
  await other.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect(hand.locator('[data-highlight]')).toBeInViewport()
  // Check the outer highlight too. IntersectionObserver rounds scaled cards.
  await expect
    .poll(() =>
      surface.evaluate((board) => {
        const viewport = board.getBoundingClientRect()
        const stacks = Array.from(board.querySelectorAll('[data-involved]'))
        return (
          stacks.length === 2 &&
          stacks.every((stack) => {
            const rect = stack.getBoundingClientRect()
            return (
              rect.left >= viewport.left + 6 &&
              rect.right <= viewport.right - 6 &&
              rect.top >= viewport.top + 6 &&
              rect.bottom <= viewport.bottom - 6
            )
          })
        )
      }),
    )
    .toBe(true)
  await expect(other.getByRole('button', { name: 'Play', exact: true })).toBeInViewport()
  await other.screenshot({ path: test.info().outputPath('mobile-review.png') })
  await other.close()
  await host.close()
})

test('shift-drag selects touched stacks and moves them as a single draft edit', async ({
  browser,
}) => {
  const page = await restore(browser, boxes)
  const other = await restore(browser, boxes, 1)
  const selected = (p: Page) => board(p).locator('[data-stack-selected]')
  for (const p of [page, other]) {
    await p.setViewportSize({ width: 1024, height: 760 })
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await card(p, 4).scrollIntoViewIfNeeded()
  }
  await card(page, 4).click()
  await page.getByRole('button', { name: 'Split off' }).click()
  await expect(board(other).locator('[data-group]')).toHaveCount(2)
  const before = await saved('BOXES')
  const original = before.game!.board
  expect(original.map((g) => g.cards)).toEqual([[0, 1, 2, 3], [4]])
  async function point(p: Page, x: number, y: number) {
    const rect = (await board(p).boundingBox())!
    const scale = rect.width / 1360
    expect(scale).toBeLessThan(1)
    expect(rect.y).toBeLessThan(0)
    await p.mouse.move(rect.x + x * scale, rect.y + y * scale, { steps: 4 })
  }
  async function select(p: Page) {
    // Start inside the singleton and catch just the bottom card of the adjacent stack.
    await point(p, 280, 944)
    await p.keyboard.down('Shift')
    await p.mouse.down()
    await point(p, 230, 921)
    await p.mouse.up()
    await p.keyboard.up('Shift')
  }
  // Right-click drag no longer selects stacks and normal contextmenu is not suppressed.
  await point(page, 280, 944)
  await page.mouse.down({ button: 'right' })
  await point(page, 230, 921)
  await page.mouse.up({ button: 'right' })
  await expect(selected(page)).toHaveCount(0)
  const contextMenuPrevented = await board(page).evaluate((el) => {
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })
    el.dispatchEvent(ev)
    return ev.defaultPrevented
  })
  expect(contextMenuPrevented).toBe(false)

  await select(other)
  await expect(selected(other)).toHaveCount(0)
  await select(page)
  await expect(selected(page)).toHaveCount(2)
  await expect(board(page).locator('[aria-pressed=true]')).toHaveCount(5)
  await expect(selected(other)).toHaveCount(0)
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('')
  await point(page, 380, 910)
  await page.mouse.down()
  await page.mouse.up()
  await expect(selected(page)).toHaveCount(0)
  // Pressing Escape clears an idle stack selection.
  await select(page)
  await expect(selected(page)).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(selected(page)).toHaveCount(0)
  // Pressing Escape mid-drag cancels the group move without mutating the board.
  await select(page)
  await point(page, 198, 916)
  await page.mouse.down()
  await point(page, 358, 836)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(selected(page)).toHaveCount(0)
  expect((await saved('BOXES')).version).toBe(before.version)
  await select(page)
  await point(page, 198, 916)
  await page.mouse.down()
  await point(page, 358, 836)
  await expect(page.locator('[data-moving] [data-stack-selected]')).toHaveCount(2)
  await page.screenshot({ path: test.info().outputPath('moving-stacks.png') })
  await page.mouse.up()
  await expect.poll(async () => (await saved('BOXES')).version).toBe(before.version + 1)
  const after = (await saved('BOXES')).game!
  const dx = after.board[0].x - original[0].x
  const dy = after.board[0].y - original[0].y
  expect(Math.abs(dx - 160)).toBeLessThan(2)
  expect(Math.abs(dy + 80)).toBeLessThan(2)
  expect(after.board).toEqual(original.map((g) => ({ ...g, x: g.x + dx, y: g.y + dy })))
  expect(after.undo).toEqual([...before.game!.undo, original])
  await expect(board(other).locator('[data-group="4"]')).toHaveCSS('left', after.board[1].x + 'px')
  await expect(selected(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await saved('BOXES')).game!.board).toEqual(original)
  await page.getByRole('button', { name: /reset turn/i }).click()
  await expect(draw(page)).toBeEnabled()
  // A room version change while dragging must cancel the gesture, even on the same turn.
  await select(page)
  await expect(selected(page)).toHaveCount(1)
  await point(page, 198, 916)
  await page.mouse.down()
  await point(page, 358, 836)
  await expect(page.locator('[data-moving]')).toHaveCount(1)
  await other.close()
  await expect(selected(page)).toHaveCount(0)
  await page.mouse.up()
  await expect(draw(page)).toBeEnabled()
  expect((await saved('BOXES')).game!.board).toEqual(boxes.r.game!.turnStart)
  await page.close()
})
