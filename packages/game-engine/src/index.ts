import type { GameAction, Group } from '@thodjod/shared'
import { isMeld, sortMeld, validBoard } from './meld.js'
import { findOpenSpace } from './placement.js'
import { createRng, shuffle, type Entropy } from './rng.js'
import {
  HAND_SIZE,
  MAX_PLAYERS,
  MAX_X,
  MAX_Y,
  MIN_PLAYERS,
  TOTAL_CARDS,
  UNDO_LIMIT,
  cloneBoard,
  cloneHands,
  clonePlacements,
  cloneUndo,
  isValidCardId,
  type Game,
  type Placement,
} from './types.js'

export type { Game, Placement }
export { isMeld, validBoard, sortMeld }

function assertFiniteNumber(value: number, message: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(message)
  }
}

function assertActiveGame(game: Game): string {
  if (game.active === null) {
    throw new Error('Game has already ended')
  }
  return game.active
}

function pushUndo(undo: readonly (readonly Group[])[], snapshot: readonly Group[]): Group[][] {
  const next = cloneUndo(undo)
  next.push(cloneBoard(snapshot))
  if (next.length > UNDO_LIMIT) {
    return next.slice(next.length - UNDO_LIMIT)
  }
  return next
}

function rankRemaining(
  existingPlacements: readonly Placement[],
  order: readonly string[],
  hands: Readonly<Record<string, readonly number[]>>,
): Placement[] {
  const result = clonePlacements(existingPlacements)
  if (order.length === 0) return result

  const orderIndex = new Map<string, number>()
  for (let i = 0; i < order.length; i++) {
    orderIndex.set(order[i]!, i)
  }

  const sorted = order.slice().sort((a, b) => {
    const diff = (hands[a]?.length ?? 0) - (hands[b]?.length ?? 0)
    if (diff !== 0) return diff
    return (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0)
  })

  const baseRank = result.length + 1
  let currentRank = baseRank
  for (let i = 0; i < sorted.length; i++) {
    const id = sorted[i]!
    if (i > 0) {
      const prevCount = hands[sorted[i - 1]!]?.length ?? 0
      const currCount = hands[id]?.length ?? 0
      if (currCount > prevCount) {
        currentRank = baseRank + i
      }
    }
    result.push({ id, rank: currentRank })
  }

  return result
}

function commitAndAdvance(
  game: Game,
  actor: string,
  committedBoard: Group[],
  nextHands: Record<string, number[]>,
  now: number,
): Game {
  const actorIdx = game.order.indexOf(actor)
  if (actorIdx === -1) {
    throw new Error('Active player is not in rotation')
  }

  const nextPlacements = clonePlacements(game.placements)
  let nextOrder = game.order.slice()
  let nextActive: string | null

  if ((nextHands[actor]?.length ?? 0) === 0) {
    nextPlacements.push({ id: actor, rank: nextPlacements.length + 1 })
    nextOrder = nextOrder.filter((id) => id !== actor)

    if (nextOrder.length === 1) {
      nextPlacements.push({ id: nextOrder[0]!, rank: nextPlacements.length + 1 })
      nextOrder = []
      nextActive = null
    } else if (nextOrder.length === 0) {
      nextActive = null
    } else {
      nextActive = nextOrder[actorIdx % nextOrder.length]!
    }
  } else {
    nextActive = nextOrder[(actorIdx + 1) % nextOrder.length]!
  }

  return {
    board: committedBoard,
    hands: nextHands,
    pile: game.pile.slice(),
    active: nextActive,
    turn: game.turn + 1,
    startedAt: now,
    placements: nextPlacements,
    undo: [],
    order: nextOrder,
    turnStart: cloneBoard(committedBoard),
  }
}

function finishDraw(game: Game, actor: string, committedBoard: Group[], now: number): Game {
  const actorIdx = game.order.indexOf(actor)
  if (actorIdx === -1) {
    throw new Error('Active player is not in rotation')
  }

  const nextHands = cloneHands(game.hands)

  if (game.pile.length === 0) {
    return {
      board: committedBoard,
      hands: nextHands,
      pile: [],
      active: null,
      turn: game.turn + 1,
      startedAt: now,
      placements: rankRemaining(game.placements, game.order, nextHands),
      undo: [],
      order: [],
      turnStart: cloneBoard(committedBoard),
    }
  }

  const drawn = game.pile[0]!
  const nextPile = game.pile.slice(1)
  const actorHand = nextHands[actor]
  if (!actorHand) {
    throw new Error('Active player hand not found')
  }
  actorHand.push(drawn)

  if (nextPile.length === 0) {
    return {
      board: committedBoard,
      hands: nextHands,
      pile: [],
      active: null,
      turn: game.turn + 1,
      startedAt: now,
      placements: rankRemaining(game.placements, game.order, nextHands),
      undo: [],
      order: [],
      turnStart: cloneBoard(committedBoard),
    }
  }

  const nextActive = game.order[(actorIdx + 1) % game.order.length]!
  return {
    board: committedBoard,
    hands: nextHands,
    pile: nextPile,
    active: nextActive,
    turn: game.turn + 1,
    startedAt: now,
    placements: clonePlacements(game.placements),
    undo: [],
    order: game.order.slice(),
    turnStart: cloneBoard(committedBoard),
  }
}

export function startGame(ids: string[], seed: Entropy, now: number): Game {
  if (ids.length < MIN_PLAYERS || ids.length > MAX_PLAYERS) {
    throw new Error('Game requires between 2 and 8 players')
  }
  assertFiniteNumber(now, 'Invalid timestamp')

  const seenIds = new Set<string>()
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!
    if (typeof id !== 'string' || id.length === 0 || seenIds.has(id)) {
      throw new Error('Player IDs must be unique non-empty strings')
    }
    seenIds.add(id)
  }

  const rng = createRng(seed)
  const allCards = Array.from({ length: TOTAL_CARDS }, (_, i) => i)
  const deck = shuffle(allCards, rng)
  const firstIndex = Math.floor(rng() * ids.length)

  const hands: Record<string, number[]> = {}
  let cursor = 0
  for (let i = 0; i < ids.length; i++) {
    hands[ids[i]!] = deck.slice(cursor, cursor + HAND_SIZE)
    cursor += HAND_SIZE
  }

  return {
    board: [],
    hands,
    pile: deck.slice(cursor),
    active: ids[firstIndex]!,
    turn: 1,
    startedAt: now,
    placements: [],
    undo: [],
    order: ids.slice(),
    turnStart: [],
  }
}

function applyMove(game: Game, action: Extract<GameAction, { type: 'move' }>): Game {
  if (!isValidCardId(action.card)) {
    throw new Error('Invalid card ID')
  }

  let srcIdx = -1
  let pos = -1
  for (let i = 0; i < game.board.length; i++) {
    const idx = game.board[i]!.cards.indexOf(action.card)
    if (idx !== -1) {
      srcIdx = i
      pos = idx
      break
    }
  }
  if (srcIdx === -1) {
    throw new Error('Card not found on board')
  }

  const srcGroup = game.board[srcIdx]!
  const prefix = srcGroup.cards.slice(0, pos)
  const suffix = srcGroup.cards.slice(pos)

  if (action.to === null) {
    if (
      !Number.isFinite(action.x) ||
      !Number.isFinite(action.y) ||
      action.x < 0 ||
      action.x > MAX_X ||
      action.y < 0 ||
      action.y > MAX_Y
    ) {
      throw new Error('Invalid board coordinates')
    }

    if (pos === 0 && srcGroup.x === action.x && srcGroup.y === action.y) {
      return {
        board: cloneBoard(game.board),
        hands: cloneHands(game.hands),
        pile: game.pile.slice(),
        active: game.active,
        turn: game.turn,
        startedAt: game.startedAt,
        placements: clonePlacements(game.placements),
        undo: cloneUndo(game.undo),
        order: game.order.slice(),
        turnStart: cloneBoard(game.turnStart),
      }
    }

    const nextBoard = cloneBoard(game.board)
    if (pos === 0) {
      nextBoard[srcIdx] = { x: action.x, y: action.y, cards: suffix }
    } else {
      nextBoard[srcIdx] = { x: srcGroup.x, y: srcGroup.y, cards: prefix }
      nextBoard.push({ x: action.x, y: action.y, cards: suffix })
    }

    return {
      board: nextBoard,
      hands: cloneHands(game.hands),
      pile: game.pile.slice(),
      active: game.active,
      turn: game.turn,
      startedAt: game.startedAt,
      placements: clonePlacements(game.placements),
      undo: pushUndo(game.undo, game.board),
      order: game.order.slice(),
      turnStart: cloneBoard(game.turnStart),
    }
  }

  if (!isValidCardId(action.to)) {
    throw new Error('Invalid target group ID')
  }

  const dstIdx = game.board.findIndex((group) => group.cards[0] === action.to)
  if (dstIdx === -1) {
    throw new Error('Target group not found')
  }

  if (dstIdx === srcIdx) {
    if (pos === 0) {
      throw new Error('Cannot move a group into itself')
    }
    if (!Number.isInteger(action.index) || action.index < 0 || action.index > prefix.length) {
      throw new Error('Invalid insertion index')
    }
    if (action.index === pos) {
      return {
        board: cloneBoard(game.board),
        hands: cloneHands(game.hands),
        pile: game.pile.slice(),
        active: game.active,
        turn: game.turn,
        startedAt: game.startedAt,
        placements: clonePlacements(game.placements),
        undo: cloneUndo(game.undo),
        order: game.order.slice(),
        turnStart: cloneBoard(game.turnStart),
      }
    }

    const reordered = [...prefix.slice(0, action.index), ...suffix, ...prefix.slice(action.index)]
    const nextBoard = cloneBoard(game.board)
    nextBoard[srcIdx] = { x: srcGroup.x, y: srcGroup.y, cards: reordered }

    return {
      board: nextBoard,
      hands: cloneHands(game.hands),
      pile: game.pile.slice(),
      active: game.active,
      turn: game.turn,
      startedAt: game.startedAt,
      placements: clonePlacements(game.placements),
      undo: pushUndo(game.undo, game.board),
      order: game.order.slice(),
      turnStart: cloneBoard(game.turnStart),
    }
  }

  const dstGroup = game.board[dstIdx]!
  if (!Number.isInteger(action.index) || action.index < 0 || action.index > dstGroup.cards.length) {
    throw new Error('Invalid insertion index')
  }

  const mergedCards = [
    ...dstGroup.cards.slice(0, action.index),
    ...suffix,
    ...dstGroup.cards.slice(action.index),
  ]

  const nextBoard: Group[] = []
  for (let i = 0; i < game.board.length; i++) {
    if (i === srcIdx) {
      if (prefix.length > 0) {
        nextBoard.push({ x: srcGroup.x, y: srcGroup.y, cards: prefix })
      }
    } else if (i === dstIdx) {
      nextBoard.push({ x: dstGroup.x, y: dstGroup.y, cards: mergedCards })
    } else {
      nextBoard.push({
        x: game.board[i]!.x,
        y: game.board[i]!.y,
        cards: game.board[i]!.cards.slice(),
      })
    }
  }

  return {
    board: nextBoard,
    hands: cloneHands(game.hands),
    pile: game.pile.slice(),
    active: game.active,
    turn: game.turn,
    startedAt: game.startedAt,
    placements: clonePlacements(game.placements),
    undo: pushUndo(game.undo, game.board),
    order: game.order.slice(),
    turnStart: cloneBoard(game.turnStart),
  }
}

function applyPlay(
  game: Game,
  actor: string,
  action: Extract<GameAction, { type: 'play' }>,
  now: number,
): Game {
  if (!isValidCardId(action.card)) {
    throw new Error('Invalid card ID')
  }
  if (!isValidCardId(action.to)) {
    throw new Error('Invalid target group ID')
  }

  const hand = game.hands[actor]
  if (!hand || !hand.includes(action.card)) {
    throw new Error('Card is not in your hand')
  }

  const dstIdx = game.board.findIndex((group) => group.cards[0] === action.to)
  if (dstIdx === -1) {
    throw new Error('Target group not found')
  }

  const dstGroup = game.board[dstIdx]!
  if (!Number.isInteger(action.index) || action.index < 0 || action.index > dstGroup.cards.length) {
    throw new Error('Invalid insertion index')
  }

  const nextBoard = cloneBoard(game.board)
  nextBoard[dstIdx] = {
    x: dstGroup.x,
    y: dstGroup.y,
    cards: [
      ...dstGroup.cards.slice(0, action.index),
      action.card,
      ...dstGroup.cards.slice(action.index),
    ],
  }

  if (!validBoard(nextBoard)) {
    throw new Error('Board must contain only valid melds')
  }

  const nextHands = cloneHands(game.hands)
  nextHands[actor] = hand.filter((card) => card !== action.card)

  return commitAndAdvance(game, actor, nextBoard, nextHands, now)
}

function applyMeld(
  game: Game,
  actor: string,
  action: Extract<GameAction, { type: 'meld' }>,
  now: number,
): Game {
  if (action.cards.length !== 3) {
    throw new Error('A new meld must contain exactly 3 cards')
  }

  const hand = game.hands[actor]
  if (!hand) {
    throw new Error('Active player hand not found')
  }

  const seen = new Set<number>()
  for (let i = 0; i < action.cards.length; i++) {
    const card = action.cards[i]!
    if (!isValidCardId(card) || seen.has(card)) {
      throw new Error('Invalid cards for meld')
    }
    if (!hand.includes(card)) {
      throw new Error('Selected cards must be in your hand')
    }
    seen.add(card)
  }

  const sorted = sortMeld(action.cards)
  if (!isMeld(sorted)) {
    throw new Error('Selected cards do not form a valid meld')
  }

  if (!validBoard(game.board)) {
    throw new Error('Board must contain only valid melds')
  }

  const pos = findOpenSpace(game.board, sorted.length)
  const nextBoard = cloneBoard(game.board)
  nextBoard.push({ x: pos.x, y: pos.y, cards: sorted })

  if (!validBoard(nextBoard)) {
    throw new Error('Board must contain only valid melds')
  }

  const nextHands = cloneHands(game.hands)
  nextHands[actor] = hand.filter((card) => !seen.has(card))

  return commitAndAdvance(game, actor, nextBoard, nextHands, now)
}

export function apply(game: Game, actor: string, action: GameAction, now: number): Game {
  const active = assertActiveGame(game)
  if (actor !== active) {
    throw new Error('Not your turn')
  }
  assertFiniteNumber(now, 'Invalid timestamp')

  switch (action.type) {
    case 'move':
      return applyMove(game, action)
    case 'play':
      return applyPlay(game, actor, action, now)
    case 'meld':
      return applyMeld(game, actor, action, now)
    case 'draw': {
      if (!validBoard(game.board)) {
        throw new Error('Board must contain only valid melds')
      }
      return finishDraw(game, actor, cloneBoard(game.board), now)
    }
    case 'undo': {
      if (game.undo.length === 0) {
        throw new Error('Nothing to undo')
      }
      const previousBoard = game.undo[game.undo.length - 1]!
      return {
        board: cloneBoard(previousBoard),
        hands: cloneHands(game.hands),
        pile: game.pile.slice(),
        active: game.active,
        turn: game.turn,
        startedAt: game.startedAt,
        placements: clonePlacements(game.placements),
        undo: cloneUndo(game.undo.slice(0, -1)),
        order: game.order.slice(),
        turnStart: cloneBoard(game.turnStart),
      }
    }
    case 'reset':
      return {
        board: cloneBoard(game.turnStart),
        hands: cloneHands(game.hands),
        pile: game.pile.slice(),
        active: game.active,
        turn: game.turn,
        startedAt: game.startedAt,
        placements: clonePlacements(game.placements),
        undo: [],
        order: game.order.slice(),
        turnStart: cloneBoard(game.turnStart),
      }
    default: {
      const exhaustive: never = action
      void exhaustive
      throw new Error('Invalid action')
    }
  }
}

export function skip(game: Game, now: number): Game {
  const active = assertActiveGame(game)
  assertFiniteNumber(now, 'Invalid timestamp')

  const idx = game.order.indexOf(active)
  if (idx === -1) {
    throw new Error('Active player is not in rotation')
  }

  const rolledBack = cloneBoard(game.turnStart)
  const nextActive = game.order[(idx + 1) % game.order.length]!

  return {
    board: rolledBack,
    hands: cloneHands(game.hands),
    pile: game.pile.slice(),
    active: nextActive,
    turn: game.turn + 1,
    startedAt: now,
    placements: clonePlacements(game.placements),
    undo: [],
    order: game.order.slice(),
    turnStart: cloneBoard(rolledBack),
  }
}

export function autoDraw(game: Game, now: number): Game {
  const active = assertActiveGame(game)
  assertFiniteNumber(now, 'Invalid timestamp')
  return finishDraw(game, active, cloneBoard(game.turnStart), now)
}

export function removePlayer(game: Game, id: string, seed: Entropy, now: number): Game {
  assertActiveGame(game)
  assertFiniteNumber(now, 'Invalid timestamp')
  const rng = createRng(seed)

  if (!Object.prototype.hasOwnProperty.call(game.hands, id)) {
    throw new Error('Player not found')
  }
  const orderIdx = game.order.indexOf(id)
  if (orderIdx === -1) {
    throw new Error('Player has already finished')
  }

  const removedHand = game.hands[id]!
  const nextHands = cloneHands(game.hands)
  delete nextHands[id]

  const nextPile = shuffle([...game.pile, ...removedHand], rng)
  const nextOrder = game.order.filter((playerId) => playerId !== id)
  const wasActive = game.active === id

  if (nextOrder.length <= 1) {
    const rolledBack = cloneBoard(game.turnStart)
    const nextPlacements = clonePlacements(game.placements)
    if (nextOrder.length === 1) {
      nextPlacements.push({ id: nextOrder[0]!, rank: nextPlacements.length + 1 })
    }
    return {
      board: rolledBack,
      hands: nextHands,
      pile: nextPile,
      active: null,
      turn: wasActive ? game.turn + 1 : game.turn,
      startedAt: now,
      placements: nextPlacements,
      undo: [],
      order: [],
      turnStart: cloneBoard(rolledBack),
    }
  }

  if (wasActive) {
    const rolledBack = cloneBoard(game.turnStart)
    const nextActive = nextOrder[orderIdx % nextOrder.length]!
    return {
      board: rolledBack,
      hands: nextHands,
      pile: nextPile,
      active: nextActive,
      turn: game.turn + 1,
      startedAt: now,
      placements: clonePlacements(game.placements),
      undo: [],
      order: nextOrder,
      turnStart: cloneBoard(rolledBack),
    }
  }

  return {
    board: cloneBoard(game.board),
    hands: nextHands,
    pile: nextPile,
    active: game.active,
    turn: game.turn,
    startedAt: game.startedAt,
    placements: clonePlacements(game.placements),
    undo: cloneUndo(game.undo),
    order: nextOrder,
    turnStart: cloneBoard(game.turnStart),
  }
}

export function endGame(game: Game): Game {
  assertActiveGame(game)
  if (game.placements.length === 0) {
    throw new Error('At least one player must finish before ending the game')
  }

  const rolledBack = cloneBoard(game.turnStart)
  const nextHands = cloneHands(game.hands)
  const nextPlacements = rankRemaining(game.placements, game.order, nextHands)

  return {
    board: rolledBack,
    hands: nextHands,
    pile: game.pile.slice(),
    active: null,
    turn: game.turn,
    startedAt: game.startedAt,
    placements: nextPlacements,
    undo: [],
    order: [],
    turnStart: cloneBoard(rolledBack),
  }
}

export function assertConservation(game: Game): void {
  const seen = new Set<number>()

  const visit = (card: number): void => {
    if (!isValidCardId(card)) {
      throw new Error('Invalid card ID in game state')
    }
    if (seen.has(card)) {
      throw new Error('Duplicate card ID in game state')
    }
    seen.add(card)
  }

  for (let i = 0; i < game.board.length; i++) {
    const cards = game.board[i]!.cards
    for (let j = 0; j < cards.length; j++) {
      visit(cards[j]!)
    }
  }

  for (const cards of Object.values(game.hands)) {
    for (let i = 0; i < cards.length; i++) {
      visit(cards[i]!)
    }
  }

  for (let i = 0; i < game.pile.length; i++) {
    visit(game.pile[i]!)
  }

  if (seen.size !== TOTAL_CARDS) {
    throw new Error('Card conservation violated')
  }
}
