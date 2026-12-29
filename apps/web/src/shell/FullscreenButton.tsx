import { useEffect, useState } from 'react'
import { ArrowUp, Maximize, Minimize } from 'lucide-react'
import styles from './GameHeader.module.css'

export function FullscreenButton({ recommend }: { recommend: boolean }) {
  const supported =
    document.fullscreenEnabled &&
    !!document.documentElement.requestFullscreen &&
    !!document.exitFullscreen
  const [active, setActive] = useState(Boolean(document.fullscreenElement))
  const [failed, setFailed] = useState(false)
  // The header mounts once per deal. Resuming a game skips the lobby.
  const [hint, setHint] = useState(
    () => recommend && supported && !active && !matchMedia('(display-mode: fullscreen)').matches,
  )

  useEffect(() => {
    if (!hint) return
    const dismiss = () => setHint(false)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    const timer = window.setTimeout(dismiss, 6000)
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [hint])

  useEffect(() => {
    function sync() {
      setHint(false)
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
    setHint(false)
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
  const showHint = hint && recommend
  return (
    <>
      <button
        type="button"
        className={styles.fullscreen}
        aria-describedby={showHint ? 'fullscreen-tip' : undefined}
        aria-label={label}
        title={label}
        disabled={!supported}
        onClick={toggle}
      >
        <Icon size={16} aria-hidden="true" />
        {showHint && (
          <span id="fullscreen-tip" className={styles.recommendation}>
            Fullscreen recommended <ArrowUp size={16} aria-hidden="true" />
          </span>
        )}
      </button>
      {failed && (
        <span className={styles.failure} role="alert">
          Couldn’t change fullscreen mode.
        </span>
      )}
    </>
  )
}
