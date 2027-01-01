import './global.css'
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, WifiOff, X } from 'lucide-react'
import type { Action, Entry, RoomView } from '@thodjod/shared'
import { FinalStandings } from './FinalStandings'
import { HowToPlayDialog, MenuDrawer, PlacementToast } from './Dialogs'
import { HistoryDialog } from './HistoryDialog'
import type { LoadReplay } from './HistoryReplay'
import { Table } from '../table/Table'
import { readHandDisplay, saveHandDisplay } from '../table/handDisplays'
import { MissReview, type LoadReview } from './MissReview'
import { EntryView } from './EntryView'
import { GameHeader } from './GameHeader'
import { LobbyView } from './LobbyView'
import { useGameSounds } from '../sound/useGameSounds'
import styles from './Shell.module.css'

type ActiveDialog = null | 'history' | 'menu' | 'rules' | 'review'

type PlacementNotice = {
  player: RoomView['players'][number]
  rank: number
  isMe: boolean
  remainingCount: number
}

export function Shell({
  room,
  invite,
  enter,
  send,
  review,
  replay,
  pending,
  connected,
  error,
  dismiss,
  clockOffset,
}: {
  room: RoomView | null
  invite: string | null
  enter: (request: Entry) => void
  send: (action: Action) => void
  review: LoadReview
  replay: LoadReplay
  pending: boolean
  connected: boolean
  error: string | null
  dismiss: () => void
  clockOffset: number
}) {
  const [dialog, setDialog] = useState<ActiveDialog>(null)
  const [handDisplay, setHandDisplay] = useState(readHandDisplay)
  const [peekingBoard, setPeekingBoard] = useState(false)
  const [placement, setPlacement] = useState<PlacementNotice | null>(null)
  useGameSounds(room, clockOffset, peekingBoard || dialog === 'review' || dialog === 'history')

  const [location, setLocation] = useState<{ cards: number[]; message: string } | null>(null)
  useEffect(() => {
    if (!location) return
    const timer = window.setTimeout(() => setLocation(null), 3500)
    return () => window.clearTimeout(timer)
  }, [location])
  const inGame = Boolean(room?.game)
  const [lobbyCode, setLobbyCode] = useState<string>()
  useEffect(() => {
    setLocation(null)
    // The host can return the whole table to the lobby during a review.
    if (!inGame) {
      setDialog(null)
      setLobbyCode(room?.code)
    }
  }, [room?.code, inGame])
  function locate(cards: number[], message: string) {
    setDialog(null)
    if (room?.game?.active === null) setPeekingBoard(true)
    setLocation({ cards, message })
  }

  const rankTrackerRef = useRef<{
    roomCode: string | null
    inActiveGame: boolean
    ranks: Map<string, number | null>
  }>({
    roomCode: null,
    inActiveGame: false,
    ranks: new Map(),
  })

  // Close dialogs with Escape
  useEffect(() => {
    if (!dialog) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setDialog(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialog])

  // Close room-scoped drawers when leaving a room
  useEffect(() => {
    if (!room && dialog !== 'rules') {
      setDialog(null)
    }
  }, [room, dialog])

  // Reset board peek when game restarts or room changes
  const gameEnded = room !== null && room.game !== null && room.game.active === null
  useEffect(() => {
    if (!gameEnded) {
      setPeekingBoard(false)
    }
  }, [gameEnded, room?.code])

  // Detect newly finished players midgame for brief placement popup
  useEffect(() => {
    const tracker = rankTrackerRef.current

    if (!room || !room.game) {
      tracker.roomCode = room?.code ?? null
      tracker.inActiveGame = false
      tracker.ranks = new Map()
      setPlacement(null)
      return
    }

    const activeGame = room.game.active !== null
    const sameActiveSession = tracker.roomCode === room.code && tracker.inActiveGame

    if (!activeGame) {
      tracker.roomCode = room.code
      tracker.inActiveGame = false
      tracker.ranks = new Map(room.players.map((p) => [p.id, p.rank]))
      setPlacement(null)
      return
    }

    if (sameActiveSession) {
      const newlyRanked = room.players
        .filter((player) => player.rank !== null && tracker.ranks.get(player.id) === null)
        .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))

      const latest = newlyRanked[newlyRanked.length - 1]
      if (latest && latest.rank !== null) {
        const remainingCount = room.players.filter((player) => player.rank === null).length
        setPlacement({
          player: latest,
          rank: latest.rank,
          isMe: latest.id === room.me,
          remainingCount,
        })
      }
    }

    tracker.roomCode = room.code
    tracker.inActiveGame = true
    tracker.ranks = new Map(room.players.map((p) => [p.id, p.rank]))
  }, [room])

  // Auto-dismiss brief placement popup
  useEffect(() => {
    if (!placement) return
    const timer = window.setTimeout(() => setPlacement(null), 3600)
    return () => window.clearTimeout(timer)
  }, [placement])

  if (!room) {
    return (
      <>
        <EntryView
          key={invite ?? 'home'}
          invite={invite}
          enter={enter}
          pending={pending}
          connected={connected}
          error={error}
          dismiss={dismiss}
          onOpenRules={() => setDialog('rules')}
        />
        {dialog === 'rules' && <HowToPlayDialog onClose={() => setDialog(null)} />}
      </>
    )
  }

  const isHost = room.me === room.host

  if (!room.game) {
    return (
      <>
        <LobbyView
          room={room}
          isHost={isHost}
          send={send}
          pending={pending}
          connected={connected}
          error={error}
          dismiss={dismiss}
          onOpenHistory={() => setDialog('history')}
          onOpenMenu={() => setDialog('menu')}
          onOpenRules={() => setDialog('rules')}
        />
        {dialog === 'history' && (
          <HistoryDialog room={room} onLocate={locate} onClose={() => setDialog(null)} />
        )}
        {dialog === 'menu' && (
          <MenuDrawer
            room={room}
            isHost={isHost}
            send={send}
            pending={pending}
            connected={connected}
            onClose={() => setDialog(null)}
            onOpenRules={() => setDialog('rules')}
          />
        )}
        {dialog === 'rules' && <HowToPlayDialog onClose={() => setDialog(null)} />}
      </>
    )
  }

  const canReview = gameEnded || room.game.hand.length === 0
  const openReview = () => setDialog('review')
  return (
    <div className={styles.gameShell}>
      <GameHeader
        handDisplay={handDisplay}
        onHandDisplay={(display) => {
          setHandDisplay(display)
          saveHandDisplay(display)
        }}
        recommendFullscreen={lobbyCode === room.code && !gameEnded}
        clockOffset={clockOffset}
        onReview={canReview && !gameEnded ? openReview : undefined}
        room={room}
        isHost={isHost}
        onOpenHistory={() => setDialog('history')}
        onOpenMenu={() => setDialog('menu')}
      />

      <div className={styles.stage}>
        {pending && <div className={styles.pendingBar} aria-hidden="true" />}

        {(!connected || error) && (
          <div className={styles.bannerOverlay}>
            {!connected && (
              <div className={styles.statusToast} role="status">
                <WifiOff size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span className={styles.toastText}>Reconnecting to room {room.code}…</span>
              </div>
            )}
            {error && (
              <div className={styles.errorToast} role="alert">
                <AlertCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span className={styles.toastText}>{error}</span>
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
          </div>
        )}

        <Table
          handDisplay={handDisplay}
          room={room}
          connected={connected}
          send={send}
          pending={pending || !connected}
          clockOffset={clockOffset}
          location={location}
        />

        {placement && !gameEnded && (
          <PlacementToast
            player={placement.player}
            rank={placement.rank}
            isMe={placement.isMe}
            remainingCount={placement.remainingCount}
            onDismiss={() => setPlacement(null)}
          />
        )}

        {gameEnded && (
          <FinalStandings
            onReview={openReview}
            room={room}
            send={send}
            pending={pending}
            connected={connected}
            peeking={peekingBoard}
            onSetPeeking={setPeekingBoard}
          />
        )}
      </div>

      {dialog === 'review' && canReview && (
        <MissReview key={room.me} room={room} load={review} onClose={() => setDialog(null)} />
      )}
      {dialog === 'history' && (
        <HistoryDialog
          room={room}
          onLocate={locate}
          onClose={() => setDialog(null)}
          replay={replay}
          clockOffset={clockOffset}
        />
      )}
      {dialog === 'menu' && (
        <MenuDrawer
          room={room}
          isHost={isHost}
          send={send}
          pending={pending}
          connected={connected}
          onClose={() => setDialog(null)}
          onOpenRules={() => setDialog('rules')}
        />
      )}
      {dialog === 'rules' && <HowToPlayDialog onClose={() => setDialog(null)} />}
    </div>
  )
}
