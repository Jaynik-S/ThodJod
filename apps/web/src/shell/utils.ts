import type { RoomView, Timer } from '@thodjod/shared'

export const MIN_TIMER_SECONDS = 5
export const MAX_TIMER_SECONDS = 3600
export const MAX_NAME_LENGTH = 24
export const ROOM_CODE_LENGTH = 5
export const MAX_PLAYERS = 8

const CONTROL_CHAR_RE = /[\p{Cc}\p{Cf}]/u
const ROOM_CODE_RE = /^[A-Z0-9]{5}$/

export function ordinal(n: number): string {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  switch (n % 10) {
    case 1:
      return `${n}st`
    case 2:
      return `${n}nd`
    case 3:
      return `${n}rd`
    default:
      return `${n}th`
  }
}

export function validateName(raw: string): string | null {
  const normalized = raw.normalize('NFKC').trim()
  if (normalized.length < 1) return 'Enter a display name.'
  if (normalized.length > MAX_NAME_LENGTH) {
    return `Name must be at most ${MAX_NAME_LENGTH} characters.`
  }
  if (CONTROL_CHAR_RE.test(normalized)) {
    return 'Name contains unsupported characters.'
  }
  return null
}

export function normalizeName(raw: string): string {
  return raw.normalize('NFKC').trim()
}

export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH)
}

export function validateCode(raw: string): string | null {
  const code = raw.trim().toUpperCase()
  if (!ROOM_CODE_RE.test(code)) {
    return 'Room code must be 5 letters or numbers.'
  }
  return null
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  const mins = Math.floor(seconds / 60)
  const rem = seconds % 60
  if (mins < 60) return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`
  const hrs = Math.floor(mins / 60)
  const remMins = mins % 60
  return remMins === 0 ? `${hrs}h` : `${hrs}h ${remMins}m`
}

export function formatTimerSummary(timer: Timer): string {
  if (timer.mode === 'off') return 'Timer off'
  const label = timer.mode === 'grace' ? 'grace' : 'auto draw'
  return `${formatDuration(timer.seconds)} · ${label}`
}

export function formatRelativeTime(at: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - at) / 1000))
  if (diffSec < 5) return 'Just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function formatClockTime(at: number): string {
  return new Date(at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function sortFinalStandings(players: RoomView['players']): RoomView['players'] {
  return [...players].sort((a, b) => {
    const rankA = a.rank ?? Number.POSITIVE_INFINITY
    const rankB = b.rank ?? Number.POSITIVE_INFINITY
    if (rankA !== rankB) return rankA - rankB
    if (a.count !== b.count) return a.count - b.count
    return a.name.localeCompare(b.name)
  })
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fallback below
  }
  try {
    const input = document.createElement('textarea')
    input.value = text
    input.setAttribute('readonly', '')
    input.style.position = 'fixed'
    input.style.opacity = '0'
    document.body.appendChild(input)
    input.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(input)
    return ok
  } catch {
    return false
  }
}
