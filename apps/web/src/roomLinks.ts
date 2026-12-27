import { entrySchema, type Entry } from '@thodjod/shared'
import { validateCode } from './shell/utils'

export type Seat = Extract<Entry, { type: 'resume' }>
const key = 'thodjod.seat'
const reservation = (code: string) => key + '.' + code

// null means no invite. An invalid invite must also suppress auto-resume.
export function inviteCode(search: string) {
  const codes = new URLSearchParams(search).getAll('room')
  if (!codes.length) return null
  if (codes.length !== 1 || validateCode(codes[0])) return ''
  return codes[0].trim().toUpperCase()
}

export function roomLink(code: string) {
  return location.origin + location.pathname + '?room=' + encodeURIComponent(code)
}

function read(storageKey: string) {
  try {
    const parsed = entrySchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
    if (parsed.success && parsed.data.type === 'resume') return parsed.data
  } catch {
    // The browser may block storage or contain an old, malformed entry.
  }
}

export function savedSeat(code: string | null) {
  const current = read(key)
  if (code === null || current?.code === code) return current
  const seat = code && read(reservation(code))
  return seat && seat.code === code ? seat : undefined
}

export function rememberSeat(seat: Seat) {
  const previous = read(key)
  if (previous && previous.code !== seat.code) {
    localStorage.setItem(reservation(previous.code), JSON.stringify(previous))
  }
  localStorage.setItem(key, JSON.stringify(seat))
  localStorage.removeItem(reservation(seat.code))
}

export function releaseSeat(seat: Seat, reserve = false) {
  try {
    const roomKey = reservation(seat.code)
    if (reserve) localStorage.setItem(roomKey, JSON.stringify(seat))
    else if (read(roomKey)?.token === seat.token) localStorage.removeItem(roomKey)
    if (read(key)?.token === seat.token) localStorage.removeItem(key)
  } catch {
    // The in-memory seat can still be released.
  }
}
