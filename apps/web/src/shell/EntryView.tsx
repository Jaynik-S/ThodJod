import { useState, type FormEvent } from 'react'
import { AlertCircle, BookOpen, Loader2, WifiOff, X } from 'lucide-react'
import type { Entry } from '@thodjod/shared'
import { FaultLineMark } from './BrandMark'
import {
  MAX_NAME_LENGTH,
  ROOM_CODE_LENGTH,
  normalizeCode,
  normalizeName,
  validateCode,
  validateName,
} from './utils'
import styles from './EntryView.module.css'

type EntryMode = 'create' | 'join'

type EntryViewProps = {
  invite: string | null
  enter: (request: Entry) => void
  pending: boolean
  connected: boolean
  error: string | null
  dismiss: () => void
  onOpenRules: () => void
}

export function EntryView({
  invite,
  enter,
  pending,
  connected,
  error,
  dismiss,
  onOpenRules,
}: EntryViewProps) {
  const [mode, setMode] = useState<EntryMode>(invite === null ? 'create' : 'join')
  const [name, setName] = useState('')
  const [code, setCode] = useState(invite ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [codeError, setCodeError] = useState(invite === '' ? validateCode('') : null)

  const switchMode = (next: EntryMode) => {
    if (next === 'create' && invite !== null) history.replaceState(null, '', location.pathname)
    setMode(next)
    setNameError(null)
    setCodeError(null)
    if (error) dismiss()
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending || !connected) return

    const nextNameErr = validateName(name)
    const nextCodeErr = mode === 'join' ? validateCode(code) : null
    setNameError(nextNameErr)
    setCodeError(nextCodeErr)
    if (nextNameErr || nextCodeErr) return

    const cleanName = normalizeName(name)
    if (mode === 'create') {
      enter({ type: 'create', name: cleanName })
    } else {
      enter({ type: 'join', name: cleanName, code: normalizeCode(code) })
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <FaultLineMark size={28} variant="light" />
          <span className={styles.wordmark}>ThodJod</span>
        </div>
        <button type="button" className={styles.headerBtn} onClick={onOpenRules}>
          <BookOpen size={15} aria-hidden="true" />
          <span>How to play</span>
        </button>
      </header>

      <main className={styles.canvas}>
        <div className={styles.layout}>
          <section className={styles.intro} aria-labelledby="entry-heading">
            <span className={styles.kicker}>Private Card Table</span>
            <h1 id="entry-heading" className={styles.title}>
              Split the stacks. Make them whole.
            </h1>
            <p className={styles.lead}>
              Rearrange the cards on the table and be the first to empty your hand.
            </p>
            <div className={styles.facts}>
              <span>2–8 players</span>
              <span>·</span>
              <span>3 decks</span>
              <span>·</span>
              <span>16 cards by default</span>
            </div>
          </section>

          <section className={styles.card} aria-label="Enter a table">
            <div className={styles.tabs} role="tablist" aria-label="Room entry mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'create'}
                className={`${styles.tab} ${mode === 'create' ? styles.tabActive : ''}`}
                onClick={() => switchMode('create')}
              >
                Create room
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'join'}
                className={`${styles.tab} ${mode === 'join' ? styles.tabActive : ''}`}
                onClick={() => switchMode('join')}
              >
                Join room
              </button>
            </div>

            {!connected && (
              <div className={styles.status} role="status">
                <WifiOff size={15} aria-hidden="true" />
                <span>Connecting to server…</span>
              </div>
            )}

            {error && (
              <div className={styles.alert} role="alert">
                <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
                <span className={styles.alertText}>{error}</span>
                <button
                  type="button"
                  className={styles.dismissBtn}
                  onClick={dismiss}
                  aria-label="Dismiss error"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            )}

            <form className={styles.form} onSubmit={handleSubmit} noValidate>
              <div className={styles.field}>
                <div className={styles.labelRow}>
                  <label htmlFor="entry-name" className={styles.label}>
                    Your name
                  </label>
                  <span className={styles.hint}>
                    {normalizeName(name).length}/{MAX_NAME_LENGTH}
                  </span>
                </div>
                <input
                  id="entry-name"
                  name="name"
                  type="text"
                  autoComplete="nickname"
                  maxLength={MAX_NAME_LENGTH}
                  placeholder="Alex Morgan"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (nameError) setNameError(null)
                  }}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? 'entry-name-error' : undefined}
                  className={`${styles.input} ${nameError ? styles.inputError : ''}`}
                />
                {nameError && (
                  <span id="entry-name-error" className={styles.fieldError}>
                    {nameError}
                  </span>
                )}
              </div>

              {mode === 'join' && (
                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor="entry-code" className={styles.label}>
                      Room code
                    </label>
                    <span className={styles.hint}>5 characters</span>
                  </div>
                  <input
                    id="entry-code"
                    name="code"
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={ROOM_CODE_LENGTH}
                    placeholder="J7K4M"
                    value={code}
                    onChange={(e) => {
                      setCode(normalizeCode(e.target.value))
                      if (codeError) setCodeError(null)
                    }}
                    aria-invalid={codeError ? true : undefined}
                    aria-describedby={codeError ? 'entry-code-error' : undefined}
                    className={`${styles.input} ${styles.codeInput} ${codeError ? styles.inputError : ''}`}
                  />
                  {codeError && (
                    <span id="entry-code-error" className={styles.fieldError}>
                      {codeError}
                    </span>
                  )}
                </div>
              )}

              <p className={styles.note}>Choose your critter and color in the lobby.</p>

              <button
                type="submit"
                className={styles.submitBtn}
                disabled={pending || !connected}
                aria-busy={pending}
              >
                {pending && <Loader2 size={16} className={styles.spin} aria-hidden="true" />}
                <span>
                  {pending
                    ? mode === 'create'
                      ? 'Creating room…'
                      : 'Joining room…'
                    : mode === 'create'
                      ? 'Create room'
                      : 'Join room'}
                </span>
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  )
}
