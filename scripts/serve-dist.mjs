// Раздаёт собранную версию (.output/public) как обычный статический хостинг с SPA-запасным 200.html.
// Нужен сквозным тестам: они проверяют именно сборку (service worker, PWA), а не `nuxt dev`.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'

const root = resolve(process.env.MIMI_E2E_ROOT ?? '.output/public')
const port = Number(process.env.MIMI_E2E_PORT ?? 4173)

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

async function pick(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '')
  const candidates = [join(root, clean), join(root, clean, 'index.html')]
  for (const file of candidates) {
    if (!file.startsWith(root)) continue
    const info = await stat(file).catch(() => null)
    if (info?.isFile()) return file
  }
  return join(root, '200.html') // SPA: любой неизвестный путь отдаёт оболочку приложения
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const file = await pick(url.pathname)
    const body = await readFile(file)
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      // service worker не должен кэшироваться сервером, иначе тесты обновления врут
      'cache-control': file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=0',
    })
    res.end(body)
  } catch (e) {
    res.writeHead(500)
    res.end(String(e))
  }
}).listen(port, '127.0.0.1', () => console.log(`[mimi e2e] ${root} → http://127.0.0.1:${port}`))
