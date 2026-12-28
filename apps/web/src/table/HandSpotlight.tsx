import styles from './HandSpotlight.module.css'
import type { SpotlightPhase } from './useHandSpotlight'

function SparkleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path
        d="M11 2C11.7 7.6 13.4 9.3 19 10C13.4 10.7 11.7 12.4 11 18C10.3 12.4 8.6 10.7 3 10C8.6 9.3 10.3 7.6 11 2Z"
        fill="currentColor"
      />
      <path
        d="M18.5 14C18.8 16.2 19.6 17 21.8 17.3C19.6 17.6 18.8 18.4 18.5 20.6C18.2 18.4 17.4 17.6 15.2 17.3C17.4 17 18.2 16.2 18.5 14Z"
        fill="currentColor"
        opacity="0.88"
      />
    </svg>
  )
}

export interface HandSpotlightProps {
  phase: SpotlightPhase
}

export function HandSpotlight({ phase }: HandSpotlightProps) {
  if (phase === 'off') return null

  const isSpotlight = phase === 'spotlight'

  return (
    <div className={styles.anchor} data-phase={phase} data-testid="hand-spotlight">
      {/* Large arched crest shown for the first 5s of your turn */}
      <div className={styles.crest} aria-hidden={!isSpotlight}>
        <svg
          className={styles.crestSvg}
          viewBox="0 0 380 54"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            className={styles.crestFill}
            d="M0 54 C24 54 34 40 48 24 C60 10 74 3 94 3 L286 3 C306 3 320 10 332 24 C346 40 356 54 380 54 Z"
          />
          <path
            className={styles.crestStroke}
            d="M0 53 C24 53 34 39 48 23 C60 9 74 2 94 2 L286 2 C306 2 320 9 332 23 C346 39 356 53 380 53"
          />
        </svg>
        <div className={styles.crestContent}>
          <SparkleIcon className={styles.sparkle} />
          {isSpotlight ? (
            <h2 className={styles.crestText}>Your turn</h2>
          ) : (
            <span className={styles.crestText}>Your turn</span>
          )}
          <SparkleIcon className={`${styles.sparkle} ${styles.sparkleRight}`} />
        </div>
      </div>

      {/* Small lasting pill tab shown after the initial 5s settle */}
      <div className={styles.tab} aria-hidden={isSpotlight}>
        <span className={styles.tabDot} aria-hidden="true" />
        {isSpotlight ? (
          <span className={styles.tabText}>Your turn</span>
        ) : (
          <h2 className={styles.tabText}>Your turn</h2>
        )}
      </div>
    </div>
  )
}
