/**
 * Banco das páginas (Cloudflare D1), separado do Firestore: as visitas não gastam a cota da agenda.
 * Guarda só o que é público. Cada espaço tem uma página, e cada endereço, um espaço.
 */
import { UserError } from '../cobranca/erro.mjs'

const TABLE = `CREATE TABLE IF NOT EXISTS pages (
  slug TEXT PRIMARY KEY,
  space TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  photo TEXT,
  online INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`

/** Horários livres de cada espaço: só dia e hora, nunca nome de ninguém. */
const TIMES_TABLE = `CREATE TABLE IF NOT EXISTS free_times (
  space TEXT PRIMARY KEY,
  times TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)`

/**
 * Conexão de cada espaço com o Google Agenda. O acesso (refresh) fica cifrado: sem a GOOGLE_TOKEN_KEY,
 * quem ler o banco não usa. pending guarda a autorização até o app confirmar, por poucos minutos.
 */
const GOOGLE_TABLE = `CREATE TABLE IF NOT EXISTS google_links (
  space TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  refresh TEXT NOT NULL,
  calendar TEXT NOT NULL,
  calendar_name TEXT NOT NULL,
  show TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)`
const GOOGLE_PENDING_TABLE = `CREATE TABLE IF NOT EXISTS google_pending (
  id TEXT PRIMARY KEY,
  space TEXT NOT NULL,
  email TEXT NOT NULL,
  refresh TEXT NOT NULL,
  created_at INTEGER NOT NULL
)`

/**
 * Coluna que chegou depois da tabela. Na primeira vez cria; nas outras o banco responde que
 * já existe, e segue. Assim nenhuma mudança precisa ser feita à mão no D1.
 */
async function addColumn(db, table, column) {
  try {
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column}`).run()
  } catch (err) {
    if (!/duplicate column/i.test(String(err?.message ?? err))) throw err
  }
}

/** Uma vez a cada vez que o servidor liga. É o que dispensa criar as tabelas à mão. */
const ready = new WeakMap()
async function open(db) {
  if (!ready.has(db)) {
    ready.set(db, (async () => {
      await db.prepare(TABLE).run()
      await db.prepare(TIMES_TABLE).run()
      await db.prepare(GOOGLE_TABLE).run()
      await addColumn(db, 'google_links', 'reminder INTEGER')
      await db.prepare(GOOGLE_PENDING_TABLE).run()
    })().catch(err => { ready.delete(db); throw err }))
  }
  await ready.get(db)
  return db
}

const toPage = row => row && { ...JSON.parse(row.content), slug: row.slug, online: row.online === 1, updatedAt: row.updated_at }

/** Página no ar, sem a foto. Lê uma linha só. */
export async function publicPage(db, slug) {
  const row = await (await open(db))
    .prepare('SELECT slug, space, content, online, updated_at, photo IS NOT NULL AS has_photo FROM pages WHERE slug = ? AND online = 1').bind(slug).first()
  return row && { ...toPage(row), space: row.space, hasPhoto: row.has_photo === 1 }
}

/** Endereço e data de cada página no ar que pode aparecer na busca, para o mapa das páginas. */
export async function searchablePages(db) {
  const { results } = await (await open(db))
    .prepare("SELECT slug, updated_at FROM pages WHERE online = 1 AND coalesce(json_extract(content, '$.hideFromSearch'), 0) = 0 ORDER BY slug")
    .all()
  return results.map(row => ({ slug: row.slug, updatedAt: row.updated_at }))
}

export async function publicPhoto(db, slug) {
  return (await (await open(db)).prepare('SELECT photo FROM pages WHERE slug = ? AND online = 1').bind(slug).first())?.photo ?? null
}

/** Página de um espaço, no ar ou não, com a foto. */
export async function pageOfSpace(db, space) {
  const row = await (await open(db)).prepare('SELECT * FROM pages WHERE space = ?').bind(space).first()
  return row && { ...toPage(row), photo: row.photo }
}

/** Grava e põe no ar. photo: undefined mantém a atual, e null tira. */
export async function publish(db, space, { slug, ...content }, photo, now) {
  try {
    await (await open(db)).prepare(`INSERT INTO pages (slug, space, content, photo, online, updated_at) VALUES (?1, ?2, ?3, ?4, 1, ?5)
      ON CONFLICT (space) DO UPDATE SET slug = ?1, content = ?3, photo = CASE WHEN ?6 = 1 THEN photo ELSE ?4 END, online = 1, updated_at = ?5`)
      .bind(slug, space, JSON.stringify(content), photo ?? null, now, photo === undefined ? 1 : 0).run()
  } catch (err) {
    // O banco não deixa dois espaços com o mesmo endereço, mesmo que publiquem juntos
    if (/UNIQUE constraint failed: pages\.slug/.test(err.message)) throw new UserError(409, 'Esse endereço já está em uso. Escolha outro.')
    throw err
  }
}

/** Tira do ar sem apagar: o endereço continua reservado para o espaço. */
export async function takeOffline(db, space) {
  await (await open(db)).prepare('UPDATE pages SET online = 0 WHERE space = ?').bind(space).run()
}

/** Troca os horários livres do espaço pela lista nova. */
export async function saveTimes(db, space, times, now) {
  await (await open(db)).prepare(`INSERT INTO free_times (space, times, updated_at) VALUES (?1, ?2, ?3)
    ON CONFLICT (space) DO UPDATE SET times = ?2, updated_at = ?3`).bind(space, JSON.stringify(times), now).run()
}

export async function timesOf(db, space) {
  const row = await (await open(db)).prepare('SELECT times FROM free_times WHERE space = ?').bind(space).first()
  return row ? JSON.parse(row.times) : []
}

export async function savePendingGoogle(db, { id, space, email, refresh, createdAt }) {
  const opened = await open(db)
  // Aproveita para apagar as que passaram de um dia
  await opened.prepare('DELETE FROM google_pending WHERE created_at < ?').bind(createdAt - 86_400_000).run()
  await opened.prepare('INSERT INTO google_pending (id, space, email, refresh, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, space, email, refresh, createdAt).run()
}

/** Tira a autorização pendente (vale uma vez só). null se não existe ou é de antes de `since`. */
export async function takePendingGoogle(db, id, since) {
  const opened = await open(db)
  const row = await opened.prepare('SELECT * FROM google_pending WHERE id = ?').bind(id).first()
  if (!row) return null
  await opened.prepare('DELETE FROM google_pending WHERE id = ?').bind(id).run()
  return row.created_at >= since ? { space: row.space, email: row.email, refresh: row.refresh } : null
}

export async function googleLinkOf(db, space) {
  const row = await (await open(db)).prepare('SELECT * FROM google_links WHERE space = ?').bind(space).first()
  return row && {
    email: row.email, refresh: row.refresh, calendar: row.calendar, calendarName: row.calendar_name, show: row.show,
    reminder: row.reminder ?? null,
  }
}

/** reminder: minutos antes do atendimento para o Google avisar; null deixa o padrão da agenda. */
export async function saveGoogleLink(db, space, { email, refresh, calendar, calendarName, show, reminder = null }) {
  await (await open(db)).prepare(`INSERT INTO google_links (space, email, refresh, calendar, calendar_name, show, reminder, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (space) DO UPDATE SET
    email = ?2, refresh = ?3, calendar = ?4, calendar_name = ?5, show = ?6, reminder = ?7, updated_at = ?8`)
    .bind(space, email, refresh, calendar, calendarName, show, reminder, Date.now()).run()
}

export async function deleteGoogleLink(db, space) {
  await (await open(db)).prepare('DELETE FROM google_links WHERE space = ?').bind(space).run()
}
