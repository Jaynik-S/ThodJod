import { store } from './store.js'
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!url) throw new Error('Set DATABASE_URL')
const db = store(url)
try {
  await db.migrate()
} finally {
  await db.close()
}
