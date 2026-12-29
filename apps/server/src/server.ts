import Fastify from 'fastify'
import helmet from '@fastify/helmet'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
import { Server } from 'socket.io'
import {
  commandSchema,
  entrySchema,
  type ClientEvents,
  type ServerEvents,
  type Result,
} from '@thodjod/shared'
import { Tables, type Peer } from './tables.js'
import { Refused } from './room.js'
import { store } from './store.js'
import { Reviews } from './reviews.js'

export async function server(config: {
  url: string
  migrationUrl?: string
  origin: string
  ttl?: number
  staticFiles?: boolean
}) {
  const app = Fastify({ logger: false })
  const db = store(config.url)
  const tables = new Tables(db, config.ttl)
  const reviews = new Reviews()
  if (config.migrationUrl && config.migrationUrl !== config.url) {
    const migrator = store(config.migrationUrl)
    try {
      await migrator.migrate()
    } finally {
      await migrator.close()
    }
  } else {
    await db.migrate()
  }
  await tables.restore()
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        upgradeInsecureRequests: null,
      },
    },
  })
  app.get('/healthz', async (_, res) => {
    try {
      await db.health()
      return { ok: true }
    } catch {
      return res.code(503).send({ ok: false })
    }
  })
  if (config.staticFiles) {
    const root = 'apps/web/dist/'
    // Register only the files emitted by this build. Requests never supply a disk path.
    const types: Record<string, string> = {
      '.html': 'text/html; charset=utf-8',
      '.svg': 'image/svg+xml; charset=utf-8',
      '.mp3': 'audio/mpeg',
      '.js': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
    }
    const assets = (await readdir(root + 'assets')).filter((file) => /\.(js|css|mp3)$/.test(file))
    for (const file of [
      'index.html',
      'fault-line.svg',
      ...assets.map((name) => 'assets/' + name),
    ]) {
      const body = await readFile(root + file)
      const mime = types[extname(file)]
      app.get(file === 'index.html' ? '/' : '/' + file, (_, res) =>
        res
          .header(
            'Cache-Control',
            file.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
          )
          .type(mime)
          .send(body),
      )
    }
  }
  const io = new Server<ClientEvents, ServerEvents>(app.server, {
    serveClient: false,
    maxHttpBufferSize: 4096,
    transports: ['websocket'],
    allowRequest: (req, done) => done(null, req.headers.origin === config.origin),
  })
  let closing = false
  function fatal() {
    // A failed write may have committed remotely. Recover from durable state
    // before accepting more commands, including disconnect transitions.
    if (closing) return
    console.error('Persistence or invariant failure. Restart required.')
    process.exitCode = 1
    void close()
  }
  const interval = setInterval(() => {
    void tables.sweep().catch(fatal)
  }, 250)
  io.on('connection', (socket) => {
    const peer: Peer = {
      live: () => socket.connected,
      state: (value) => socket.emit('state', value),
      out: (reason) => socket.emit('out', reason),
    }
    let busy = false,
      windowStart = Date.now(),
      requests = 0,
      entries = 0
    function overLimit(enter = false) {
      if (Date.now() - windowStart >= 10000) {
        windowStart = Date.now()
        requests = entries = 0
      }
      return ++requests > 100 || (enter && ++entries > 8)
    }
    async function handle(reply: (r: Result) => void, enter: boolean, task: () => Promise<Result>) {
      if (typeof reply !== 'function' || closing) return
      if (overLimit(enter)) return reply({ ok: false, error: 'Slow down and retry in a moment.' })
      if (busy) return reply({ ok: false, error: 'Wait for the previous action.' })
      busy = true
      try {
        reply(await task())
      } catch (e) {
        if (e instanceof Refused) reply({ ok: false, error: e.message, expired: enter })
        else {
          reply({ ok: false, error: 'Table unavailable.' })
          fatal()
        }
      } finally {
        busy = false
        if (!socket.connected && !closing) void tables.disconnect(peer).catch(fatal)
      }
    }
    // Independent of the command queue and its fatal persistence handler.
    socket.on('replay', (turn, reply) => {
      if (typeof reply !== 'function' || closing) return
      reply(!overLimit() && Number.isSafeInteger(turn) ? tables.replay(peer, turn) : null)
    })
    socket.on('review', async (player, reply) => {
      if (typeof reply !== 'function' || closing) return
      if (overLimit() || typeof player !== 'string')
        return reply({ ok: false, error: 'Review unavailable.' })
      try {
        const { draws, from } = tables.review(peer, player)
        const turns = await reviews.analyze(draws)
        tables.review(peer, player)
        reply({ ok: true, turns, from })
      } catch (e) {
        reply({
          ok: false,
          error: e instanceof Refused ? e.message : 'Analysis unavailable. Please retry.',
        })
      }
    })
    socket.on('enter', (data, reply) =>
      handle(reply, true, async () => {
        const result = entrySchema.safeParse(data)
        if (!result.success) return { ok: false, error: 'Check your name and five-character code.' }
        return { ok: true, ...(await tables.enter(peer, result.data)) }
      }),
    )
    socket.on('command', (data, reply) =>
      handle(reply, false, async () => {
        const result = commandSchema.safeParse(data)
        if (!result.success) return { ok: false, error: 'Invalid action.' }
        await tables.command(peer, result.data)
        return { ok: true }
      }),
    )
    socket.on('disconnect', () => {
      if (!busy && !closing) void tables.disconnect(peer).catch(fatal)
    })
  })
  async function close() {
    if (closing) return
    closing = true
    clearInterval(interval)
    await io.close()
    await reviews.close()
    await tables.drain()
    await app.close()
    await db.close()
  }
  return { app, close }
}
