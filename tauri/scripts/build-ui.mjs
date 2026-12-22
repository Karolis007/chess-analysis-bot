// Collects the web version's screens and engine into ui/, which Tauri packs into the app.
// The screens live only in web/public, so both versions always share the same code.
import { cp, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { assets, flags } from '../../web/assets.js'
import { addStockfish } from './stockfish.mjs'

const web = new URL('../../web/', import.meta.url)
const modules = new URL('node_modules/', web)
const ui = new URL('../ui/', import.meta.url)

if (!existsSync(modules)) {
  console.error('Run "npm ci" in the web folder first.')
  process.exit(1)
}
await rm(ui, { recursive: true, force: true })
await mkdir(ui)
await cp(new URL('public/', web), ui, { recursive: true })
await cp(new URL(flags, modules), new URL('flags/', ui), { recursive: true })
// On Windows the app runs its own Stockfish, so the browser build of the full engine stays out.
const native = process.platform === 'win32'
if (native) await addStockfish()
for (const [path, file] of assets)
  if (!native || !path.startsWith('/fish.')) await cp(new URL(file, modules), new URL('.' + path, ui))
