// Builds the newest main and puts it straight into the installed Tempo, without running the app
// or the installer. Builds from a clean checkout so unfinished edits in this folder stay out.
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, cp, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installBuild, installFolder } from './install.mjs'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const checkout = join(tmpdir(), 'tempo-release')

const run = (command, cwd, env = {}) =>
  execSync(command, { cwd, env: { ...process.env, ...env }, stdio: 'inherit', windowsHide: true })
const read = (command, cwd) => execSync(command, { cwd, encoding: 'utf8', windowsHide: true }).trim()

function cargoTarget() {
  const metadata = read('cargo metadata --no-deps --format-version 1', join(repo, 'tauri', 'src-tauri'))
  return JSON.parse(metadata).target_directory
}

async function build(target) {
  const desktop = join(checkout, 'tauri')
  const binaries = join('tauri', 'src-tauri', 'binaries')
  // Saves downloading Stockfish again. The build fetches it if it isn't here.
  if (existsSync(join(repo, binaries)))
    await cp(join(repo, binaries), join(checkout, binaries), { recursive: true })
  run('npm ci', join(checkout, 'web'))
  run('npm ci', desktop)
  run('npm run build', desktop, { CARGO_TARGET_DIR: target })
}

async function saveInstaller(target) {
  const { version } = JSON.parse(read('git show HEAD:tauri/src-tauri/tauri.conf.json', checkout))
  const name = `Tempo_${version}_x64-setup.exe`
  const folder = join(repo, 'tauri', 'installer')
  await mkdir(folder, { recursive: true })
  await copyFile(join(target, 'release', 'bundle', 'nsis', name), join(folder, name))
}

if (existsSync(checkout)) {
  console.error(`Another release is using ${checkout}. If none is running, remove it with:`)
  console.error(`git worktree remove --force "${checkout}"`)
  process.exit(1)
}
const installed = installFolder()
const target = cargoTarget()
run('git fetch origin main', repo)
run(`git worktree add --detach "${checkout}" origin/main`, repo)
try {
  const commit = read('git rev-parse HEAD', checkout)
  await build(target)
  await saveInstaller(target)
  await installBuild({ target, binaries: join(checkout, 'tauri', 'src-tauri', 'binaries'), installed, commit })
  console.log(`Tempo in ${installed} is now ${commit.slice(0, 7)}. An open window changes when it is reopened.`)
} finally {
  run(`git worktree remove --force "${checkout}"`, repo)
}
