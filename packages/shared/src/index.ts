import { z } from 'zod'

export const TIME_EXTENSIONS = 3
export const TOTAL_CARDS = 156
export const DEFAULT_HAND_SIZE = 16
export const MIN_HAND_SIZE = 3
const MAX_HAND_SIZE = 30
export const maxHandSize = (players: number) =>
  Math.min(MAX_HAND_SIZE, Math.floor((TOTAL_CARDS - 1) / Math.max(1, players)))
export const validHandSize = (size: number, players: number) =>
  Number.isInteger(size) && size >= MIN_HAND_SIZE && size <= maxHandSize(players)

export const rank = (id: number) => (id % 13) + 1
export const suit = (id: number) => Math.floor(id / 13) % 4
export type Group = { x: number; y: number; cards: number[] }

export const avatars = [
  'fox',
  'bear',
  'owl',
  'frog',
  'cat',
  'bunny',
  'duck',
  'penguin',
  'dog',
  'otter',
  'hedgehog',
  'koala',
] as const
export type Avatar = (typeof avatars)[number]
export const playerColors = {
  Honey: '#efc68e',
  Blush: '#eab2a2',
  Sky: '#acc9e5',
  Sage: '#a9d3bf',
  Lavender: '#d4bde5',
  Ochre: '#dfcd87',
  Rose: '#e8b6cf',
  Teal: '#a2d3d6',
} as const
export type PlayerColor = (typeof playerColors)[keyof typeof playerColors]

const card = z.int().min(0).max(155)
const index = z.int().min(0).max(156)
const id = z.uuid()
const name = z
  .string()
  .normalize('NFKC')
  .trim()
  .min(1)
  .max(24)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{5}$/)
const timer = z.strictObject({
  seconds: z.int().min(5).max(3600),
  mode: z.enum(['off', 'grace', 'auto']),
})
export type Timer = z.infer<typeof timer>
export const entrySchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), name }),
  z.strictObject({ type: z.literal('join'), name, code }),
  z.strictObject({ type: z.literal('resume'), code, token: z.string().regex(/^[a-f0-9]{64}$/) }),
])
export type Entry = z.infer<typeof entrySchema>
const gameActions = [
  z.strictObject({
    type: z.literal('move'),
    card,
    to: card.nullable(),
    index,
    x: z.number().min(0).max(1290),
    y: z.number().min(0).max(30000),
  }),
  z.strictObject({
    type: z.literal('moveGroups'),
    groupIds: z.array(card).min(1).max(156),
    dx: z.number().min(-1290).max(1290),
    dy: z.number().min(-30000).max(30000),
  }),
  z.strictObject({ type: z.literal('play'), card, to: card, index }),
  z.strictObject({ type: z.literal('meld'), cards: z.array(card).length(3) }),
  z.strictObject({ type: z.literal('draw') }),
  z.strictObject({ type: z.literal('undo') }),
  z.strictObject({ type: z.literal('reset') }),
] as const
export type GameAction = z.infer<(typeof gameActions)[number]>
const actionSchema = z.discriminatedUnion('type', [
  ...gameActions,
  z
    .strictObject({
      type: z.literal('appearance'),
      avatar: z.enum(avatars).optional(),
      color: z.enum(playerColors).optional(),
    })
    .refine((a) => a.avatar !== undefined || a.color !== undefined),
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({ type: z.literal('rematch') }),
  z.strictObject({
    type: z.literal('handSize'),
    handSize: z.int().min(MIN_HAND_SIZE).max(MAX_HAND_SIZE),
  }),
  z.strictObject({ type: z.literal('lock'), locked: z.boolean() }),
  z.strictObject({ type: z.literal('kick'), id }),
  z.strictObject({ type: z.literal('transfer'), id }),
  z.strictObject({ type: z.literal('remove'), id }),
  z.strictObject({ type: z.literal('timer'), timer }),
  z.strictObject({ type: z.literal('extend') }),
  z.strictObject({ type: z.literal('skip') }),
  z.strictObject({ type: z.literal('end') }),
  z.strictObject({ type: z.literal('leave') }),
])
export type Action = z.infer<typeof actionSchema>
export const commandSchema = z.strictObject({
  id,
  version: z.int().nonnegative(),
  action: actionSchema,
})
export type Command = z.infer<typeof commandSchema>
export type RoomView = {
  code: string
  version: number
  now: number
  gameStartedAt?: number
  gameEndedAt?: number
  me: string
  host: string
  locked: boolean
  handSize: number
  timer: Timer
  players: {
    id: string
    name: string
    color: PlayerColor
    avatar: Avatar
    connected: boolean
    count: number
    rank: number | null
    /** Completed turns only. The active turn runs from game.turnStartedAt. */
    timeUsedMs?: number
  }[]
  history: {
    at: number
    text: string
    cards?: number[]
    groups?: number[][]
    drawnCard?: number
    replayTurn?: number
    playerId?: string
    turn?: number
    kind?: 'play' | 'draw' | 'auto' | 'skip'
    place?: number
  }[]
  game: null | {
    board: Group[]
    hand: number[]
    spectatorHands?: Record<string, number[]>
    extensionsLeft?: number
    active: string | null
    turn: number
    turnStartedAt?: number
    canUndo: boolean
    dirty: boolean
    valid: boolean
    pileCount: number
    deadline: number | null
    skipAt: number | null
  }
}
export type Result =
  { ok: true; token?: string; code?: string } | { ok: false; error: string; expired?: boolean }
export interface ClientEvents {
  replay: (turn: number, reply: (result: TurnReplay | null) => void) => void
  review: (player: string, reply: (result: ReviewResult) => void) => void
  enter: (entry: Entry, reply: (result: Result) => void) => void
  command: (command: Command, reply: (result: Result) => void) => void
}
export interface ServerEvents {
  state: (view: RoomView) => void
  out: (reason: string) => void
}

// Remove stacks by their old indices, then insert the changed stacks in final order.
export type BoardChange = { removed: number[]; added: [index: number, group: Group][] }
export type TurnReplay = { start: Group[]; changes: BoardChange[] }

export type DrawSnapshot = { turn: number; auto: boolean; hand: number[]; board: Group[] }
export type MissOption = {
  cards: number[]
  highlight: number[]
  changed: number[]
  replacements: Group[]
}
export type MissTurn = DrawSnapshot & { options: MissOption[] }
export type ReviewResult =
  { ok: true; turns: MissTurn[]; from: number } | { ok: false; error: string }
