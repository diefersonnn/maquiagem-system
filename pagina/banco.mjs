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
 * Pedidos de horário feitos pela página. Ficam até a profissional responder no app, ou 30 dias.
 * ip guarda só um resumo (hash) do endereço de internet, para limitar pedidos por aparelho.
 */
const BOOKING_TABLE = `CREATE TABLE IF NOT EXISTS booking_requests (
  id TEXT PRIMARY KEY,
  space TEXT NOT NULL,
  at TEXT NOT NULL,
  service_id TEXT NOT NULL,
  service_name TEXT NOT NULL,
  price REAL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  note TEXT NOT NULL,
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL
)`

/** Uma vez a cada vez que o servidor liga. É o que dispensa criar as tabelas à mão. */
const ready = new WeakMap()
async function open(db) {
  if (!ready.has(db)) {
    ready.set(db, (async () => {
      await db.prepare(TABLE).run()
      await db.prepare(TIMES_TABLE).run()
      await db.prepare(GOOGLE_TABLE).run()
      await db.prepare(GOOGLE_PENDING_TABLE).run()
      await db.prepare(BOOKING_TABLE).run()
      await db.prepare('CREATE INDEX IF NOT EXISTS booking_space ON booking_requests (space)').run()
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
  return row && { email: row.email, refresh: row.refresh, calendar: row.calendar, calendarName: row.calendar_name, show: row.show }
}

export async function saveGoogleLink(db, space, { email, refresh, calendar, calendarName, show }) {
  await (await open(db)).prepare(`INSERT INTO google_links (space, email, refresh, calendar, calendar_name, show, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (space) DO UPDATE SET
    email = ?2, refresh = ?3, calendar = ?4, calendar_name = ?5, show = ?6, updated_at = ?7`)
    .bind(space, email, refresh, calendar, calendarName, show, Date.now()).run()
}

export async function deleteGoogleLink(db, space) {
  await (await open(db)).prepare('DELETE FROM google_links WHERE space = ?').bind(space).run()
}

// ─── Pedidos de horário ──────────────────────────────────────────────────────

const toRequest = row => ({
  id: row.id, at: row.at, serviceId: row.service_id, serviceName: row.service_name, price: row.price ?? null,
  name: row.name, phone: row.phone, note: row.note, createdAt: row.created_at,
})

/** Apaga os pedidos sem resposta há mais de keepMs. */
export async function purgeRequests(db, before) {
  await (await open(db)).prepare('DELETE FROM booking_requests WHERE created_at < ?').bind(before).run()
}

export async function requestsOf(db, space) {
  const { results } = await (await open(db)).prepare('SELECT * FROM booking_requests WHERE space = ? ORDER BY at, created_at').bind(space).all()
  return results.map(toRequest)
}

/** Horários que já têm pedido esperando: saem da página até a profissional responder. */
export async function requestedTimes(db, space) {
  const { results } = await (await open(db)).prepare('SELECT DISTINCT at FROM booking_requests WHERE space = ?').bind(space).all()
  return results.map(r => r.at)
}

export async function countRequests(db, { space, ip, since }) {
  const opened = await open(db)
  const pending = await opened.prepare('SELECT COUNT(*) AS n FROM booking_requests WHERE space = ?').bind(space).first()
  const recent = await opened.prepare('SELECT COUNT(*) AS n FROM booking_requests WHERE ip = ? AND created_at >= ?').bind(ip, since).first()
  return { pending: pending?.n ?? 0, fromIp: recent?.n ?? 0 }
}

export async function saveRequest(db, space, request, ip) {
  await (await open(db)).prepare(`INSERT INTO booking_requests (id, space, at, service_id, service_name, price, name, phone, note, ip, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(request.id, space, request.at, request.serviceId, request.serviceName, request.price, request.name, request.phone, request.note, ip, request.createdAt).run()
}

/** Apaga um pedido respondido. Só o do próprio espaço. */
export async function deleteRequest(db, space, id) {
  await (await open(db)).prepare('DELETE FROM booking_requests WHERE id = ? AND space = ?').bind(id, space).run()
}
