// Swaps a finished build into the folder Tempo is installed in. Windows lets a running program be
// renamed but not overwritten, so this also works while Tempo is open, without closing it.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const uninstallKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Tempo'

/** The folder the installer chose, which is also where its shortcuts point. */
export function installFolder() {
  const query = ['query', uninstallKey, '/v', 'InstallLocation']
  const output = execFileSync('reg', query, { encoding: 'utf8', windowsHide: true })
  const folder = output.match(/InstallLocation\s+REG_SZ\s+"?([^"\r\n]+)/)?.[1].trim()
  if (!folder || !existsSync(folder)) throw Error('Tempo is not installed on this PC')
  return folder
}

async function sameFile(a, b) {
  if (!existsSync(b)) return false
  const [first, second] = await Promise.all([readFile(a), readFile(b)])
  return first.equals(second)
}

/** Replaces `folder/name`, leaving the old file in place if anything fails. */
export async function swap(source, folder, name) {
  const current = join(folder, name)
  if (await sameFile(source, current)) return
  const next = `${current}.new`
  const old = `${current}.${Date.now()}.old`
  await copyFile(source, next)
  const replacing = existsSync(current)
  if (replacing) await rename(current, old)
  try {
    await rename(next, current)
  } catch (error) {
    if (replacing) await rename(old, current)
    throw error
  }
}

/** Old copies can't be deleted while they are still running, so the next release tries again. */
export async function removeOld(folder) {
  for (const name of await readdir(folder))
    if (/\.exe\.\d+\.old$/.test(name)) await rm(join(folder, name)).catch(() => {})
}

export async function installBuild({ target, binaries, installed, commit }) {
  await swap(join(binaries, 'stockfish-x86_64-pc-windows-msvc.exe'), installed, 'stockfish.exe')
  await swap(join(binaries, 'Stockfish-license.txt'), installed, 'Stockfish-license.txt')
  await swap(join(target, 'release', 'tempo.exe'), installed, 'tempo.exe')
  await writeFile(join(installed, 'build.txt'), commit + '\n')
  await removeOld(installed)
}
