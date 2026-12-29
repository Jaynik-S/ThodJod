import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { io, type Socket } from 'socket.io-client'
import {
  type Action,
  type Entry,
  type RoomView,
  type ServerEvents,
  type ClientEvents,
} from '@thodjod/shared'
import { Shell } from './shell/Shell'
import { applyTheme, readSavedTheme } from './shell/themes'
import { installAudioUnlock, playSound } from './sound/audio'
import { inviteCode, releaseSeat, rememberSeat, roomLink, savedSeat, type Seat } from './roomLinks'

applyTheme(readSavedTheme())
installAudioUnlock()

const GAMEPLAY_ACTIONS = new Set<Action['type']>([
  'move',
  'moveGroups',
  'play',
  'meld',
  'draw',
  'undo',
  'reset',
  'extend',
])

const socket: Socket<ServerEvents, ClientEvents> = io({
  autoConnect: false,
  transports: ['websocket'],
})
async function review(player: string) {
  if (!socket.connected) throw new Error('Offline')
  return socket.timeout(60000).emitWithAck('review', player)
}

function App() {
  const [invite, setInvite] = useState(() => inviteCode(location.search))
  // A second tab can join another room while this one reconnects.
  const seat = useRef<Seat | undefined>(undefined)
  const [room, setRoom] = useState<RoomView | null>(null)
  const [connected, setConnected] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clockOffset, setOffset] = useState(0)
  function clear(reserve = false) {
    if (seat.current) releaseSeat(seat.current, reserve)
    seat.current = undefined
    setRoom(null)
    setPending(false)
    setInvite(null)
    history.replaceState(null, '', location.pathname)
  }
  function recover() {
    setError('Connection interrupted. Restoring the table…')
    socket.disconnect().connect()
  }
  async function enter(request: Entry) {
    if (!socket.connected) return
    const connection = socket.id
    if (request.type === 'join') request = savedSeat(request.code) ?? request
    setPending(true)
    setError(null)
    try {
      const result = await socket.timeout(10000).emitWithAck('enter', request)
      if (socket.id !== connection) return
      if (!result.ok) {
        if (request.type === 'resume' && result.expired) {
          releaseSeat(request)
          seat.current = undefined
          setRoom(null)
          setInvite(request.code)
        }
        setError(result.error)
      } else if (request.type === 'resume' || (result.code && result.token)) {
        const current: Seat =
          request.type === 'resume'
            ? request
            : { type: 'resume', code: result.code!, token: result.token! }
        seat.current = current
        const url = roomLink(current.code)
        if (request.type !== 'resume' && inviteCode(location.search) === null) {
          history.pushState(null, '', url)
        } else history.replaceState(null, '', url)
        try {
          rememberSeat(current)
        } catch {
          setError('Browser storage unavailable. Rejoining after closing may fail.')
        }
      }
    } catch {
      if (socket.id === connection) recover()
    } finally {
      if (socket.id === connection) setPending(false)
    }
  }
  useEffect(() => {
    seat.current = savedSeat(invite)
    let activeGame = false
    function navigate() {
      const code = inviteCode(location.search)
      socket.disconnect()
      activeGame = false
      seat.current = code ? savedSeat(code) : undefined
      setInvite(code)
      setRoom(null)
      setError(null)
      socket.connect()
    }
    window.addEventListener('popstate', navigate)
    socket.on('connect', () => {
      setConnected(true)
      if (seat.current) void enter(seat.current)
    })
    socket.on('disconnect', () => {
      setConnected(false)
      setPending(false)
    })
    socket.on('state', (value) => {
      activeGame = Boolean(value.game?.active)
      setRoom(value)
      setOffset(value.now - Date.now())
    })
    socket.on('out', (reason) => {
      // A leave in another tab also releases this connection. Both tabs must
      // preserve the same reservation while the game is still in progress.
      clear(activeGame)
      setError(reason)
    })
    socket.connect()
    return () => {
      window.removeEventListener('popstate', navigate)
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [])
  async function send(action: Action) {
    if (!room || pending || !socket.connected) return
    const connection = socket.id
    setPending(true)
    setError(null)
    try {
      const result = await socket
        .timeout(10000)
        .emitWithAck('command', { action, version: room.version, id: crypto.randomUUID() })
      if (socket.id !== connection) return
      if (!result.ok) {
        if (GAMEPLAY_ACTIONS.has(action.type)) playSound('invalid')
        setError(result.error)
      } else if (action.type === 'leave') clear(Boolean(room.game?.active))
    } catch {
      if (socket.id === connection) recover()
    } finally {
      if (socket.id === connection) setPending(false)
    }
  }
  return (
    <Shell
      {...{ room, invite, enter, send, review, pending, connected, error, clockOffset }}
      dismiss={() => setError(null)}
      replay={replay}
    />
  )
}
async function replay(turn: number) {
  if (!socket.connected) throw new Error('Offline')
  return socket.timeout(10000).emitWithAck('replay', turn)
}
createRoot(document.getElementById('root')!).render(<App />)
