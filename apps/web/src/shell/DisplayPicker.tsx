import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import styles from './ThemePicker.module.css'

// Both personal display controls share the same toolbar, focus and dismissal behavior.
export function DisplayPicker({
  title,
  label,
  icon,
  className,
  onNavigate,
  children,
}: {
  title: string
  label: string
  icon: ReactNode
  className?: string
  onNavigate: (index: number) => void
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const selected = wrap.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    selected?.focus({ preventScroll: true })
    selected?.scrollIntoView({ block: 'nearest' })
    function outside(event: PointerEvent) {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  return (
    <div
      ref={wrap}
      className={styles.wrap}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          close()
          return
        }
        const step = ['ArrowUp', 'ArrowLeft'].includes(e.key)
          ? -1
          : ['ArrowDown', 'ArrowRight'].includes(e.key)
            ? 1
            : 0
        if (!step) return
        const options = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
        )
        const index = options.findIndex((option) => option === e.target)
        if (index < 0) return
        e.preventDefault()
        const next = (index + step + options.length) % options.length
        onNavigate(next)
        options[next]?.focus()
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={`${styles.trigger} ${open ? styles.triggerOpen : ''}`}
        aria-label={label}
        title={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {icon}
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-labelledby={id + '-title'}
          className={`${styles.popover} ${className ?? ''}`}
        >
          <div className={styles.head}>
            <div>
              <h2 id={id + '-title'} className={styles.title}>
                {label}
              </h2>
              <p className={styles.subtitle}>Only you see this change.</p>
            </div>
            <button
              type="button"
              className={styles.closeBtn}
              aria-label={`Close ${title.toLowerCase()} picker`}
              onClick={close}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          {children(close)}
        </div>
      )}
    </div>
  )
}
