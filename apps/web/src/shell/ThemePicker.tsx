import { useEffect, useId, useRef, useState } from 'react'
import { Check, Palette, X } from 'lucide-react'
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
  buttonRef,
}: {
  theme: ThemePreview
  selected: boolean
  wide?: boolean
  onSelect: (id: ThemeId) => void
  buttonRef?: (el: HTMLButtonElement | null) => void
}) {
  return (
    <button
      ref={buttonRef}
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
            <Check size={12} strokeWidth={3} />
          </span>
        )}
      </span>
    </button>
  )
}

export function ThemePicker() {
  const [open, setOpen] = useState(false)
  // Keep an open table independent of changes in another tab. The page
  // already has the last applied theme, even when storage is unavailable.
  const [themeId, setThemeId] = useState<ThemeId>(() =>
    typeof document === 'undefined'
      ? DEFAULT_THEME_ID
      : resolveThemeId(document.documentElement.dataset.theme),
  )
  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const titleId = useId()
  const popoverId = useId()

  useEffect(() => {
    if (!open) return

    const selectedIndex = Math.max(
      0,
      THEMES.findIndex((theme) => theme.id === themeId),
    )
    optionRefs.current[selectedIndex]?.focus({ preventScroll: true })

    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  function selectTheme(next: ThemeId) {
    const valid = applyTheme(next)
    setThemeId(valid)
    saveTheme(valid)
  }

  function closePopover() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  function onRadioKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (!step) return
    event.preventDefault()
    const currentIndex = Math.max(
      0,
      THEMES.findIndex((theme) => theme.id === themeId),
    )
    const nextIndex = (currentIndex + step + THEMES.length) % THEMES.length
    const nextTheme = THEMES[nextIndex]!
    selectTheme(nextTheme.id)
    optionRefs.current[nextIndex]?.focus()
  }

  return (
    <div
      ref={wrapRef}
      className={styles.wrap}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${open ? styles.triggerOpen : ''}`}
        aria-label="Choose a theme"
        title="Theme"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <Palette size={16} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className={styles.popover}
        >
          <div className={styles.head}>
            <div>
              <h2 id={titleId} className={styles.title}>
                Choose a theme
              </h2>
              <p className={styles.subtitle}>Only you see this change.</p>
            </div>
            <button
              type="button"
              className={styles.closeBtn}
              aria-label="Close theme picker"
              onClick={closePopover}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div
            className={styles.grid}
            role="radiogroup"
            aria-label="Table themes"
            onKeyDown={onRadioKeyDown}
          >
            {THEMES.map((theme, index) => (
              <ThemeSwatch
                key={theme.id}
                theme={theme}
                wide={theme.id === DEFAULT_THEME_ID}
                selected={theme.id === themeId}
                onSelect={selectTheme}
                buttonRef={(el) => {
                  optionRefs.current[index] = el
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
