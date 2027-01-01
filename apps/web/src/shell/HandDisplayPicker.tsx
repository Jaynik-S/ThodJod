import { Check } from 'lucide-react'
import { HAND_DISPLAYS, type HandDisplay } from '../table/handDisplays'
import { MiniCardsIcon } from './BrandMark'
import { DisplayPicker } from './DisplayPicker'
import styles from './HandDisplayPicker.module.css'

function HandPreview({ display }: { display: HandDisplay }) {
  const classic = display === 'classic'
  const compact = display === 'index'
  return (
    <svg className={styles.preview} viewBox="0 0 60 38" aria-hidden="true">
      <rect width="60" height="38" rx="6" fill="var(--table-bg)" />
      {display === 'island' ? (
        <rect x="3" y="12" width="54" height="23" rx="5" fill="var(--header-bg)" />
      ) : (
        display !== 'fan' && (
          <path
            d={classic ? 'M0 6h60v32H0z' : 'M0 13h60v25H0z'}
            fill={compact ? 'var(--header-bg)' : 'var(--hand-bg)'}
          />
        )
      )}
      {classic && (
        <path
          d="M5 11h12m23 0h14"
          stroke="var(--hand-accent)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}
      {[-1, 0, 1].map((n) => (
        <g
          key={n}
          transform={`translate(30 25) rotate(${display === 'fan' ? n * 15 : 0} 0 60) translate(${display === 'fan' ? 0 : n * 16} 0)`}
        >
          <rect
            x="-6.5"
            y={compact ? -5 : -10}
            width="13"
            height={compact ? 10 : 18}
            rx="2"
            fill="var(--paper)"
            stroke="var(--line-strong)"
          />
          <path
            d={compact ? 'M-4 0h8' : 'M0 -4l2.5 3L0 2l-2.5-3z'}
            fill={n ? 'var(--ink)' : 'var(--red)'}
            stroke={n ? 'var(--ink)' : 'var(--red)'}
            strokeWidth={compact ? 2 : 0}
          />
        </g>
      ))}
    </svg>
  )
}

export function HandDisplayPicker({
  value,
  onChange,
}: {
  value: HandDisplay
  onChange: (display: HandDisplay) => void
}) {
  return (
    <DisplayPicker
      title="Hand display"
      label="Choose a hand display"
      icon={<MiniCardsIcon size={18} />}
      className={styles.panel}
      onNavigate={(index) => onChange(HAND_DISPLAYS[index]!.id)}
    >
      {(close) => (
        <div role="radiogroup" aria-label="Hand display" className={styles.list}>
          {HAND_DISPLAYS.map(({ id, name, description }) => (
            <button
              key={id}
              type="button"
              className={styles.row}
              role="radio"
              aria-checked={id === value}
              tabIndex={id === value ? 0 : -1}
              onClick={() => {
                onChange(id)
                close()
              }}
            >
              <HandPreview display={id} />
              <span>
                {name}
                <small>{description}</small>
              </span>
              {id === value && <Check size={17} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </DisplayPicker>
  )
}
