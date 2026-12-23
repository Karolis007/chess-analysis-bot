import { loadProfiles } from './archive.js'
import { Chess } from 'chess.js'
import { parse, describeLine, coach, variation } from './chesslogic.js'
import { boardInput } from './boardInput.js'
import { score, positionCommand } from './engine.js'
import { analyzeLive, stopLive, liveBusy } from './liveEngine.js'
import { onSettings, setupSettings, topArrowCount, showBestArrow } from './settings.js'
import { drawEngineArrows } from './boardArrows.js'
import { rootFor, continuation, showBranch, highlight } from './branches.js'
import { Variation, meter } from './explore.js'
import { run, reviewSettings } from './reviewEngine.js'
import { loadReview, reviewKey, saveReview, saveAccuracy } from './reviewCache.js'
import { accuracyFor } from './accuracy.js'
import {
  gameId,
  snapshot,
  saveBaseline,
  loadBaseline,
  clearBaseline,
  renderCompare,
} from './reanalyze.js'
import { setupSound, playMove, playStart, unlockSound } from './sound.js'
import { setupAppearance } from './appearance.js'
import { $, icons, draw, player, playedMove, renderLines, moveList, toTop } from './ui.js'

import { annotate, prepare } from './motifs.js'
import { assessment, summarize } from './stats.js'
import { setup, refresh, mark, summaryPlayers } from './summary.js'
import { offerWalk, closeWalk, stepWalk, walking, walkMoves, setupWalk } from './walkthrough.js'

function analysis(enabled) {
  stopLive()
  $('analysis').hidden = !enabled
  $('toggleAnalysis').setAttribute('aria-pressed', String(enabled))
  $('toggleAnalysis').title = enabled ? 'Hide top moves' : 'Show top moves'
}
$('toggleAnalysis').onclick = () => {
  analysis($('analysis').hidden)
  if (trial) {
    trialDetails()
    highlight(trial.current.button)
    return
  }
  if (preview >= 0) return jump(ply, { silent: true })
  show()
  highlight($('ply' + ply))
}
$('openAnalysis').onclick = () => {
  analysis(true)
  summary(false)
}
function summary(active) {
  pause()
  $('studio').classList.toggle('overview', active)
  if (active) {
    analysis(false)
    preview = -1
    resetPractice()
    renderBoard()
    setup(game)
    refresh(positions, results, game, openGrade, $('summaryProgress').hidden)
  } else jump(ply, { silent: true })
  if (window.matchMedia('(max-width:880px)').matches) toTop()
}
// A grade count in the summary opens the review at that move.
function openGrade(i) {
  ply = i
  summary(false)
}
$('start').onclick = () => {
  playStart()
  summary(false)
}
$('overview').onclick = () => summary(true)
setupSound($('sound'))
setupAppearance()
setupSettings()
setupWalk()
// Analysis settings repaint the top moves at once; review settings apply to the next review.
onSettings((name) => {
  if (['topArrows', 'bestArrow'].includes(name) && positions) return trial ? trialArrows() : engineArrows()
  if (!['engine', 'time', 'lines'].includes(name) || $('analysis').hidden) return
  if (trial) return trialDetails()
  if (!$('studio').classList.contains('overview')) show()
})
let game,
  positions,
  results,
  job,
  ply,
  flip,
  timer,
  lines,
  before = [],
  preview = -1,
  step = 0
const end = () => positions.length - 1
const base = () => Math.max(0, ply - 1)
export function open(g) {
  const parsed = annotate(parse(g.pgn), g)
  resetPractice()
  job?.stop()
  job = null
  analysis(false)
  $('openAnalysis').hidden = $('reanalyze').hidden = true
  renderCompare(null)
  rerunning = false
  $('summaryProgress').hidden = false
  playMove(null)
  game = g
  if (!g.demo)
    loadProfiles(g).then(() => {
      if (game !== g) return
      renderPlayers()
      summaryPlayers(g)
    })
  roots.clear()
  positions = parsed
  results = []
  flip = !!g.flip
  $('begin').hidden = true
  $('summaryProgress').textContent = 'Checking for saved review…'
  moveList(positions, jump)
  jump(1, { silent: true })
  summary(true)
  startReview(parsed)
}
async function startReview(parsed, fresh = false) {
  const key = reviewKey(parsed, reviewSettings())
  const saved = !fresh && (await loadReview(key, parsed))
  if (positions !== parsed) return
  if (saved) {
    update(saved, end(), 0, { phase: 'deep', left: 0 })
    return
  }
  $('summaryProgress').textContent = 'Starting engine…'
  job = run(positions, {
    focus: ply,
    update(data, index, start, state) {
      if (state.phase === 'deep' && !state.left) saveReview(key, data)
      update(data, index, start, state)
    },
    error() {
      $('summaryProgress').textContent = 'Analysis failed'
      $('story').hidden = true
      $('tip').textContent = 'Stockfish stopped. Reload the page to retry.'
    },
  })
}
// Re-analyze keeps the finished review as a baseline, runs a fresh one that skips the
// saved copy, and compares the two once the new one finishes.
function reanalyze() {
  if (!$('summaryProgress').hidden || !results.length) return
  saveBaseline(gameId(game, positions), snapshot(positions, results, game))
  rerunning = true
  job?.stop()
  job = null
  renderCompare(null)
  $('reanalyze').hidden = $('openAnalysis').hidden = $('begin').hidden = true
  $('summaryProgress').hidden = false
  $('summaryProgress').textContent = 'Starting engine…'
  startReview(positions, true)
}
$('reanalyze').onclick = reanalyze
let rerunning = false
function showCompare(scroll) {
  const id = gameId(game, positions)
  const before = loadBaseline(id)
  if (!before || before.labels.length !== positions.length) return renderCompare(null)
  renderCompare(before, snapshot(positions, results, game), positions, {
    pick: openGrade,
    rerun: reanalyze,
    close() {
      clearBaseline(id)
      renderCompare(null)
    },
  })
  if (scroll) $('compare').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
function update(data, index, start, state) {
  results = data
  const done = state.phase === 'deep' && state.left === 0
  const finished = done && $('reanalyze').hidden
  $('begin').hidden = $('openAnalysis').hidden = $('reanalyze').hidden = !done
  $('summaryProgress').hidden = done
  if (done && !game.demo)
    saveAccuracy(
      game.url,
      accuracyFor(game, summarize(positions, results)).map((a) => a.text.replace('%', '')),
    )
  const phase = state.phase === 'quick' ? 'Quick pass' : 'Refining'
  $('summaryProgress').textContent = done
    ? ''
    : phase + ' ' + Math.floor(100 * (1 - state.left / state.total)) + '%'
  for (let i = start; i <= index + 2; i++) {
    if (!i || i > end()) continue
    prepare(positions[i], results[i - 1])
    const grade = assessment(positions, results, i)
    if (grade) mark($('ply' + i), positions[i].move, grade)
  }
  if ($('studio').classList.contains('overview')) {
    refresh(positions, results, game, openGrade, $('summaryProgress').hidden)
  }
  if (finished) showCompare(rerunning)
  if (finished) rerunning = false
  if (!trial && !input.busy() && start <= ply && index >= ply - 2) show()
}
function showCandidates() {
  const move = positions[ply].move
  const played = before.find((line) => line.moves[0].lan === move?.lan)
  const evaluation = played?.score ?? score(results[ply]?.[0])
  playedMove(move, $('grade').className, evaluation, before[0], lines[0])
  renderLines(lines, choose, preview)
}
function show() {
  const pos = positions[ply],
    move = positions[ply].move
  const current = lines?.[preview]?.san.join(' ')
  // Keep the lines a preview walks through. Otherwise show stored lines until the live search answers.
  if (preview < 0 || $('analysis').hidden) {
    // A finished game has no lines to show after its last move.
    const stored = pos.terminal ? [] : (results[ply] || []).filter((line) => line.pv?.length)
    lines = stored.map((line) => describeLine(pos, line))
    if (!$('analysis').hidden && !pos.terminal) liveLines(ply)
  }
  if (preview >= 0 && current !== lines[preview]?.san.join(' ')) preview = -1
  // The verdict compares the played move with the engine's choices before it.
  before = (results[base()] || []).map((line) => describeLine(positions[base()], line))
  const label = assessment(positions, results, ply)?.label
  $('side').textContent = (pos.sign === 1 ? 'White' : 'Black') + ' to move'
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
          top: before[0]?.moves,
          best: results[base()]?.[0],
          evaluation: results[ply]?.[0],
          after: positions[ply].count && ply ? variation(positions[ply], results[ply][0]) : [],
        })
      : 'Checking possible replies…'
  offerSeeMoves(label, move)
  if (!$('analysis').hidden) showCandidates()
  renderBoard()
}
// "See moves" walks the engine line after the played move, or the better move's line.
function offerSeeMoves(label, move) {
  const now = results[ply]?.[0]
  const best = results[base()]?.[0]
  const better =
    before[0]?.moves[0]?.lan !== move?.lan && best ? variation(positions[base()], best) : []
  offerWalk({
    label,
    now: move && now?.pv ? [move, ...variation(positions[ply], now, 5)] : [],
    better,
    nowScore: now,
    betterScore: best,
    show: (m) => (m ? walkBoard(m) : renderBoard()),
  })
}
function walkBoard(m) {
  displayed = new Chess(m.after)
  draw(displayed, m, flip, {})
  drawEngineArrows($('board'), [], flip)
  renderPlayers()
}
// Replace the review's stored lines with the analysis settings' live search of this position.
function liveLines(index) {
  const pos = positions[index]
  const request = {
    position: positionCommand(positions, index),
    sign: pos.sign,
    count: pos.terminal ? 0 : new Chess(pos.fen).moves().length,
  }
  analyzeLive(request, (raw) => {
    if (trial || ply !== index || preview >= 0 || $('analysis').hidden) return
    lines = raw.map((line) => describeLine(pos, line))
    showCandidates()
    engineArrows()
  })
}
function trialDetails() {
  trial.details()
  const t = trial,
    node = t.current,
    board = t.board
  if (board.isGameOver() || $('analysis').hidden) return stopLive()
  const history = t.moves.map((move) => move.lan).join(' ')
  const request = {
    position: 'position fen ' + t.fen + (history ? ' moves ' + history : ''),
    sign: board.turn() === 'w' ? 1 : -1,
    count: board.moves().length,
  }
  analyzeLive(request, (raw) => {
    if (trial !== t || t.current !== node || $('analysis').hidden) return
    const choices = raw.map((line) => describeLine({ fen: board.fen() }, line))
    renderLines(choices, (i) => tryMove(choices[i].moves[0]), -1)
  })
}
function capturedPieces() {
  const taken = { w: [], b: [] }
  const walk = walkMoves()
  // Walkthroughs replay or replace the recorded move at this ply.
  const through = walk ? base() : ply
  const extra = walk ?? trial?.moves ?? (preview >= 0 ? lines[preview].moves.slice(0, step + 1) : [])
  function collect(move) {
    if (move.captured) taken[move.color].push(move.captured)
  }
  for (let i = 1; i <= through; i++) collect(positions[i].move)
  extra.forEach(collect)
  return taken
}
function renderPlayers() {
  const taken = capturedPieces()
  const clocks = positions[ply].remaining
  player(flip ? 'north' : 'south', game, 'w', { pieces: taken.w, seconds: clocks?.w })
  player(flip ? 'south' : 'north', game, 'b', { pieces: taken.b, seconds: clocks?.b })
}
const roots = new Map()
let displayed, trial
const input = boardInput({ position: () => displayed, play: tryMove, pause })
function tryMove(move, dragged) {
  if (displayed.isGameOver()) return
  stopLive()
  if (!trial && preview < 0 && positions[ply + 1]?.move.lan === move.lan) return jump(ply + 1)
  if (!trial) {
    const anchor = ply
    const root = rootFor(roots, anchor, {
      game,
      fen: positions[anchor].fen,
      previous: positions[anchor].move,
      before: results[anchor],
      earlier: results[anchor - 1],
    })
    trial = new Variation(root, renderTrial)
    if (preview >= 0) {
      const path = lines[preview].moves.slice(0, step + 1)
      trial.select(path.reduce(continuation, root))
      preview = -1
    }
    ply = anchor
  }
  trial.add(move, dragged)
}
function selectBranch(node, auto = false) {
  if (!auto) pause()
  input.clear()
  stopLive()
  preview = -1
  const previous = trial?.current
  let root = node
  while (root.parent) root = root.parent
  if (trial?.root !== root) {
    trial?.stop()
    trial = new Variation(root, renderTrial)
  }
  ply = root.ply
  trial.select(node)
  if (node !== previous)
    playCue(previous?.parent === node ? previous.move : node.move, trial.board.isGameOver())
}
function renderTrial(move, dragged) {
  if (move) playCue(move, trial.board.isGameOver())
  displayed = trial.board
  $('studio').classList.add('practicing')
  $('board').classList.add('trial')
  draw(displayed, trial.moves.at(-1), flip, { dragged, label: trial.label })
  trialArrows()
  renderPlayers()
  meter(displayed, displayed.isDraw() ? { cp: 0 } : trial.lines[0], flip)
  trialDetails()
  showBranch(trial.root, trial.current, selectBranch)
  $('first').disabled = $('prev').disabled = $('last').disabled = false
  $('play').disabled = $('next').disabled = !trial.current.preferred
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
  const label = active ? undefined : assessment(positions, results, ply)?.label
  draw(displayed, m, flip, { label })
  engineArrows()
  renderPlayers()
  const line = active ? lines[preview].evaluation : results[ply]?.[0]
  meter(displayed, line, flip)
  $('prev').disabled = $('first').disabled = !active && !ply
  $('next').disabled = active ? step === lines[preview].moves.length - 1 : ply === end()
  $('last').disabled = !active && ply === end()
  $('play').disabled = active
  if (active)
    $('side').textContent =
      'Preview · ' + m.san + ' · ' + (step + 1) + ' / ' + lines[preview].moves.length
}
// Board arrows from the Game Review settings. lan is from+to (+promotion).
function arrowsFor(top, best) {
  const arrow = (lan, kind, rank) => ({ from: lan.slice(0, 2), to: lan.slice(2, 4), kind, rank })
  const arrows = top.slice(0, topArrowCount()).map((lan, i) => arrow(lan, 'top', i + 1))
  if (best && showBestArrow()) arrows.push(arrow(best, 'best'))
  return arrows
}
// A best-move arrow only when the played move was not the engine's choice, and never for book moves.
function missedBest(played, choice, label) {
  return played && choice && choice !== played.lan && label !== 'Book' ? choice : null
}
function engineArrows() {
  if (preview >= 0 || trial) return drawEngineArrows($('board'), [], flip)
  const move = positions[ply].move
  const label = assessment(positions, results, ply)?.label
  const best = missedBest(move, results[base()]?.[0]?.pv?.[0], label)
  const top = (lines || []).map((line) => line.moves[0]?.lan).filter(Boolean)
  drawEngineArrows($('board'), arrowsFor(top, ply ? best : null), flip)
}
function trialArrows() {
  const i = trial.moves.length
  const best = missedBest(trial.moves.at(-1), trial.path[i - 1]?.lines?.[0]?.pv?.[0], trial.label)
  const top = trial.board.isGameOver() ? [] : trial.lines.map((line) => line.pv?.[0]).filter(Boolean)
  drawEngineArrows($('board'), arrowsFor(top, best), flip)
}
function playCue(move, ended) {
  return playMove(move, game.flip ? 'b' : 'w', ended)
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
  if (!silent && (next !== ply || leaving)) {
    playCue(
      leaving ?? positions[Math.max(next, ply)].move,
      !leaving && next > ply && next === end(),
    )
  }
  resetPractice()
  preview = -1
  ply = next
  job?.prioritize(ply)
  show()
  highlight($('ply' + ply))
}
function advance(delta) {
  if (trial) {
    const node = delta > 0 ? trial.current.preferred : trial.current.parent
    if (node?.move) return selectBranch(node)
    if (delta < 0) jump(ply)
    return
  }
  input.clear()
  if (walking()) return stepWalk(delta)
  if (preview < 0) return jump(ply + delta)
  if (step + delta < 0) return jump(ply)
  if (step + delta >= lines[preview].moves.length) return
  const cue = lines[preview].moves[delta > 0 ? step + 1 : step]
  step += delta
  renderBoard()
  playCue(cue, delta > 0 && cue.san.endsWith('#'))
}
export function pause() {
  if (!timer) return
  clearInterval(timer)
  timer = null
  setPlay('play')
}
export function reviewing() {
  return !!(job && !job.stopped) || !!trial?.busy || (!$('studio').hidden && liveBusy())
}
function setPlay(icon) {
  $('play').innerHTML = '<i data-lucide="' + icon + '"></i>'
  $('play').title = icon === 'play' ? 'Play' : 'Pause'
  icons()
}
$('play').onclick = () => {
  if (timer) return pause()
  unlockSound()
  if (!trial && ply === end()) jump(0, { silent: true })
  setPlay('pause')
  timer = setInterval(() => {
    if (trial) {
      selectBranch(trial.current.preferred, true)
      if (!trial.current.preferred) pause()
      return
    }
    jump(ply + 1, { auto: true })
    if (ply === end()) pause()
  }, 1350)
}
$('first').onclick = () => jump(0)
$('last').onclick = () => jump(end())
$('prev').onclick = () => advance(-1)
$('next').onclick = () => advance(1)
$('flip').onclick = () => {
  input.clear()
  flip = !flip
  if (trial) return renderTrial()
  if (walking()) return stepWalk(0)
  renderBoard()
}
document.addEventListener('keydown', (e) => {
  if (
    $('studio').hidden ||
    document.querySelector('dialog[open]') ||
    $('studio').classList.contains('overview') ||
    e.target.tagName === 'INPUT'
  )
    return
  if (e.key === 'ArrowRight') advance(1)
  if (e.key === 'ArrowLeft') advance(-1)
  if (e.key === 'Escape') walking() ? closeWalk() : jump(ply)
})
