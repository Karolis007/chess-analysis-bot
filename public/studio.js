import { loadProfiles } from './archive.js'
import { Chess } from 'chess.js'
import { parse, describeLine, coach, variation } from './chesslogic.js'
import { boardInput } from './boardInput.js'
import { Variation, meter } from './explore.js'
import { run } from './reviewEngine.js'
import { setupSound, playMove, unlockSound } from './sound.js'
import { $, icons, draw, player, renderLines, moveList } from './ui.js'

import { annotate, prepare } from './motifs.js'
import { assessment } from './stats.js'
import { setup, refresh, mark } from './summary.js'

function summary(active) {
  pause()
  $('studio').classList.toggle('overview', active)
  if (active) {
    resetPractice()
    renderBoard()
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
let started, quickTime
export function open(g) {
  const now = performance.now()
  const parsed = annotate(parse(g.pgn), g)
  resetPractice()
  job?.stop()
  started = now
  quickTime = null
  $('progress').title = $('summaryProgress').title = ''
  playMove(null)
  game = g
  if (!g.demo)
    loadProfiles(g).then(() => {
      if (game === g) renderPlayers()
    })
  positions = parsed
  results = []
  flip = !!g.flip
  $('title').textContent = g.title
  $('tag').textContent = g.demo ? 'Sample game' : g.outcome
  $('meta').textContent =
    g.time_class + (g.demo ? '' : ' · ' + new Date(g.end_time * 1000).toLocaleDateString())
  $('begin').hidden = true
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
function progress({ left, phase, total }) {
  const pct = Math.floor(((total - left) * 100) / total)
  const elapsed = ((performance.now() - started) / 1000).toFixed(1) + 's'
  if (phase === 'quick') {
    if (left) return 'Quick pass ' + pct + '%'
    quickTime = elapsed
    return 'Preliminary · ' + elapsed
  }
  if (left) return 'Refining · ' + pct + '%'
  return 'Analysis complete · ' + elapsed
}
function update(data, index, start, state) {
  results = data
  $('begin').hidden = state.phase !== 'deep' || state.left !== 0
  $('progress').textContent = progress(state)
  if (quickTime) {
    $('summaryProgress').title = $('progress').title = 'First pass in ' + quickTime
  }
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
  if (!trial && !input.busy() && start <= ply && index >= ply - 2) show()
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
let displayed, trial
const input = boardInput({ position: () => displayed, play: tryMove, pause })
function tryMove(move) {
  if (displayed.isGameOver()) return
  trial ??= new Variation(displayed.fen(), renderTrial)
  trial.add(move)
}
function renderTrial(move) {
  if (move) playCue(move)
  displayed = trial.board
  $('studio').classList.add('practicing')
  $('board').classList.add('trial')
  if (move || !input.busy()) draw(displayed, trial.moves.at(-1), flip)
  renderPlayers()
  meter(displayed, displayed.isDraw() ? { cp: 0 } : trial.lines[0], flip)
  trial.details()
  for (const id of ['first', 'prev', 'next', 'last', 'back']) $(id).disabled = false
  $('play').disabled = true
}
function resetPractice() {
  input.clear()
  trial?.stop()
  trial = null
  $('studio').classList.remove('practicing')
  $('board').classList.remove('trial')
}
function renderBoard() {
  const active = preview >= 0
  const m = active ? lines[preview].moves[step] : positions[ply].move
  displayed = new Chess(m?.after || positions[0].fen)
  draw(displayed, m, flip)
  renderPlayers()
  const line = active ? results[base()][preview] : results[ply]?.[0]
  meter(displayed, line, flip)
  $('prev').disabled = $('first').disabled = !active && !ply
  $('next').disabled = active ? step === lines[preview].moves.length - 1 : ply === end()
  $('last').disabled = !active && ply === end()
  $('back').disabled = !active
  $('play').disabled = active
  if (active)
    $('side').textContent =
      'Preview · ' + m.san + ' · ' + (step + 1) + ' / ' + lines[preview].moves.length
}
function playCue(move) {
  return playMove(move, game.flip ? 'b' : 'w')
}
function choose(i) {
  input.clear()
  pause()
  const previous = lines[preview]?.moves[step]
  preview = i === preview ? -1 : i
  step = 0
  show()
  playCue(lines[preview]?.moves[step] ?? previous)
}
function jump(i, { auto = false, silent = false } = {}) {
  if (!auto) pause()
  const next = Math.max(0, Math.min(i, end()))
  const leaving = trial?.moves.at(-1) ?? lines?.[preview]?.moves[step]
  if (!silent && (next !== ply || leaving)) playCue(leaving ?? positions[Math.max(next, ply)].move)
  resetPractice()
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
  if (trial) return jump(ply)
  input.clear()
  if (preview < 0) return jump(ply + delta)
  if (step + delta < 0) return jump(ply)
  if (step + delta >= lines[preview].moves.length) return
  const cue = lines[preview].moves[delta > 0 ? step + 1 : step]
  step += delta
  renderBoard()
  playCue(cue)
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
  input.clear()
  flip = !flip
  if (trial) return renderTrial()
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
