import { saveMonth, savedMonths, settled } from './archiveStore.js'

export const sample = {
  white: { username: 'Paul Morphy', result: 'win' },
  black: { username: 'Duke & Count', result: 'checkmated' },
  title: 'Opera Game',
  time_class: 'Paris, 1858',
  demo: true,
  pgn: '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0',
}
export function saved() {
  try {
    return localStorage.getItem('tempo.name') || ''
  } catch {
    return ''
  }
}
export function remember(user) {
  try {
    localStorage.setItem('tempo.name', user)
  } catch {}
}
export function normalize(name) {
  const user = name.trim().toLowerCase()
  if (!/^[a-z0-9_-]{1,50}$/.test(user)) throw Error('Enter a valid Chess.com username.')
  return user
}
// The desktop app has no local server, so it asks Chess.com directly.
const api = globalThis.isTauri ? 'https://api.chess.com/pub/player/' : '/api/'
async function request(path, signal) {
  const r = await fetch(api + path, { signal, cache: 'no-store' })
  if (r.status === 404) throw Error('Archive unavailable. Check the username.')
  if (r.status === 429) throw Error('Request limit reached. Try again later.')
  if (!r.ok) throw Error('Chess.com is unavailable. Try again later.')
  return r.json()
}
export async function months(user, signal) {
  const { archives } = await request(user + '/games/archives', signal)
  if (!archives?.length) throw Error('No public games found for this account.')
  return archives.map((a) => a.split('/').slice(-2).join('/')).reverse()
}
const describeAll = (games, user) =>
  games.sort((a, b) => b.end_time - a.end_time).map((g) => describe(g, user))
export async function games(user, month, signal) {
  const { games } = await request(user + '/games/' + month, signal)
  return describeAll(games, user)
}
/** Like games(), but also saves the month so the next launch can start from it. */
export async function collectGames(user, month, signal) {
  const { games } = await request(user + '/games/' + month, signal)
  saveMonth(user, month, games)
  return describeAll([...games], user)
}
/** Games saved earlier, and the months that can't have changed since. */
export async function savedGames(user) {
  const saved = await savedMonths(user)
  return {
    games: describeAll(saved.flatMap((m) => m.games), user),
    complete: new Set(saved.filter(settled).map((m) => m.month)),
  }
}
function describe(g, user) {
  const black = g.black.username.toLowerCase() === user
  const [self, other] = black ? [g.black, g.white] : [g.white, g.black]
  const title = (g.eco || g.pgn?.match(/\[ECOUrl "([^"]+)"/)?.[1] || '')
    .split('/')
    .pop()
    .replaceAll('-', ' ')
    .split(/\s\d/)[0]
  return {
    ...g,
    flip: black,
    other,
    title: title || 'Chess',
    outcome: self.result === 'win' ? 'Win' : other.result === 'win' ? 'Loss' : 'Draw',
  }
}

const profiles = new Map()
async function playerProfile(name) {
  const key = normalize(name)
  if (profiles.has(key)) return profiles.get(key)
  const profile = await request(key, AbortSignal.timeout(10000))
  const code = profile.country?.match(/\/country\/([a-z]{2})$/i)?.[1].toUpperCase()
  const avatar = /^https:\/\/images\.chesscomfiles\.com\//i.test(profile.avatar)
    ? profile.avatar
    : null
  const details = { country: code, avatar }
  profiles.set(key, details)
  return details
}
// Chess.com rate-limits parallel requests, so list rows fetch one profile at a time.
let profileQueue = Promise.resolve()
export function queuedProfile(name) {
  const key = normalize(name)
  if (profiles.has(key)) return Promise.resolve(profiles.get(key))
  const next = profileQueue.then(() => playerProfile(key))
  profileQueue = next.catch(() => {})
  return next
}
export async function loadProfiles(game) {
  if (game.demo) return
  for (const player of [game.white, game.black]) {
    try {
      Object.assign(player, await playerProfile(player.username))
    } catch {
      continue
    }
  }
}
