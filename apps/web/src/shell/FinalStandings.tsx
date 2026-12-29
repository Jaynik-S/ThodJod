import { useEffect, useId, useRef, useState } from 'react'
import { BookOpen, Check, Eye, LogOut, RotateCcw, Trophy } from 'lucide-react'
import type { Action, RoomView } from '@thodjod/shared'
import { HandCardFaceArt } from '../table/CardArt'
import { GameRuntime, PlayerTime } from './GameRuntime'
import { PlayerAvatar } from './PlayerAvatar'
import {
  buildFinalStandings,
  formatAvatarName,
  formatCardsLeft,
  getPlayerColorName,
  type RankGroup,
  type StandingPlayer,
} from './standings'
import { ordinal } from './utils'
import styles from './FinalStandings.module.css'

export type FinalStandingsProps = {
  room: RoomView
  send: (action: Action) => void
  pending: boolean
  connected: boolean
  peeking: boolean
  onSetPeeking: (next: boolean) => void
  onReview: () => void
}

const AMBIENT_STACKS = [
  { cards: [0, 1, 2, 3], className: styles.stackTopLeft },
  { cards: [19, 20, 21], className: styles.stackBottomLeft },
  { cards: [49, 50, 51, 39], className: styles.stackTopRight },
  { cards: [34, 35, 36], className: styles.stackBottomRight },
] as const

const MAX_FAN_CARDS = 5

function CrownMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="48"
      height="30"
      viewBox="0 0 48 30"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M8 22L5 9.5C10 13.2 14.5 14 17.5 13L24 3.5L30.5 13C33.5 14 38 13.2 43 9.5L40 22Z"
        fill="var(--gold)"
      />
      <circle cx="5" cy="7.5" r="2.2" fill="var(--gold)" />
      <circle cx="24" cy="2.2" r="2.5" fill="var(--gold)" />
      <circle cx="43" cy="7.5" r="2.2" fill="var(--gold)" />
      <path d="M24 12.2L26.2 15.2L24 18.2L21.8 15.2Z" fill="var(--paper)" opacity="0.92" />
      <rect x="8.5" y="24" width="31" height="3" rx="1.5" fill="var(--gold)" />
    </svg>
  )
}

function LaurelArc({ side, className }: { side: 'left' | 'right'; className?: string }) {
  return (
    <svg
      className={`${className ?? ''} ${side === 'right' ? styles.laurelRight : ''}`}
      width="45"
      height="102"
      viewBox="0 0 44 104"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M36 96C15 80 11 46 28 10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.72"
      />
      <path d="M26 88C16 88 10 82 11 77C18 77 24 81 26 88Z" fill="currentColor" opacity="0.58" />
      <path d="M18 72C9 69 5 62 8 56C14 58 18 64 18 72Z" fill="currentColor" opacity="0.62" />
      <path d="M15 54C7 49 5 42 9 37C15 40 17 46 15 54Z" fill="currentColor" opacity="0.65" />
      <path d="M17 37C10 31 10 24 15 20C19 24 20 30 17 37Z" fill="currentColor" opacity="0.62" />
      <path d="M23 21C19 14 21 8 27 6C28 12 27 17 23 21Z" fill="currentColor" opacity="0.56" />
      <path d="M28 84C35 79 37 72 34 67C29 70 26 76 28 84Z" fill="currentColor" opacity="0.46" />
      <path d="M21 64C29 61 32 54 30 49C24 52 20 57 21 64Z" fill="currentColor" opacity="0.46" />
      <path d="M20 45C28 42 32 36 30 30C24 33 20 38 20 45Z" fill="currentColor" opacity="0.46" />
    </svg>
  )
}

function Sparkle({ className, size }: { className?: string; size: number }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 1C12.9 7.8 16.2 11.1 23 12C16.2 12.9 12.9 16.2 12 23C11.1 16.2 7.8 12.9 1 12C7.8 11.1 11.1 7.8 12 1Z"
        fill="currentColor"
      />
    </svg>
  )
}

function MiniCardFan({ count }: { count: number }) {
  const visible = Math.min(count, MAX_FAN_CARDS)
  const scale = visible >= 4 ? 0.64 : 0.72
  const w = Math.round(13 * scale)
  const h = Math.round(18 * scale)
  const step = visible > 3 ? 5.6 : 6.4
  const totalW = Math.round(w + (visible - 1) * step * scale + 6)
  const mid = (visible - 1) / 2

  return (
    <span className={styles.cardFan} style={{ width: totalW, height: h + 6 }} aria-hidden="true">
      {Array.from({ length: visible }, (_, i) => {
        const deg = (i - mid) * (visible > 3 ? 6 : 7)
        const tx = (i - mid) * step * scale
        const ty = Math.abs(i - mid) * 1.1 * scale
        return (
          <span
            key={i}
            className={styles.cardFanItem}
            style={{
              width: w,
              height: h,
              transform: `translate(-50%, -50%) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${deg.toFixed(1)}deg)`,
            }}
          />
        )
      })}
    </span>
  )
}

function AmbientCardStack({ cards, className }: { cards: readonly number[]; className?: string }) {
  return (
    <div
      className={`${styles.ambientStack} ${className ?? ''}`}
      style={{ height: 110 + (cards.length - 1) * 26 }}
      aria-hidden="true"
    >
      {cards.map((id, i) => {
        const suitNum = Math.floor(id / 13) % 4
        const isRed = suitNum === 1 || suitNum === 3
        return (
          <div
            key={id}
            className={`${styles.ambientCard} ${isRed ? styles.ambientCardRed : ''}`}
            style={{ top: i * 26 }}
          >
            <HandCardFaceArt cardId={id} />
          </div>
        )
      })}
    </div>
  )
}

function splitOrdinal(rank: number): { num: number; suffix: string } {
  const full = ordinal(rank)
  const numStr = String(rank)
  return { num: rank, suffix: full.slice(numStr.length) }
}

function PodiumStep({
  player,
  slot,
  isMe,
  tied = false,
}: {
  player: StandingPlayer
  slot: 1 | 2 | 3
  isMe: boolean
  tied?: boolean
}) {
  const isFirst = slot === 1
  const rank = player.rank ?? slot
  const { num, suffix } = splitOrdinal(rank)
  const FinishIcon = isFirst ? Trophy : Check
  const statusText = formatCardsLeft(player.count)
  const colorName = getPlayerColorName(player.color)
  const avatarLabel = formatAvatarName(player.avatar)

  const colClass =
    slot === 1
      ? tied
        ? styles.stepColTiedFirst
        : styles.stepColFirst
      : slot === 2
        ? styles.stepColSecond
        : styles.stepColThird

  const ringClass = isFirst ? styles.avatarRingFirst : styles.avatarRingSide
  const ledgeClass =
    slot === 1
      ? styles.plinthLedgeFirst
      : slot === 2
        ? styles.plinthLedgeSecond
        : styles.plinthLedgeThird
  const bodyClass =
    slot === 1
      ? tied
        ? styles.plinthBodyTiedFirst
        : styles.plinthBodyFirst
      : slot === 2
        ? styles.plinthBodySecond
        : styles.plinthBodyThird

  return (
    <li className={`${styles.stepCol} ${colClass}`}>
      <div className={styles.avatarStage}>
        {isFirst && <CrownMark className={styles.crownFloat} />}
        <div className={styles.laurelWrap}>
          {isFirst && !tied && (
            <LaurelArc side="left" className={`${styles.laurel} ${styles.laurelLeft}`} />
          )}
          <div
            className={`${styles.avatarRing} ${ringClass} ${isMe ? styles.avatarRingYou : ''}`}
            style={
              isFirst
                ? undefined
                : {
                    boxShadow: `0 0 0 2.5px color-mix(in srgb, ${player.color} 78%, var(--ink) 22%), 0 9px 18px color-mix(in srgb, var(--header-bg, var(--ink)) 22%, transparent)`,
                  }
            }
          >
            <PlayerAvatar player={player} className={styles.podiumAvatar} />
          </div>
          {isFirst && !tied && (
            <LaurelArc side="right" className={`${styles.laurel} ${styles.laurelRightPos}`} />
          )}
        </div>
      </div>

      <div className={`${styles.plinthLedge} ${ledgeClass}`} />
      <div className={`${styles.plinthBody} ${bodyClass} ${isMe ? styles.plinthBodyYou : ''}`}>
        <div className={isFirst ? styles.rankNumFirst : styles.rankNumSide}>
          <span>{num}</span>
          <small>{suffix}</small>
          {tied && <span className={styles.tieTag}>Tie</span>}
        </div>
        <div className={isFirst ? styles.plinthRuleFirst : styles.plinthRuleSide} />
        <div className={styles.podNameRow}>
          <span className={isFirst ? styles.podNameFirst : styles.podNameSide}>{player.name}</span>
          {isMe && <span className={styles.youChip}>You</span>}
        </div>
        <div className={styles.podMeta}>
          {colorName} · {avatarLabel}
        </div>
        <div
          className={`${styles.podStatus} ${isFirst ? styles.podStatusFirst : styles.podStatusSide}`}
        >
          <span className={styles.finishLabel}>
            {player.count === 0 && <FinishIcon size={12} aria-hidden="true" />}
            {statusText}
          </span>
          <PlayerTime player={player} />
        </div>
      </div>
    </li>
  )
}

function RunnerPlayerCard({ player, isMe }: { player: StandingPlayer; isMe: boolean }) {
  const rankBadge = player.rank !== null ? ordinal(player.rank) : null
  const isFirstTie = player.rank === 1

  return (
    <li
      className={`${styles.runnerPlayer} ${isMe ? styles.runnerPlayerYou : ''} ${isFirstTie ? styles.runnerPlayerFirst : ''}`}
    >
      <div className={styles.runnerAvatarWrap}>
        <PlayerAvatar
          player={player}
          className={`${styles.runnerAvatar} ${isMe ? styles.runnerAvatarYou : ''}`}
        />
        {rankBadge && (
          <span
            className={`${styles.runnerRankPip} ${isMe ? styles.runnerRankPipYou : ''} ${isFirstTie ? styles.runnerRankPipFirst : ''}`}
          >
            {rankBadge}
          </span>
        )}
      </div>

      <div className={styles.runnerInfo}>
        <div className={styles.runnerNameRow}>
          <span className={styles.runnerName}>{player.name}</span>
          {isMe && <span className={styles.youChip}>You</span>}
        </div>
        <div className={styles.runnerSub}>
          <span>{formatCardsLeft(player.count)}</span>
          {player.count > 0 && <MiniCardFan count={player.count} />}
          <PlayerTime player={player} />
        </div>
      </div>
    </li>
  )
}

function RunnerGroupBlock({ group, meId }: { group: RankGroup; meId: string }) {
  return (
    <div className={styles.runnerGroup}>
      <div className={styles.groupHeader}>
        {group.rank === 1 && <CrownMark className={styles.groupCrown} />}
        <span>{group.label}</span>
      </div>
      <ol
        className={`${styles.groupGrid} ${group.players.length === 1 ? styles.groupGridSingle : ''}`}
      >
        {group.players.map((player) => (
          <RunnerPlayerCard key={player.id} player={player} isMe={player.id === meId} />
        ))}
      </ol>
    </div>
  )
}

export function FinalStandings({
  room,
  send,
  pending,
  connected,
  peeking,
  onSetPeeking,
  onReview,
}: FinalStandingsProps) {
  const [confirmRematch, setConfirmRematch] = useState(false)
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const rematchBtnRef = useRef<HTMLButtonElement | null>(null)
  const titleId = useId()
  const confirmTitleId = useId()
  const confirmDescId = useId()

  const isHost = room.me === room.host

  useEffect(() => {
    if (!confirmRematch) return
    cancelBtnRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setConfirmRematch(false)
        rematchBtnRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [confirmRematch])

  useEffect(() => {
    if (!isHost && confirmRematch) {
      setConfirmRematch(false)
    }
  }, [isHost, confirmRematch])

  if (peeking) {
    return (
      <button type="button" className={styles.peekPill} onClick={() => onSetPeeking(false)}>
        <Trophy size={16} className={styles.peekIcon} aria-hidden="true" />
        <span>Show final standings</span>
      </button>
    )
  }

  const { podium, runnerGroups } = buildFinalStandings(room.players)
  const playerCount = room.players.length

  const pairAndSingle =
    runnerGroups.length === 2 &&
    runnerGroups[0]!.players.length === 2 &&
    runnerGroups[1]!.players.length === 1

  return (
    <div className={styles.overlay} role="dialog" aria-modal="false" aria-labelledby={titleId}>
      <div className={styles.stageDeco} aria-hidden="true">
        <div className={styles.stageHalo} />
        <div className={styles.stageRing} />
        {AMBIENT_STACKS.map((stack, i) => (
          <AmbientCardStack key={i} cards={stack.cards} className={stack.className} />
        ))}
        <Sparkle className={`${styles.spark} ${styles.sparkA}`} size={16} />
        <Sparkle className={`${styles.spark} ${styles.sparkB}`} size={13} />
        <Sparkle className={`${styles.spark} ${styles.sparkC}`} size={10} />
        <Sparkle className={`${styles.spark} ${styles.sparkD}`} size={10} />
      </div>

      <div className={styles.scroller}>
        <div className={styles.content}>
          <header className={styles.headingBlock}>
            <div className={styles.eyebrow}>
              <span className={styles.eyebrowTime}>
                <GameRuntime room={room} clockOffset={0} />
              </span>
              <span className={styles.eyebrowSep} aria-hidden="true" />
              <span>
                {playerCount} {playerCount === 1 ? 'player' : 'players'}
              </span>
            </div>
            <h2 id={titleId} className={styles.title}>
              Final standings
            </h2>
          </header>

          {podium.kind !== 'none' && (
            <section className={styles.podiumScene} aria-label="Top finishers">
              <div className={styles.podiumShadow} aria-hidden="true" />
              <ol
                className={`${styles.podiumSteps} ${
                  podium.kind === 'tied-first'
                    ? styles.podiumStepsTied
                    : podium.third
                      ? styles.podiumStepsThree
                      : podium.second
                        ? styles.podiumStepsTwo
                        : styles.podiumStepsOne
                }`}
              >
                {podium.kind === 'classic' && (
                  <>
                    <PodiumStep player={podium.first} slot={1} isMe={podium.first.id === room.me} />
                    {podium.second && (
                      <PodiumStep
                        player={podium.second}
                        slot={2}
                        isMe={podium.second.id === room.me}
                      />
                    )}
                    {podium.third && (
                      <PodiumStep
                        player={podium.third}
                        slot={3}
                        isMe={podium.third.id === room.me}
                      />
                    )}
                  </>
                )}

                {podium.kind === 'tied-first' &&
                  podium.players.map((player) => (
                    <PodiumStep
                      key={player.id}
                      player={player}
                      slot={1}
                      isMe={player.id === room.me}
                      tied
                    />
                  ))}
              </ol>
              <div className={styles.podiumBase} aria-hidden="true" />
            </section>
          )}

          {runnerGroups.length > 0 && (
            <section
              className={`${styles.runner} ${pairAndSingle ? styles.runnerPair : ''} ${
                runnerGroups.length === 2 ? styles.runnerTwoGroups : ''
              } ${podium.kind === 'none' ? styles.runnerSolo : ''}`}
              aria-label={podium.kind === 'none' ? 'Final standings list' : 'Remaining standings'}
            >
              {runnerGroups.map((group, idx) => (
                <div
                  key={group.rank ?? 'unranked'}
                  className={styles.runnerSlot}
                  style={pairAndSingle ? undefined : { flexGrow: group.players.length }}
                >
                  {idx > 0 && runnerGroups.length === 2 && (
                    <span className={styles.runnerDivider} aria-hidden="true" />
                  )}
                  <RunnerGroupBlock group={group} meId={room.me} />
                </div>
              ))}
            </section>
          )}

          {isHost && confirmRematch && (
            <div
              className={styles.confirmBox}
              role="alertdialog"
              aria-labelledby={confirmTitleId}
              aria-describedby={confirmDescId}
            >
              <div className={styles.confirmCopy}>
                <strong id={confirmTitleId} className={styles.confirmTitle}>
                  Return everyone to the lobby?
                </strong>
                <p id={confirmDescId} className={styles.confirmText}>
                  Returning clears this game’s history and Miss Review for everyone.
                </p>
              </div>
              <div className={styles.confirmActions}>
                <button
                  ref={cancelBtnRef}
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => {
                    setConfirmRematch(false)
                    rematchBtnRef.current?.focus()
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={pending || !connected}
                  onClick={() => {
                    send({ type: 'rematch' })
                    setConfirmRematch(false)
                  }}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>Return to lobby</span>
                </button>
              </div>
            </div>
          )}

          <nav className={styles.actionDock} aria-label="Post-game actions">
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => onSetPeeking(true)}
            >
              <Eye size={16} aria-hidden="true" />
              <span>View board</span>
            </button>

            <button type="button" className={styles.btnSecondary} onClick={onReview}>
              <BookOpen size={16} aria-hidden="true" />
              <span>Miss Review</span>
            </button>

            <span className={styles.dockSep} aria-hidden="true" />

            <button
              type="button"
              className={styles.btnQuietDanger}
              disabled={pending || !connected}
              onClick={() => send({ type: 'leave' })}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Leave room</span>
            </button>

            {isHost ? (
              <button
                ref={rematchBtnRef}
                type="button"
                className={styles.btnPrimary}
                disabled={pending || !connected}
                aria-expanded={confirmRematch}
                onClick={() => setConfirmRematch((open) => !open)}
              >
                <RotateCcw size={16} aria-hidden="true" />
                <span>Play again</span>
              </button>
            ) : (
              <span className={styles.waitingNote} role="status">
                Waiting for host to play again
              </span>
            )}
          </nav>
        </div>
      </div>
    </div>
  )
}
