import { loadCountries } from './archive.js'
import { Chess } from 'chess.js'
import { parse, describeLine, coach, variation } from './chesslogic.js'
import { run, score } from './engine.js'
import { setupSound, playMove, unlockSound } from './sound.js'
import { $, icons, draw, player, renderLines, moveList } from './ui.js'

import { annotate, prepare } from './motifs.js'
import { assessment } from './stats.js'
import { setup, refresh, mark } from './summary.js'

function summary(active) {
  pause()
  $('studio').classList.toggle('overview', active)
  if (active) {
    setup(game)
    refresh(positions, results, game)
    $('summaryProgress').textContent = $('progress').textContent
  } else jump(ply, { silent: true })
  if (window.matchMedia('(max-width:880px)').matches) window.scrollTo(0, 0)
}
$('start').onclick = () => summary(false)
$('overview').onclick = () => summary(true)
setupSound($('sound'))
let game,
  positions,
  results,
  job,
  ply,
  flip,
  timer,
  lines,
  preview = -1,
  step = 0
const end = () => positions.length - 1
const base = () => Math.max(0, ply - 1)
export function open(g) {
  const parsed = annotate(parse(g.pgn), g)
  job?.stop()
  game = g
  if (!g.demo)
    loadCountries(g).then(() => {
      if (game === g) renderPlayers()
    })
  positions = parsed
  results = []
  flip = !!g.flip
  $('title').textContent = g.title
  $('tag').textContent = g.demo ? 'Sample game' : g.outcome
  $('meta').textContent =
    g.time_class + (g.demo ? '' : ' · ' + new Date(g.end_time * 1000).toLocaleDateString())
  $('progress').textContent = 'Starting engine…'
  moveList(positions, jump)
  jump(1, { silent: true })
  summary(true)
  job = run(positions, {
    focus: ply,
    update,
    error() {
      $('progress').textContent = $('summaryProgress').textContent = 'Analysis failed'
      $('tip').textContent = 'Stockfish stopped. Reload the page to retry.'
    },
  })
}
function update(data, index, left, start) {
  results = data
  $('progress').textContent = left
    ? 'Analyzing ' + Math.round(100 - (left * 100) / positions.length) + '%'
    : 'Analysis complete'
  for (let i = start; i <= index + 2; i++) {
    if (!i || i > end()) continue
    prepare(positions[i], results[i - 1])
    const grade = assessment(positions, results, i)
    if (grade) mark($('ply' + i), positions[i].move, grade)
  }
  if ($('studio').classList.contains('overview')) {
    refresh(positions, results, game)
    $('summaryProgress').textContent = $('progress').textContent
  }
  if (start <= ply && index >= ply - 2) show()
}
function show() {
  const pos = positions[base()],
    move = positions[ply].move
  const current = lines?.[preview]?.san.join(' ')
  lines = (results[base()] || []).map((line) => describeLine(pos, line))
  if (preview >= 0 && current !== lines[preview]?.san.join(' ')) preview = -1
  const label = assessment(positions, results, ply)?.label
  $('side').textContent =
    (pos.sign === 1 ? 'White' : 'Black') + ' · ' + (move ? 'before ' + move.san : 'start')
  $('grade').textContent = move ? move.san + ' · ' + (label || 'Analyzing…') : 'Start'
  $('grade').className = label || ''
  $('tip').textContent =
    label || !move
      ? coach({
          move,
          label,
          previous: positions[ply - 1]?.move,
          start: positions[0].fen,
          terminal: positions[ply].terminal,
          top: lines[0]?.moves,
          best: results[base()]?.[0],
          evaluation: results[ply]?.[0],
          after: positions[ply].count && ply ? variation(positions[ply], results[ply][0]) : [],
        })
      : 'Checking possible replies…'
  renderLines(lines, choose, preview)
  renderBoard()
}
function renderPlayers() {
  player('north', flip ? game.white : game.black, !flip, flip ? game.black : game.white)
  player('south', flip ? game.black : game.white, flip, flip ? game.white : game.black)
}
function renderBoard() {
  const active = preview >= 0
  const m = active ? lines[preview].moves[step] : positions[ply].move
  draw(new Chess(m?.after || positions[0].fen), m, flip)
  renderPlayers()
  const line = active ? results[base()][preview] : results[ply]?.[0]
  $('score').textContent = score(line)
  $('white').style.height = 50 + 47 * Math.tanh((line?.cp || 0) / 450) + '%'
  $('bar').className = (flip ? 'flipped ' : '') + (line?.cp < 0 ? 'negative' : '')
  $('prev').disabled = $('first').disabled = !active && !ply
  $('next').disabled = active ? step === lines[preview].moves.length - 1 : ply === end()
  $('last').disabled = !active && ply === end()
  $('back').disabled = !active
  $('play').disabled = active
  if (active)
    $('side').textContent =
      'Preview · ' + m.san + ' · ' + (step + 1) + ' / ' + lines[preview].moves.length
}
function choose(i) {
  pause()
  preview = i === preview ? -1 : i
  step = 0
  show()
  playMove(lines[preview]?.moves[step])
}
function jump(i, { auto = false, silent = false } = {}) {
  if (!auto) pause()
  const next = Math.max(0, Math.min(i, end()))
  if (!silent && (next !== ply || preview >= 0)) playMove(next > ply ? positions[next].move : null)
  preview = -1
  ply = next
  job?.prioritize(ply)
  document.querySelector('#moves .current')?.classList.remove('current')
  const target = $('ply' + ply)
  target?.classList.add('current')
  $('moves').scrollTop = (target?.parentElement.offsetTop || 0) - $('moves').clientHeight / 2 + 18
  show()
}
function advance(delta) {
  if (preview < 0) return jump(ply + delta)
  if (step + delta < 0) return jump(ply)
  if (step + delta >= lines[preview].moves.length) return
  step += delta
  renderBoard()
  playMove(delta > 0 ? lines[preview].moves[step] : null)
}
export function pause() {
  if (!timer) return
  clearInterval(timer)
  timer = null
  setPlay('play')
}
function setPlay(icon) {
  $('play').innerHTML = '<i data-lucide="' + icon + '"></i>'
  $('play').title = icon === 'play' ? 'Play' : 'Pause'
  icons()
}
$('play').onclick = () => {
  if (timer) return pause()
  unlockSound()
  if (ply === end()) jump(0, { silent: true })
  setPlay('pause')
  timer = setInterval(() => {
    jump(ply + 1, { auto: true })
    if (ply === end()) pause()
  }, 1350)
}
$('first').onclick = () => jump(0)
$('last').onclick = () => jump(end())
$('back').onclick = () => jump(ply)
$('prev').onclick = () => advance(-1)
$('next').onclick = () => advance(1)
$('flip').onclick = () => {
  flip = !flip
  renderBoard()
}
document.addEventListener('keydown', (e) => {
  if (
    $('studio').hidden ||
    $('studio').classList.contains('overview') ||
    e.target.tagName === 'INPUT'
  )
    return
  if (e.key === 'ArrowRight') advance(1)
  if (e.key === 'ArrowLeft') advance(-1)
  if (e.key === 'Escape') jump(ply)
})
