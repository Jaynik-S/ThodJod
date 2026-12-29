import { useEffect, useRef } from 'react'
import { DEFAULT_VOLUME, ensureContext } from './audio'
import slowPour from './music/slow-pour.mp3'
import goldenHour from './music/golden-hour.mp3'

const tracks = { lobby: slowPour, standings: goldenHour }

export function useBackgroundMusic(
  scene: keyof typeof tracks | null,
  roomCode: string | undefined,
  silent: boolean,
) {
  const setAudible = useRef<((audible: boolean) => void) | null>(null)

  // One source per room phase. Mute and board review change the mix without
  // restarting the standings piece or losing the lobby loop's position.
  useEffect(() => {
    if (!scene) return
    const controller = new AbortController()
    const { signal } = controller
    let gain: GainNode | undefined
    let source: AudioBufferSourceNode | undefined

    async function load(context: AudioContext, output: GainNode, url: string) {
      const response = await fetch(url, { signal })
      if (!response.ok) return
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      if (signal.aborted) return
      source = context.createBufferSource()
      source.buffer = buffer
      source.loop = scene === 'lobby'
      source.connect(output)
      source.onended = () => {
        source?.disconnect()
        source = undefined
        output.disconnect()
      }
      // Let the existing game-over cue resolve before the first piano note.
      source.start(context.currentTime + (source.loop ? 0 : 1.5))
    }

    setAudible.current = (audible) => {
      if (!gain) {
        if (!audible) return
        const context = ensureContext()
        if (!context) return
        gain = context.createGain()
        gain.gain.value = 0
        gain.connect(context.destination)
        // The existing audio unlock handler resumes suspended contexts.
        void load(context, gain, tracks[scene]).catch(() => {
          // A cancelled or unavailable track must never interrupt the game.
        })
      }
      gain.gain.setTargetAtTime(
        audible ? DEFAULT_VOLUME * 0.09 : 0,
        gain.context.currentTime,
        audible ? 0.15 : 0.015,
      )
    }
    return () => {
      setAudible.current = null
      controller.abort()
      if (!gain) return
      if (!source) {
        gain.disconnect()
        return
      }
      gain.gain.setTargetAtTime(0, gain.context.currentTime, 0.035)
      source.stop(gain.context.currentTime + 0.2)
    }
  }, [scene, roomCode])

  useEffect(() => {
    setAudible.current?.(!silent)
  }, [scene, roomCode, silent])
}
