// Serve o build do app (frontend/out) como a Cloudflare: /agenda abre agenda.html.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = new URL('../../frontend/out/', import.meta.url).pathname
const PORT = Number(process.env.PORT ?? 4173)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
}

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname)).replace(/^(\.\.[/\\])+/, '')
  for (const candidate of path === '/' ? ['/index.html'] : [path, `${path}.html`]) {
    try {
      const body = await readFile(join(ROOT, candidate))
      res.writeHead(200, { 'Content-Type': TYPES[extname(candidate)] ?? 'application/octet-stream' })
      return res.end(body)
    } catch { /* tenta o próximo */ }
  }
  const notFound = await readFile(join(ROOT, '404.html')).catch(() => '404')
  res.writeHead(404, { 'Content-Type': TYPES['.html'] })
  res.end(notFound)
}).listen(PORT, '127.0.0.1')
