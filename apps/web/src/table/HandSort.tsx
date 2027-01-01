import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDownWideNarrow, X } from 'lucide-react'
import type { HandDisplay } from './handDisplays'
import type { UseHandResult } from './useHand'
import { SuitIcon } from './CardArt'
import styles from './Table.module.css'
import hand from './Hand.module.css'
import bubble from './CompactHand.module.css'

type Props = Pick<UseHandResult, 'sortMode' | 'sortRank' | 'sortSuit'> & { display: HandDisplay }

export function HandSort({ display, sortMode, sortRank, sortSuit }: Props) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const compact = display !== 'classic'
  const Icon = open ? X : ArrowDownWideNarrow

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!anchor.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  return (
    <div
      ref={anchor}
      className={compact ? bubble.sortAnchor : styles.sortCluster}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.stopPropagation()
          close()
        }
      }}
    >
      {compact ? (
        <button
          ref={trigger}
          type="button"
          className={`${bubble.sortTrigger} ${open ? bubble.sortTriggerOpen : ''}`}
          aria-label="Sort hand"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          <Icon className={bubble.sortTriggerIcon} aria-hidden="true" />
          {(display === 'sidecar' || display === 'index') && (
            <span className={bubble.sortTriggerLabel}>Sort</span>
          )}
        </button>
      ) : (
        <span className={styles.sortLabel}>Sort by</span>
      )}
      {(!compact || open) && (
        <div
          id={id}
          className={compact ? bubble.sortMenu : styles.sortGroup}
          role="group"
          aria-label="Sort hand"
        >
          {(['rank', 'suit'] as const).map((mode) => {
            const active = sortMode === mode
            const base = compact ? bubble.sortOption : styles.sortBtn
            const selected = compact ? bubble.sortOptionActive : hand.activeSort
            return (
              <button
                key={mode}
                type="button"
                className={`${base} ${active ? selected : ''}`}
                aria-pressed={active}
                onClick={() => {
                  if (mode === 'rank') sortRank()
                  else sortSuit()
                  if (compact) close()
                }}
              >
                {mode === 'rank' ? (
                  <ArrowDownWideNarrow size={compact ? 17 : 14} aria-hidden="true" />
                ) : (
                  compact && <SuitIcon suitKey="S" className={bubble.sortOptionSuit} />
                )}
                <span>{mode === 'rank' ? 'Rank' : 'Suit'}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
