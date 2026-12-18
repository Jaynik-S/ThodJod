import { store } from './store.js'
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL')
const db = store(process.env.DATABASE_URL)
try {
  await db.migrate()
} finally {
  await db.close()
}
