import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import styles from './GameHeader.module.css'

type HintPhase = 'priming' | 'active' | 'exiting'

type AnchorVars = {
  left: number
  bottom: number
  cx: number
  cy: number
}

const SETTLE_MS = 220
const HOLD_MS = 2250
const EXIT_MS = 540
const REDUCED_EXIT_MS = 180

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function FullscreenButton({ recommend }: { recommend: boolean }) {
  const supported =
    document.fullscreenEnabled &&
    !!document.documentElement.requestFullscreen &&
    !!document.exitFullscreen
  const [active, setActive] = useState(Boolean(document.fullscreenElement))
  const [failed, setFailed] = useState(false)
  // The header mounts once per deal. Resuming a game skips the lobby.
  const [phase, setPhase] = useState<HintPhase | undefined>(() =>
    recommend && supported && !active && !matchMedia('(display-mode: fullscreen)').matches
      ? 'priming'
      : undefined,
  )
  const [anchor, setAnchor] = useState<AnchorVars | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const showHint = phase !== undefined && recommend

  useLayoutEffect(() => {
    if (!showHint) return
    const button = buttonRef.current
    if (!button) return

    const measure = () => {
      const rect = button.getBoundingClientRect()
      const width = button.offsetWidth || rect.width
      const height = button.offsetHeight || rect.height
      const cx = Math.round((rect.left + rect.width / 2) * 100) / 100
      const cy = Math.round((rect.top + rect.height / 2) * 100) / 100
      const left = Math.round((cx - width / 2) * 100) / 100
      const bottom = Math.round((cy + height / 2) * 100) / 100
      setAnchor((prev) =>
        prev && prev.left === left && prev.bottom === bottom && prev.cx === cx && prev.cy === cy
          ? prev
          : { left, bottom, cx, cy },
      )
    }

    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(document.documentElement)
    observer?.observe(button)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [showHint])

  useEffect(() => {
    if (!showHint) return
    const delay =
      phase === 'priming'
        ? SETTLE_MS
        : phase === 'active'
          ? HOLD_MS
          : prefersReducedMotion()
            ? REDUCED_EXIT_MS
            : EXIT_MS
    const next = phase === 'priming' ? 'active' : phase === 'active' ? 'exiting' : undefined
    const timer = window.setTimeout(() => setPhase(next), delay)
    return () => window.clearTimeout(timer)
  }, [showHint, phase])

  useEffect(() => {
    if (!showHint) return
    const dismiss = () =>
      setPhase((current) => (current === 'priming' ? undefined : current ? 'exiting' : undefined))
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && buttonRef.current?.contains(event.target)) return
      dismiss()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [showHint])

  useEffect(() => {
    function sync() {
      setPhase(undefined)
      setActive(Boolean(document.fullscreenElement))
      setFailed(false)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  useEffect(() => {
    if (!failed) return
    const id = window.setTimeout(() => setFailed(false), 3000)
    return () => window.clearTimeout(id)
  }, [failed])

  async function toggle() {
    setPhase(undefined)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFailed(true)
    }
  }

  const label = !supported
    ? 'Fullscreen unavailable'
    : active
      ? 'Exit fullscreen'
      : 'Enter fullscreen'
  const Icon = active ? Minimize : Maximize
  const anchorStyle = anchor
    ? ({
        '--fs-left': `${anchor.left}px`,
        '--fs-bottom': `${anchor.bottom}px`,
        '--fs-cx': `${anchor.cx}px`,
        '--fs-cy': `${anchor.cy}px`,
      } as CSSProperties)
    : undefined

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.fullscreen}
        data-hint-phase={showHint ? phase : undefined}
        aria-describedby={showHint ? 'fullscreen-tip' : undefined}
        aria-label={label}
        title={label}
        disabled={!supported}
        onClick={toggle}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
      {showHint && (
        <>
          <div
            className={styles.spotlightBackdrop}
            data-hint-phase={phase}
            style={anchorStyle}
            aria-hidden="true"
          />
          <div className={styles.callout} data-hint-phase={phase} style={anchorStyle}>
            <span id="fullscreen-tip" className={styles.recommendation}>
              <span className={styles.recommendationDot} aria-hidden="true" />
              <span>Fullscreen recommended</span>
            </span>
            <svg className={styles.calloutArrow} viewBox="0 0 56 46" fill="none" aria-hidden="true">
              <path
                d="M6 34 C 21 31, 33 23, 44 9"
                stroke="currentColor"
                strokeWidth="2.25"
                strokeLinecap="round"
              />
              <path
                d="M35 11 L 45 8 L 44 18"
                stroke="currentColor"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </>
      )}
      {failed && (
        <span className={styles.failure} role="alert">
          Couldn’t change fullscreen mode.
        </span>
      )}
    </>
  )
}
