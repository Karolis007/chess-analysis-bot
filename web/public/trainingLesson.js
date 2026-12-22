import { Chess } from 'chess.js'
import { $, el, button, icons, toTop } from './ui.js'
import { idea, side } from './coachIdeas.js'
import { skills, lineMoves } from './trainingSkills.js'
import { positionKey } from './trainingHistory.js'
import { TrainingSearch, gradeMove } from './trainingSearch.js'
import { nextPuzzle } from './trainingPuzzles.js'
import { practiceBoard } from './trainingBoard.js'
import { teachingPoint } from './trainingCoach.js'

function explain(m, prev) {
  const reason = idea(m, prev)
  return reason ? m.san + ' ' + reason + '.' : side(m.color) + ' plays ' + m.san + '.'
}

function lineText(item) {
  const [first, reply] = lineMoves(item.fen, item.weak.pv.slice(0, 2))
  if (item.skill === 'mate')
    return 'You played ' + first.san + ' and missed an immediate checkmate.'
  const lead = item.played ? 'You played ' + first.san + '.' : 'Consider ' + first.san + '.'
  return reply ? lead + ' One possible reply is ' + reply.san + '.' : lead
}

export class Lesson {
  panel = $('lessonPanel')
  board = practiceBoard((move, dragged) => this.answer(move, dragged))
  search = new TrainingSearch()
  active = false
  token = 0
  constructor(actions) {
    this.actions = actions
    $('lessonBack').onclick = () => this.close()
  }
  close() {
    this.token++
    this.active = false
    this.search.stop()
    this.board.clear()
    $('lesson').hidden = true
    $('trainingHome').hidden = false
    this.actions.exit()
  }
  start(group, puzzles = false) {
    this.active = true
    this.demo = !!group.demo
    this.id = group.id
    this.group = group
    this.used = new Set(group.stats.log.map((a) => a.key))
    $('trainingHome').hidden = true
    $('lesson').hidden = false
    toTop()
    const item = group.current.find((e) => !this.used.has(positionKey(e.fen))) || group.current[0]
    this.load(item, true)
    if (puzzles) this.next()
  }
  load(item, lesson) {
    this.item = item
    this.guided = lesson
    this.hint = false
    this.tries = 0
    this.completed = false
    this.busy = false
    this.board.reset(item.fen, true)
    this.prompt()
  }
  heading(title, detail) {
    const mode = this.guided ? 'Lesson' : 'Puzzle'
    const name = el('h2', 'Mako · ' + mode)
    const icon = el('i')
    icon.dataset.lucide = 'graduation-cap'
    name.prepend(icon)
    const who =
      this.item.source ||
      'vs ' +
        this.item.opponent +
        ' · ' +
        new Date(this.item.time).toLocaleDateString() +
        ' · Move ' +
        this.item.fen.split(' ')[5]
    this.panel.replaceChildren(name, el('h1', title), el('small', who), el('p', detail))
    icons()
  }
  buttons(...buttons) {
    const row = el('div', '', 'lesson-actions')
    row.append(...buttons)
    this.panel.append(row)
  }
  prompt() {
    const [title, , tip] = skills[this.item.skill]
    const turn = side(new Chess(this.item.fen).turn()) + ' to move'
    this.heading(this.guided ? title : turn, this.guided ? tip : 'Find a strong move.')
    if (this.guided) {
      if (this.item.played) {
        const played = new Chess(this.item.fen).move(this.item.played)
        this.panel.append(el('p', 'You played ' + played.san + '. What would you play now?'))
      }
      this.panel.append(el('b', turn))
    }
    if (this.hint) {
      const start = this.item.good.pv[0].slice(0, 2)
      this.panel.append(
        el('p', (this.guided ? '' : tip + ' ') + 'Look at the piece on ' + start + '.'),
      )
      $('practiceBoard')
        .querySelector('[data-square="' + start + '"]')
        .classList.add('origin')
    }
    const hint = button('Hint', () => {
      this.hint = true
      this.prompt()
    })
    hint.disabled = this.hint
    this.buttons(
      hint,
      button('Show solution', () => this.reveal()),
    )
  }
  log(correct) {
    const key = positionKey(this.item.fen)
    this.used.add(key)
    const attempt = {
      key,
      skill: this.item.skill,
      lesson: this.guided,
      correct,
      fresh: !!this.item.fresh,
      hint: this.hint,
      retry: this.tries > 0,
    }
    if (this.demo) this.group.stats.log.push({ ...attempt, time: Date.now() })
    else this.actions.record(attempt)
    this.tries++
  }
  async answer(move, dragged) {
    if (this.busy || this.completed) return
    const token = ++this.token
    this.busy = true
    this.board.show(move, dragged)
    this.heading('Checking ' + move.san, 'Mako is checking the reply…')
    let result
    try {
      result = await gradeMove(this.item, move, this.search)
    } catch {}
    if (token !== this.token) return
    this.busy = false
    if (!result) {
      this.heading('No score', 'I couldn’t verify this move. Your score is unchanged.')
      this.buttons(
        button('Try again', () => this.retry()),
        button('Next puzzle', () => this.next(), 'accent'),
      )
      return
    }
    this.log(result.correct)
    if (result.correct) return this.finish(move, result.line)
    const reply = result.line?.pv[1]
    const detail = reply
      ? explain(new Chess(move.after).move(reply), move)
      : skills[this.item.skill][2]
    this.heading('Try another move', detail)
    this.buttons(
      button('Show solution', () => this.reveal()),
      button('Try again', () => this.retry(), 'accent'),
    )
  }
  retry() {
    this.board.reset(this.item.fen)
    this.prompt()
  }
  reveal() {
    if (!this.tries) this.log(false)
    const move = new Chess(this.item.fen).move(this.item.good.pv[0])
    this.board.show(move)
    this.finish(move, this.item.good, true)
  }
  finish(move, line, revealed = false) {
    this.completed = true
    this.heading(revealed ? 'Solution' : 'Well played', explain(move))
    const defense = ['guard', 'protect', 'prevent'].includes(this.item.skill)
    if (defense && this.item.weak) this.panel.append(el('p', lineText(this.item)))
    const tip = teachingPoint(this.item)
    if (tip && move.lan === this.item.good.pv[0]) this.panel.append(el('p', tip))
    else this.panel.append(el('small', skills[this.item.skill][2]))
    if (!defense && this.item.weak) this.panel.append(el('p', lineText(this.item)))
    const actions = []
    if (line.pv.length > 1 || this.item.weak)
      actions.push(button('See moves', () => this.walk(line)))
    this.buttons(
      ...actions,
      button('Next puzzle', () => this.next(), 'accent'),
    )
  }
  walk(line) {
    const moves = lineMoves(this.item.fen, line.pv.slice(0, 6))
    const better = line !== this.item.weak
    const show = (i) => {
      this.board.show(moves[i])
      this.heading(better ? 'Suggested line' : 'What can go wrong', explain(moves[i], moves[i - 1]))
      const bar = el('div', '', 'training-line')
      moves.forEach((m, j) => bar.append(button(m.san, () => show(j), j === i ? 'selected' : '')))
      this.panel.append(bar)
      const actions = []
      if (this.item.weak)
        actions.push(
          button(better ? 'Compare' : 'Better line', () =>
            this.walk(better ? this.item.weak : this.item.good),
          ),
        )
      this.buttons(
        ...actions,
        button('Next puzzle', () => this.next(), 'accent'),
      )
    }
    show(0)
  }
  async next() {
    const token = ++this.token
    this.busy = true
    this.heading('Preparing a puzzle', 'Checking possible solutions…')
    let group = this.demo ? this.group : this.actions.group(this.id) || this.group
    if (group.stats.returning && this.used.size % 2 === 0)
      group = this.actions.other(this.id) || group
    try {
      const puzzle = await nextPuzzle(group, this.search, this.used)
      if (token === this.token) this.load(puzzle, false)
    } catch {
      if (token !== this.token) return
      this.heading('Puzzle unavailable', 'The position could not be checked.')
      this.buttons(
        button('Back', () => this.close()),
        button('Retry', () => this.next(), 'accent'),
      )
    }
  }
}
