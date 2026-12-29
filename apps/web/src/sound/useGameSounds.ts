import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { RoomView } from '@thodjod/shared'
import { computeTimerState, isTimerTicking } from '../table/model'
import {
  GRACE_PULSE_MS,
  isSoundMuted,
  playSound,
  silenceChannel,
  subscribeSoundMuted,
} from './audio'
import { detectRoomSounds } from './transitions'
import { useBackgroundMusic } from './useBackgroundMusic'

const TIMER_CHANNEL = 'timer'
const LOW_TIME_SOUND_MS = 5000

export function useSoundMuted(): boolean {
  return useSyncExternalStore(subscribeSoundMuted, isSoundMuted, isSoundMuted)
}

export function useGameSounds(room: RoomView | null, clockOffset: number, reviewing: boolean) {
  const muted = useSoundMuted()
  const scene = !room ? null : !room.game ? 'lobby' : room.game.active === null ? 'standings' : null
  useBackgroundMusic(scene, room?.code, muted || reviewing)
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const prevRoomRef = useRef<RoomView | null>(null)
  const pendingTimersRef = useRef<Set<number>>(new Set())

  const clearScheduled = () => {
    for (const id of pendingTimersRef.current) {
      window.clearTimeout(id)
    }
    pendingTimersRef.current.clear()
  }

  // Cancel any staggered cues and active timer pulses if the user mutes sound.
  useEffect(() => {
    if (muted) {
      clearScheduled()
      silenceChannel(TIMER_CHANNEL)
    }
  }, [muted])

  useEffect(() => clearScheduled, [])

  // Room state transitions: plays, draws, opponent moves, extensions, turns, finishes, game over.
  useEffect(() => {
    const previous = prevRoomRef.current
    prevRoomRef.current = room

    if (!room || (previous && previous.code !== room.code)) {
      clearScheduled()
    }

    const cues = detectRoomSounds(previous, room)
    if (mutedRef.current || cues.length === 0) return

    for (const cue of cues) {
      if (cue.delayMs <= 0) {
        playSound(cue.id, cue.gain !== undefined ? { gain: cue.gain } : undefined)
      } else {
        const timerId = window.setTimeout(() => {
          pendingTimersRef.current.delete(timerId)
          if (mutedRef.current) return
          playSound(cue.id, cue.gain !== undefined ? { gain: cue.gain } : undefined)
        }, cue.delayMs)
        pendingTimersRef.current.add(timerId)
      }
    }
  }, [room])

  // Countdown (< 5s) and Grace overtime (850 ms pulse) sounds on the local player's turn.
  // Depend only on primitive timer fields so mid-turn board edits never restart the clock pulse.
  const game = room?.game ?? null
  const active = game?.active ?? null
  const isMyTurn = Boolean(room && active !== null && active === room.me)
  const timerMode = room?.timer.mode ?? 'off'
  const timerSeconds = room?.timer.seconds ?? 0
  const deadline = game?.deadline ?? null
  const skipAt = game?.skipAt ?? null
  const turn = game?.turn ?? null
  const ticking = Boolean(room && isMyTurn && isTimerTicking(game, room.timer))

  useEffect(() => {
    if (muted || !ticking || active === null || deadline === null || timerMode === 'off') {
      silenceChannel(TIMER_CHANNEL)
      return
    }

    const timer = { mode: timerMode, seconds: timerSeconds }
    const timerGame = {
      active,
      deadline,
      skipAt,
    } as NonNullable<RoomView['game']>

    let timeoutId: number | null = null
    let graceIntervalId: number | null = null
    let lastLowSecond = -1

    const stopAll = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId)
        timeoutId = null
      }
      if (graceIntervalId !== null) {
        window.clearInterval(graceIntervalId)
        graceIntervalId = null
      }
      silenceChannel(TIMER_CHANNEL)
    }

    const startGraceLoop = () => {
      if (graceIntervalId !== null) return
      playSound('grace', { channel: TIMER_CHANNEL })
      graceIntervalId = window.setInterval(() => {
        playSound('grace', { channel: TIMER_CHANNEL })
      }, GRACE_PULSE_MS)
    }

    const step = () => {
      const nowMs = Date.now() + clockOffset
      const state = computeTimerState(timerGame, timer, nowMs)
      if (!state.visible || !state.label) return

      if (state.isOvertime) {
        if (timerMode === 'grace') {
          startGraceLoop()
        }
        return
      }

      if (state.remainingMs < LOW_TIME_SOUND_MS) {
        const sec = Math.ceil(state.remainingMs / 1000)
        if (sec >= 1 && sec <= 5 && sec !== lastLowSecond) {
          lastLowSecond = sec
          playSound('low', { channel: TIMER_CHANNEL })
        }
        // Wake right as the next second boundary (or overtime at 0) is reached.
        const nextBoundaryMs = (sec - 1) * 1000
        const waitMs = Math.max(20, state.remainingMs - nextBoundaryMs + 10)
        timeoutId = window.setTimeout(step, waitMs)
      } else {
        // Sleep until just inside the < 5s window.
        const waitMs = Math.max(20, state.remainingMs - LOW_TIME_SOUND_MS + 15)
        timeoutId = window.setTimeout(step, waitMs)
      }
    }

    step()
    return stopAll
  }, [muted, ticking, active, timerMode, timerSeconds, deadline, skipAt, turn, clockOffset])
}
