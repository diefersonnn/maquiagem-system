/**
 * Banco das páginas (Cloudflare D1), separado do Firestore: as visitas não gastam a cota da agenda.
 * Guarda só o que é público. Cada espaço tem uma página, e cada endereço, um espaço.
 */
import { UserError } from '../cobranca/erro.mjs'
import { NOTICE_MAX_DEVICES } from '../frontend/src/lib/domain/notices.ts'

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

/**
 * Avisos no celular: um aparelho por linha (o endereço que o navegador deu), e a contagem de clientes
 * sem confirmar em cada dia, só números. reminded guarda o dia do último aviso das 9h.
 */
const DEVICES_TABLE = `CREATE TABLE IF NOT EXISTS push_devices (
  endpoint TEXT PRIMARY KEY,
  space TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  reminded TEXT
)`
const COUNTS_TABLE = `CREATE TABLE IF NOT EXISTS notice_counts (
  space TEXT PRIMARY KEY,
  counts TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)`
/** A chave do servidor para os avisos: uma linha só. */
const PUSH_KEYS_TABLE = `CREATE TABLE IF NOT EXISTS push_keys (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  public_key TEXT NOT NULL,
  private_jwk TEXT NOT NULL
)`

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
      await db.prepare(BOOKING_TABLE).run()
      await db.prepare('CREATE INDEX IF NOT EXISTS booking_space ON booking_requests (space)').run()
      await db.prepare(DEVICES_TABLE).run()
      await db.prepare('CREATE INDEX IF NOT EXISTS push_space ON push_devices (space)').run()
      await db.prepare(COUNTS_TABLE).run()
      await db.prepare(PUSH_KEYS_TABLE).run()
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

/** Inscreve (ou renova) um aparelho. Passando do limite, o mais antigo do espaço sai. */
export async function saveDevice(db, space, { endpoint, p256dh, auth }, now) {
  const opened = await open(db)
  await opened.prepare(`INSERT INTO push_devices (endpoint, space, p256dh, auth, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
    ON CONFLICT (endpoint) DO UPDATE SET space = ?2, p256dh = ?3, auth = ?4, created_at = ?5`).bind(endpoint, space, p256dh, auth, now).run()
  await opened.prepare(`DELETE FROM push_devices WHERE space = ?1 AND endpoint NOT IN
    (SELECT endpoint FROM push_devices WHERE space = ?1 ORDER BY created_at DESC LIMIT ?2)`).bind(space, NOTICE_MAX_DEVICES).run()
}

/** Tira um aparelho do espaço (quem desligou os avisos). */
export async function deleteDevice(db, space, endpoint) {
  await (await open(db)).prepare('DELETE FROM push_devices WHERE space = ? AND endpoint = ?').bind(space, endpoint).run()
}

/** Tira um aparelho que o navegador disse que não existe mais. */
export async function dropDevice(db, endpoint) {
  await (await open(db)).prepare('DELETE FROM push_devices WHERE endpoint = ?').bind(endpoint).run()
}

export async function devicesOf(db, space) {
  return (await (await open(db)).prepare('SELECT endpoint, p256dh, auth FROM push_devices WHERE space = ?').bind(space).all()).results
}

export async function saveCounts(db, space, counts, now) {
  await (await open(db)).prepare(`INSERT INTO notice_counts (space, counts, updated_at) VALUES (?1, ?2, ?3)
    ON CONFLICT (space) DO UPDATE SET counts = ?2, updated_at = ?3`).bind(space, JSON.stringify(counts), now).run()
}

/** Aparelhos que ainda não receberam o aviso de `day`, de espaços com clientes nesse dia e contagem recente. */
export async function dueReminders(db, day, since, limit) {
  const path = `$."${day}"`
  return (await (await open(db)).prepare(`SELECT d.endpoint, d.p256dh, d.auth, json_extract(c.counts, ?1) AS count
    FROM push_devices d JOIN notice_counts c ON c.space = d.space
    WHERE (d.reminded IS NULL OR d.reminded <> ?2) AND c.updated_at >= ?3 AND json_extract(c.counts, ?1) > 0
    LIMIT ?4`).bind(path, day, since, limit).all()).results
}

export async function markReminded(db, endpoint, day) {
  await (await open(db)).prepare('UPDATE push_devices SET reminded = ? WHERE endpoint = ?').bind(day, endpoint).run()
}

export async function pushKeys(db) {
  const row = await (await open(db)).prepare('SELECT public_key, private_jwk FROM push_keys WHERE id = 1').first()
  return row && { publicKey: row.public_key, privateJwk: row.private_jwk }
}

/** Guarda a chave se ainda não houver, e devolve a que ficou. */
export async function savePushKeys(db, publicKey, privateJwk) {
  await (await open(db)).prepare('INSERT OR IGNORE INTO push_keys (id, public_key, private_jwk) VALUES (1, ?, ?)').bind(publicKey, privateJwk).run()
  return pushKeys(db)
}
