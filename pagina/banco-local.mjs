/** O banco D1 imitado com o SQLite do Node, para os testes. Não vai para a Cloudflare. */
import { DatabaseSync } from 'node:sqlite'

export function localDb() {
  const sqlite = new DatabaseSync(':memory:')
  const statement = (sql, values = []) => ({
    bind: (...args) => statement(sql, args),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    run: async () => sqlite.prepare(sql).run(...values),
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
  })
  return { prepare: sql => statement(sql) }
}
