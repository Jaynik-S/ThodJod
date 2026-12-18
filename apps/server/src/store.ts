import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { pgTable, text, integer, jsonb } from 'drizzle-orm/pg-core'
import { and, eq } from 'drizzle-orm'
import type { Room } from './room.js'

const rooms = pgTable('rooms', {
  code: text().primaryKey(),
  version: integer().notNull(),
  state: jsonb().$type<Room>().notNull(),
})
export function store(url: string) {
  const pool = new Pool({
    connectionString: url,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  })
  pool.on('error', () => console.error('Database connection lost'))
  const db = drizzle(pool)
  return {
    migrate: async () => {
      const { rows } = await pool.query<{ schema: string }>('select current_schema() as schema')
      await migrate(db, {
        migrationsFolder: 'apps/server/drizzle',
        migrationsSchema: rows[0].schema === 'public' ? 'drizzle' : rows[0].schema,
      })
    },
    close: () => pool.end(),
    health: () => pool.query('SELECT 1'),
    load: async () => (await db.select({ state: rooms.state }).from(rooms)).map((row) => row.state),
    async save(state: Room) {
      const { code, version } = state
      const previous = and(eq(rooms.code, code), eq(rooms.version, version - 1))
      const result =
        version === 1
          ? await db.insert(rooms).values({ code, version, state })
          : state.players.length
            ? await db.update(rooms).set({ version, state }).where(previous)
            : await db.delete(rooms).where(previous)
      if (result.rowCount !== 1) throw new Error('Room version conflict')
    },
  }
}
export type Store = ReturnType<typeof store>
