/*
 * Service worker: deixa o app abrir sem internet.
 * - Páginas: busca na rede primeiro e guarda uma cópia; sem rede, usa a cópia.
 * - Arquivos do build (/_next/static) e ícones: do cache primeiro (o nome já muda a cada versão).
 * - Dados (Firestore) nunca passam por aqui: o próprio Firebase guarda a cópia no aparelho.
 * - Avisos no celular: mostra o que o servidor das páginas mandou e, ao tocar, abre a tela do aviso.
 */
const VERSION = 'blush-v1'
const PAGES = `${VERSION}-pages`
const ASSETS = `${VERSION}-assets`
const MAX_ASSETS = 250
const START_PAGES = ['/dashboard', '/schedule', '/clients', '/cliente', '/financial', '/close-day', '/settings', '/login']

/** Arquivos do build citados nas páginas guardadas: sem eles, a página sem internet fica em "Abrindo…". */
async function cacheBuildFiles(pages) {
  const files = new Set()
  for (const key of await pages.keys()) {
    const html = await (await pages.match(key)).text()
    for (const [path] of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) files.add(path)
  }
  const assets = await caches.open(ASSETS)
  await Promise.all([...files].map(file => assets.add(file).catch(() => undefined)))
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(PAGES)
      .then(async cache => {
        await Promise.all(START_PAGES.map(p => cache.add(p).catch(() => undefined)))
        // Já na primeira visita, e não só a partir da segunda: quem abre uma vez e fica sem rede consegue abrir de novo
        await cacheBuildFiles(cache).catch(() => undefined)
      })
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(`${VERSION}-`)).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function trim(cache, max) {
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i])
}

/** Rede primeiro; sem rede, a última cópia (ignorando ?id=, ?tab= etc.). */
async function networkFirst(request, key, fallback) {
  const cache = await caches.open(PAGES)
  try {
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') cache.put(key, response.clone())
    return response
  } catch (err) {
    const hit = await cache.match(key, { ignoreSearch: true })
    if (hit) return hit
    if (fallback) {
      const page = await cache.match(fallback)
      if (page) return page
    }
    throw err
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS)
  const hit = await cache.match(request)
  if (hit) return hit
  let response = await fetch(request)
  // Um erro pode ter vindo do cache do navegador (ex.: 404 guardado durante uma publicação): pede de novo ao servidor
  if (!response.ok) response = await fetch(request, { cache: 'reload' })
  if (response.ok && response.type === 'basic') {
    cache.put(request, response.clone())
    trim(cache, MAX_ASSETS)
  }
  return response
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // Firebase e Google seguem direto

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, url.pathname, '/dashboard'))
    return
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request))
    return
  }
  // Dados das telas para a navegação interna do Next (arquivos .txt)
  if (url.pathname.endsWith('.txt')) {
    event.respondWith(networkFirst(request, url.pathname))
  }
})

self.addEventListener('push', event => {
  let notice = null
  try { notice = event.data?.json() } catch { /* aviso sem texto: mostra o genérico */ }
  const title = notice?.title || 'Blush'
  const shown = self.registration.showNotification(title, {
    body: notice?.body ?? '',
    tag: notice?.tag,
    renotify: Boolean(notice?.tag),
    icon: '/icons/icon-192.png',
    data: { url: notice?.url ?? '/dashboard' },
  })
  const badge = typeof notice?.badge === 'number' && self.navigator.setAppBadge
    ? self.navigator.setAppBadge(notice.badge).catch(() => undefined)
    : undefined
  event.waitUntil(Promise.all([shown, badge]))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const path = event.notification.data?.url ?? '/dashboard'
  // Só telas do próprio app
  let url = new URL(typeof path === 'string' ? path : '/dashboard', self.location.origin)
  if (url.origin !== self.location.origin) url = new URL('/dashboard', self.location.origin)
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const tab = open.find(c => new URL(c.url).origin === self.location.origin)
    if (tab) {
      await tab.focus()
      return tab.navigate(url.href).catch(() => undefined)
    }
    return self.clients.openWindow(url.href)
  })())
})
