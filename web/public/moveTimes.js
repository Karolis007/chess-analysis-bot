// Match each clock to its position so a missing comment never shifts later times.
export function moveTimes(game, moves) {
  const clocks = new Map()
  for (const { fen, comment } of game.getComments()) {
    const match = comment.match(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/)
    if (match) clocks.set(fen, 3600 * match[1] + 60 * match[2] + Number(match[3]))
  }
  if (!clocks.size) return []
  const control = game.getHeaders().TimeControl?.match(/^(\d+)(?:\+(\d+(?:\.\d+)?))?$/)
  const start = control ? Number(control[1]) : null
  const increment = Number(control?.[2] || 0)
  let remaining = { w: start, b: start }
  const times = [{ remaining, spent: null }]
  for (const { color, after } of moves) {
    const before = remaining[color]
    const clock = clocks.get(after)
    remaining = { ...remaining, [color]: clock }
    const spent = before == null || clock == null ? null : Math.max(0, before - clock + increment)
    times.push({ remaining, spent })
  }
  return times
}

export function formatClock(seconds) {
  const pad = (value) => String(value).padStart(2, '0')
  const tenths = Math.round(seconds * 10)
  const hours = Math.floor(tenths / 36000)
  const minutes = Math.floor(tenths / 600) % 60
  const prefix = hours ? hours + ':' + pad(minutes) : minutes
  const fraction = tenths < 600 ? '.' + (tenths % 10) : ''
  return prefix + ':' + pad(Math.floor(tenths / 10) % 60) + fraction
}
export function formatTime(seconds) {
  if (seconds < 60) return seconds.toFixed(1) + 's'
  const m = Math.floor(seconds / 60)
  return m + ':' + String(Math.round(seconds % 60)).padStart(2, '0')
}
