import { useState } from 'react'
import { DisplayPicker } from './DisplayPicker'
import { Check, Palette } from 'lucide-react'
import {
  THEMES,
  DEFAULT_THEME_ID,
  applyTheme,
  resolveThemeId,
  saveTheme,
  type ThemeId,
  type ThemePreview,
} from './themes'
import styles from './ThemePicker.module.css'

const MINI_CARDS = [
  { rank: 'A', suit: '♠', red: false },
  { rank: '8', suit: '♥', red: true },
  { rank: 'Q', suit: '♣', red: false },
] as const

const MINI_HAND_COUNT = 8

function ThemeSwatch({
  theme,
  selected,
  wide,
  onSelect,
}: {
  theme: ThemePreview
  selected: boolean
  wide?: boolean
  onSelect: (id: ThemeId) => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`${styles.option} ${wide ? styles.optionWide : ''} ${selected ? styles.optionSelected : ''}`}
      onClick={() => onSelect(theme.id)}
      tabIndex={selected ? 0 : -1}
    >
      <span data-theme={theme.id} className={styles.preview} aria-hidden="true">
        <span className={styles.previewHeader} />
        <span className={styles.previewTable}>
          <span className={styles.miniCards}>
            {MINI_CARDS.map((card) => (
              <span
                key={card.rank + card.suit}
                className={`${styles.miniCard} ${card.red ? styles.miniCardRed : ''}`}
              >
                <span className={styles.miniRank}>{card.rank}</span>
                <span className={styles.miniSuit}>{card.suit}</span>
              </span>
            ))}
          </span>
        </span>
        <span className={styles.previewHand}>
          <span className={styles.miniHand}>
            {Array.from({ length: MINI_HAND_COUNT }, (_, i) => (
              <span key={i} className={styles.miniHandCard} />
            ))}
          </span>
        </span>
      </span>
      <span className={styles.optionFooter}>
        <span className={styles.optionLabel}>
          <span className={styles.optionName}>{theme.name}</span>
          {theme.id === DEFAULT_THEME_ID && <span className={styles.defaultTag}>Default</span>}
        </span>
        {selected && (
          <span className={styles.check} aria-hidden="true">
            <Check size={11} strokeWidth={3} />
          </span>
        )}
      </span>
    </button>
  )
}

export function ThemePicker() {
  // Keep an open table independent of changes in another tab. The page
  // already has the last applied theme, even when storage is unavailable.
  const [themeId, setThemeId] = useState<ThemeId>(() =>
    typeof document === 'undefined'
      ? DEFAULT_THEME_ID
      : resolveThemeId(document.documentElement.dataset.theme),
  )

  function selectTheme(next: ThemeId) {
    const valid = applyTheme(next)
    setThemeId(valid)
    saveTheme(valid)
  }

  return (
    <DisplayPicker
      title="Theme"
      label="Choose a theme"
      icon={<Palette size={16} aria-hidden="true" />}
      onNavigate={(index) => selectTheme(THEMES[index]!.id)}
    >
      {() => (
        <div className={styles.grid} role="radiogroup" aria-label="Table themes">
          {THEMES.map((theme) => (
            <ThemeSwatch
              key={theme.id}
              theme={theme}
              wide={theme.id === DEFAULT_THEME_ID}
              selected={theme.id === themeId}
              onSelect={selectTheme}
            />
          ))}
        </div>
      )}
    </DisplayPicker>
  )
}
