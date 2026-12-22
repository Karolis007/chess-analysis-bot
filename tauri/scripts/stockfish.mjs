// Puts the official Windows Stockfish where Tauri packs it into the app. At 103 MB it is too big
// for the repository, so the first build downloads it and checks it against the published hash.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const url =
  'https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip'
const sha256 = '3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7'
const folder = fileURLToPath(new URL('../src-tauri/binaries/', import.meta.url))
const engine = join(folder, 'stockfish-x86_64-pc-windows-msvc.exe')
const license = join(folder, 'Stockfish-license.txt')

export async function addStockfish() {
  if (existsSync(engine) && existsSync(license)) return
  console.log('Downloading Stockfish 19 (81 MB)…')
  const response = await fetch(url)
  if (!response.ok) throw Error('Stockfish download failed: ' + response.status)
  const data = Buffer.from(await response.arrayBuffer())
  if (createHash('sha256').update(data).digest('hex') !== sha256)
    throw Error('The Stockfish download does not match the published hash')
  const unpacked = join(folder, 'unpacked')
  await mkdir(unpacked, { recursive: true })
  const zip = join(folder, 'stockfish.zip')
  await writeFile(zip, data)
  // Windows ships a tar that reads zip files. Name it in full, since Git Bash has another one.
  execFileSync(join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', zip, '-C', unpacked])
  await copyFile(join(unpacked, 'stockfish', 'Copying.txt'), license)
  await copyFile(join(unpacked, 'stockfish', 'stockfish-windows-x86-64-universal.exe'), engine)
  await rm(unpacked, { recursive: true })
  await rm(zip)
}
