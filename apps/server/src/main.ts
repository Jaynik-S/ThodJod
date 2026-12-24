import { server } from './server.js'
const {
  DATABASE_URL,
  DATABASE_URL_UNPOOLED,
  ORIGIN,
  ROOM_TTL_HOURS = '24',
  PORT = '3017',
  HOST = '127.0.0.1',
  NODE_ENV,
} = process.env
const production = NODE_ENV === 'production'
const serveBuild = production || process.argv.includes('--serve')
if (!DATABASE_URL || (production && !ORIGIN))
  throw new Error('Set DATABASE_URL and production ORIGIN')
const ttl = Number(ROOM_TTL_HOURS) * 3600000
if (!Number.isFinite(ttl) || ttl <= 0) throw new Error('Invalid ROOM_TTL_HOURS')
const { app, close } = await server({
  url: DATABASE_URL,
  migrationUrl: DATABASE_URL_UNPOOLED,
  origin: new URL(ORIGIN || (serveBuild ? 'http://localhost:' + PORT : 'http://localhost:5173'))
    .origin,
  ttl,
  staticFiles: serveBuild,
})
const address = await app.listen({ host: HOST, port: Number(PORT) })
console.log('ThodJod listening at ' + address)
process.once('SIGTERM', close)
process.once('SIGINT', close)
