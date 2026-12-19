import { idea } from './coachIdeas.js'
import { materialText } from './coach.js'
import { $, icons } from './ui.js'

// "See moves": steps through the engine's line after a mistake, and the line
// that the better move starts, with Mako explaining each move on the board.
const mistakes = new Set(['Inaccuracy', 'Mistake', 'Blunder', 'Miss'])
let walk = null
let offer = null

const moveNumber = (m) => {
  const full = m.before.split(' ')[5]
  return m.color === 'w' ? full + '. ' : full + '... '
}
const sentence = (text) => text[0].toUpperCase() + text.slice(1) + '.'

function steps(moves, played) {
  return moves.map((m, i) => {
    if (i === 0 && played) return { move: m, text: `The move played (${played}).` }
    const why = idea(m, moves[i - 1])
    return { move: m, text: why ? sentence(why) : 'A quiet move that keeps the plan going.' }
  })
}

// Called whenever the review shows a move. Shows the button for graded mistakes.
export function offerWalk(options) {
  closeWalk(true)
  const { label, now, better } = options
  const ready = mistakes.has(label) && now.length > 1
  $('seeMoves').hidden = !ready
  offer = ready ? options : null
}

export const walking = () => !!walk

export function walkMoves() {
  return walk?.lines[walk.which].steps.slice(0, walk.step + 1).map(({ move }) => move)
}

function start(which) {
  const { label, now, better, nowScore, betterScore } = offer
  const lines = {
    now: { steps: steps(now, label), score: nowScore, title: 'What happens now' },
    better: better.length && {
      steps: steps(better),
      score: betterScore,
      title: `If ${better[0].san} instead`,
    },
  }
  walk = { lines, which, step: 0 }
  $('seeMoves').hidden = true
  $('walk').hidden = false
  render()
}

function render() {
  const line = walk.lines[walk.which]
  $('walkNow').classList.toggle('on', walk.which === 'now')
  $('walkBetter').classList.toggle('on', walk.which === 'better')
  $('walkBetter').hidden = !walk.lines.better
  if (walk.lines.better) $('walkBetter').textContent = walk.lines.better.title
  $('walkSteps').replaceChildren(
    ...line.steps.map((s, i) => {
      const li = document.createElement('li')
      li.className = i === walk.step ? 'on' : i < walk.step ? 'done' : ''
      const san = document.createElement('b')
      san.textContent = moveNumber(s.move) + s.move.san
      const text = document.createElement('span')
      text.textContent = s.text
      li.append(san, text)
      li.onclick = () => go(i)
      return li
    }),
  )
  const last = walk.step === line.steps.length - 1
  $('walkResult').textContent = last
    ? `At the end of this line: ${materialText(line.steps.at(-1).move.after)}`
    : ''
  $('walkCount').textContent = `${walk.step + 1} / ${line.steps.length}`
  $('walkPrev').disabled = walk.step === 0
  $('walkNext').disabled = last
  offer.show(line.steps[walk.step].move)
  $('walkSteps').children[walk.step]?.scrollIntoView({ block: 'nearest' })
}

function go(i) {
  walk.step = Math.max(0, Math.min(i, walk.lines[walk.which].steps.length - 1))
  render()
}

export function stepWalk(delta) {
  if (walk) go(walk.step + delta)
}

export function closeWalk(quiet) {
  if (!walk) return
  walk = null
  $('walk').hidden = true
  $('seeMoves').hidden = !offer
  if (!quiet) offer?.show(null)
}

export function setupWalk() {
  $('seeMoves').onclick = () => offer && start('now')
  $('walkNow').onclick = () => start('now')
  $('walkBetter').onclick = () => start('better')
  $('walkPrev').onclick = () => stepWalk(-1)
  $('walkNext').onclick = () => stepWalk(1)
  $('walkClose').onclick = () => closeWalk()
  icons()
}
