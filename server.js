import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { extname } from 'node:path'

const host = '127.0.0.1',
  port = 4321,
  url = 'http://' + host + ':' + port
const assets = new Map([
  ['/chess.js', 'chess.js/dist/esm/chess.js'],
  ['/icons.js', 'lucide/dist/umd/lucide.min.js'],
  ...['js', 'wasm'].map((ext) => ['/fish.' + ext, 'stockfish/bin/stockfish-19-single.' + ext]),
  ...['js', 'wasm'].map((ext) => ['/fish-lite.' + ext, 'stockfish/bin/stockfish-19-lite-single.' + ext]),
])
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
}

async function archive(path, res) {
  const upstream = await fetch('https://api.chess.com/pub/player/' + path.slice(5), {
    headers: { 'User-Agent': 'TempoChess/1.0 (local personal archive viewer)' },
    signal: AbortSignal.timeout(30000),
  })
  const data = await upstream.arrayBuffer()
  res.writeHead(upstream.status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })
  res.end(Buffer.from(data))
}

async function serve(req, res) {
  if (req.headers.host !== host + ':' + port || req.method !== 'GET')
    return res.writeHead(403).end()
  const path = req.url.split('?')[0]
  if (/^\/api\/[a-z0-9_-]{1,50}(?:\/games\/(archives|\d{4}\/\d{2}))?$/i.test(path))
    return archive(path, res)
  if (/^\/flags\/[a-z]{2}\.svg$/.test(path)) {
    const asset = new URL('node_modules/flag-icons/flags/4x3/' + path.slice(7), import.meta.url)
    const data = await readFile(asset)
    return res
      .writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' })
      .end(data)
  }
  const local = path === '/' ? '/index.html' : path
  if (
    !/^\/(pieces\/)?[\w-]+\.(html|js|css|svg|wasm)$/.test(local) &&
    !/^\/sounds\/[a-z-]+\.mp3$/.test(local)
  )
    return res.writeHead(404).end()
  const file = assets.has(local) ? 'node_modules/' + assets.get(local) : 'public' + local
  const data = await readFile(new URL(file, import.meta.url))
  res.writeHead(200, { 'Content-Type': mime[extname(local)], 'X-Content-Type-Options': 'nosniff' })
  res.end(data)
}
function openApp() {
  if (process.argv.includes('--open')) execFile('explorer.exe', [url], () => {})
}
const server = createServer((req, res) =>
  serve(req, res).catch((e) => res.writeHead(e.code === 'ENOENT' ? 404 : 502).end()),
)
server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE' || !process.argv.includes('--open')) throw e
  openApp()
})
server.listen(port, host, () => {
  console.log(url)
  openApp()
})
