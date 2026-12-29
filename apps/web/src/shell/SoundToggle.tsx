import { Volume2, VolumeX } from 'lucide-react'
import { setSoundMuted } from '../sound/audio'
import { useSoundMuted } from '../sound/useGameSounds'
import styles from './GameHeader.module.css'

export function SoundToggle() {
  const muted = useSoundMuted()
  const label = muted ? 'Unmute sound' : 'Mute sound'
  const Icon = muted ? VolumeX : Volume2
  return (
    <button
      type="button"
      className={styles.fullscreen}
      aria-label={label}
      aria-pressed={muted}
      title={label}
      onClick={() => setSoundMuted(!muted)}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  )
}
