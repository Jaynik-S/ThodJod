import { z } from 'zod'

export const rank = (id: number) => (id % 13) + 1
export const suit = (id: number) => Math.floor(id / 13) % 4
export type Group = { x: number; y: number; cards: number[] }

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
  z.strictObject({ type: z.literal('play'), card, to: card, index }),
  z.strictObject({ type: z.literal('meld'), cards: z.array(card).length(3) }),
  z.strictObject({ type: z.literal('draw') }),
  z.strictObject({ type: z.literal('undo') }),
  z.strictObject({ type: z.literal('reset') }),
] as const
export type GameAction = z.infer<(typeof gameActions)[number]>
const actionSchema = z.discriminatedUnion('type', [
  ...gameActions,
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({ type: z.literal('lock'), locked: z.boolean() }),
  z.strictObject({ type: z.literal('kick'), id }),
  z.strictObject({ type: z.literal('transfer'), id }),
  z.strictObject({ type: z.literal('remove'), id }),
  z.strictObject({ type: z.literal('timer'), timer }),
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
  me: string
  host: string
  locked: boolean
  timer: Timer
  players: {
    id: string
    name: string
    color: string
    connected: boolean
    count: number
    rank: number | null
  }[]
  history: { at: number; text: string; cards?: number[]; groups?: number[][] }[]
  game: null | {
    board: Group[]
    hand: number[]
    active: string | null
    turn: number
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
  enter: (entry: Entry, reply: (result: Result) => void) => void
  command: (command: Command, reply: (result: Result) => void) => void
}
export interface ServerEvents {
  state: (view: RoomView) => void
  out: (reason: string) => void
}
