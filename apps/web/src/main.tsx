import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { io, type Socket } from 'socket.io-client'
import {
  entrySchema,
  type Action,
  type Entry,
  type RoomView,
  type ServerEvents,
  type ClientEvents,
} from '@thodjod/shared'
import { Shell } from './shell/Shell'

const socket: Socket<ServerEvents, ClientEvents> = io({
  autoConnect: false,
  transports: ['websocket'],
})
const key = 'thodjod.seat'
async function review(player: string) {
  if (!socket.connected) throw new Error('Offline')
  return socket.timeout(60000).emitWithAck('review', player)
}
const reservation = (code: string) => key + '.' + code
function savedSeat(storageKey = key) {
  try {
    const parsed = entrySchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
    if (parsed.success && parsed.data.type === 'resume') return parsed.data
  } catch {
    /* Storage unavailable */
  }
}

function App() {
  const [room, setRoom] = useState<RoomView | null>(null)
  const [connected, setConnected] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clockOffset, setOffset] = useState(0)
  function clear() {
    setRoom(null)
    setPending(false)
    try {
      localStorage.removeItem(key)
    } catch {
      /* No durable browser storage */
    }
  }
  function recover() {
    setError('Connection interrupted. Restoring the table…')
    socket.disconnect().connect()
  }
  async function enter(request: Entry) {
    if (!socket.connected) return
    if (request.type === 'join') request = savedSeat(reservation(request.code)) ?? request
    setPending(true)
    setError(null)
    try {
      const result = await socket.timeout(10000).emitWithAck('enter', request)
      if (!result.ok) {
        if (request.type === 'resume' && result.expired) {
          clear()
          localStorage.removeItem(reservation(request.code))
        }
        setError(result.error)
      } else if (result.token || request.type === 'resume') {
        try {
          localStorage.setItem(
            key,
            JSON.stringify(
              request.type === 'resume'
                ? request
                : { type: 'resume', code: result.code, token: result.token },
            ),
          )
          if (result.code) localStorage.removeItem(reservation(result.code))
        } catch {
          setError('Browser storage unavailable. Rejoining after closing may fail.')
        }
      }
    } catch {
      if (socket.connected) recover()
    } finally {
      setPending(false)
    }
  }
  useEffect(() => {
    socket.on('connect', () => {
      setConnected(true)
      const seat = savedSeat()
      if (seat) void enter(seat)
    })
    socket.on('disconnect', () => setConnected(false))
    socket.on('state', (value) => {
      setRoom(value)
      setOffset(value.now - Date.now())
    })
    socket.on('out', (reason) => {
      clear()
      setError(reason)
    })
    socket.connect()
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [])
  async function send(action: Action) {
    if (!room || pending || !socket.connected) return
    setPending(true)
    setError(null)
    try {
      const result = await socket
        .timeout(10000)
        .emitWithAck('command', { action, version: room.version, id: crypto.randomUUID() })
      if (!result.ok) setError(result.error)
      else if (action.type === 'leave') {
        const seat = savedSeat()
        if (room.game?.active && seat?.code === room.code) {
          localStorage.setItem(reservation(room.code), JSON.stringify(seat))
        }
        clear()
      }
    } catch {
      if (socket.connected) recover()
    } finally {
      setPending(false)
    }
  }
  return (
    <Shell
      {...{ room, enter, send, review, pending, connected, error, clockOffset }}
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
