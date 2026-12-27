import { useEffect, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import styles from './GameHeader.module.css'

export function FullscreenButton() {
  const supported =
    document.fullscreenEnabled &&
    !!document.documentElement.requestFullscreen &&
    !!document.exitFullscreen
  const [active, setActive] = useState(Boolean(document.fullscreenElement))
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    function sync() {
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
  return (
    <>
      <button
        type="button"
        className={styles.fullscreen}
        aria-label={label}
        title={label}
        disabled={!supported}
        onClick={toggle}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
      {failed && (
        <span className={styles.failure} role="alert">
          Couldn’t change fullscreen mode.
        </span>
      )}
    </>
  )
}
