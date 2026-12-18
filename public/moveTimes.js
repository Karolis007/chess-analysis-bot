// Seconds each move took, from chess.com's [%clk h:mm:ss.s] comments and the TimeControl header.
export function moveTimes(pgn, count) {
  const clocks = [...pgn.matchAll(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map(
    ([, h, m, s]) => 3600 * h + 60 * m + Number(s),
  )
  if (clocks.length !== count) return null
  const control = pgn.match(/\[TimeControl "(\d+)(?:\+(\d+(?:\.\d+)?))?"\]/)
  const start = control ? Number(control[1]) : null
  const increment = Number(control?.[2] || 0)
  return clocks.map((clock, i) => {
    const before = i >= 2 ? clocks[i - 2] : start
    return before == null ? null : Math.max(0, before - clock + increment)
  })
}
export function formatTime(seconds) {
  if (seconds < 60) return seconds.toFixed(1) + 's'
  const m = Math.floor(seconds / 60)
  return m + ':' + String(Math.round(seconds % 60)).padStart(2, '0')
}
