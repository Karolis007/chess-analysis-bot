import { $, el } from './ui.js'

// Engine choices shared by Game Review and the analysis board.
export const engines = {
  full: { label: 'Stockfish 19 (100MB download)', name: 'Stockfish 19', url: '/fish.js' },
  lite: { label: 'Stockfish 19 Lite (2MB download)', name: 'Stockfish 19 Lite', url: '/fish-lite.js' },
}
// Game Review speed is the search time for each move; depth caps how far each move looks.
// Each move stops at whichever comes first. Chess.com's servers split ~1 sec over a game, but a
// single-threaded browser engine only reaches depth ~9 that way, so the budget here is per move.
export const strengths = {
  fast: { label: 'Fast (1 sec per move)', ms: 1000 },
  standard: { label: 'Standard (3 sec per move)', ms: 3000 },
  deep: { label: 'Deep (10 sec per move)', ms: 10000 },
  maximum: { label: 'Maximum (30 sec per move)', ms: 30000 },
}
export const topArrowCounts = { 0: 'Off', 1: 'Best move', 2: 'Top 2', 3: 'Top 3' }
export const toggles = { on: 'On', off: 'Off' }
export const depths = { 12: '12', 15: '15', 18: '18', 20: '20', 22: '22', 25: '25', 30: '30', 0: 'No limit' }
export const times = { 1: '1 sec', 2: '2 sec', 3: '3 sec', 5: '5 sec', 10: '10 sec', 30: '30 sec', 0: 'Unlimited' }
export const lineCounts = { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }

const defaults = { reviewEngine: 'full', strength: 'standard', depth: '20', topArrows: '0', bestArrow: 'on', engine: 'full', time: '3', lines: '3' }
const choices = { reviewEngine: engines, strength: strengths, depth: depths, topArrows: topArrowCounts, bestArrow: toggles, engine: engines, time: times, lines: lineCounts }
const key = 'tempo.settings'
const listeners = new Set()

function load() {
  let stored = {}
  try {
    stored = JSON.parse(localStorage.getItem(key)) || {}
  } catch {}
  const valid = Object.entries(stored).filter(([k, v]) => choices[k] && v in choices[k])
  return { ...defaults, ...Object.fromEntries(valid) }
}
export const settings = load()

export const reviewEngine = () => engines[settings.reviewEngine]
// "per-move" keeps shallow reviews saved under the old whole-game budget from being reused.
export const reviewProfile = () => settings.strength + ' per-move depth ' + settings.depth
// Each position gets the full speed budget, capped by the depth setting. The node cap stops
// a fast computer from spending time that no longer changes the grades (350,000 on Standard).
const nodesPerMs = 350 / 3
export function reviewLimit() {
  const ms = strengths[settings.strength].ms
  const depth = settings.depth !== '0' ? 'depth ' + settings.depth + ' ' : ''
  return 'go ' + depth + 'nodes ' + Math.round(ms * nodesPerMs) + ' movetime ' + ms
}
export const topArrowCount = () => Number(settings.topArrows)
export const showBestArrow = () => settings.bestArrow === 'on'
export const analysisEngine = () => engines[settings.engine]
// Milliseconds per position, or 0 for an unlimited search.
export const analysisTime = () => Number(settings.time) * 1000
export const analysisLines = () => Number(settings.lines)

export function onSettings(listener) {
  listeners.add(listener)
}
function save(name, value) {
  settings[name] = value
  localStorage.setItem(key, JSON.stringify(settings))
  listeners.forEach((listener) => listener(name))
}
function entriesFor(name) {
  const entries = Object.entries(choices[name])
  if (name === 'time' || name === 'depth') entries.push(entries.splice(entries.findIndex(([v]) => v === '0'), 1)[0])
  return entries.map(([value, entry]) => [value, typeof entry === 'string' ? entry : entry.label])
}
let openPick
// Custom dropdown: a trigger plus a listbox that expands from the field, upward when space is short.
function pick(field) {
  const name = field.dataset.name
  const entries = entriesFor(name)
  const trigger = el('button', '', 'trigger')
  trigger.type = 'button'
  trigger.setAttribute('aria-haspopup', 'listbox')
  trigger.setAttribute('aria-expanded', 'false')
  trigger.setAttribute('aria-labelledby', field.id + 'Label ' + field.id + 'Value')
  const value = el('span')
  value.id = field.id + 'Value'
  trigger.append(value, chevron())
  const list = el('ul', '', 'options')
  list.setAttribute('role', 'listbox')
  list.tabIndex = -1
  const items = entries.map(([v, label]) => {
    const item = el('li', label)
    item.setAttribute('role', 'option')
    item.dataset.value = v
    item.id = field.id + '-' + v
    item.append(check())
    item.onclick = () => choose(v)
    item.onmouseenter = () => mark(item)
    return item
  })
  list.append(...items)
  field.append(trigger, list)
  let active
  function mark(item) {
    active?.classList.remove('active')
    active = item
    item.classList.add('active')
    trigger.setAttribute('aria-activedescendant', item.id)
    item.scrollIntoView({ block: 'nearest' })
  }
  function paint() {
    value.textContent = entries.find(([v]) => v === settings[name])[1]
    items.forEach((item) => item.setAttribute('aria-selected', String(item.dataset.value === settings[name])))
  }
  function open() {
    if (openPick && openPick !== close) openPick()
    const box = trigger.getBoundingClientRect()
    const below = innerHeight - box.bottom
    field.classList.toggle('up', below < Math.min(list.scrollHeight, 280) + 16 && box.top > below)
    field.classList.add('open')
    trigger.setAttribute('aria-expanded', 'true')
    mark(items.find((item) => item.dataset.value === settings[name]))
    openPick = close
  }
  function close() {
    field.classList.remove('open')
    trigger.setAttribute('aria-expanded', 'false')
    if (openPick === close) openPick = null
  }
  function choose(v) {
    close()
    trigger.focus()
    if (v === settings[name]) return
    save(name, v)
    paint()
  }
  trigger.onclick = () => (field.classList.contains('open') ? close() : open())
  trigger.onkeydown = (e) => {
    const isOpen = field.classList.contains('open')
    const i = items.indexOf(active)
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault()
      e.stopPropagation()
      return close()
    }
    if (e.key === 'Tab') return close()
    if (!['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    if (!isOpen) return open()
    if (e.key === 'ArrowDown') mark(items[Math.min(i + 1, items.length - 1)])
    if (e.key === 'ArrowUp') mark(items[Math.max(i - 1, 0)])
    if (e.key === 'Home') mark(items[0])
    if (e.key === 'End') mark(items.at(-1))
    if (e.key === 'Enter' || e.key === ' ') choose(active.dataset.value)
  }
  paint()
}
function svg(path) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  node.setAttribute('viewBox', '0 0 24 24')
  node.setAttribute('aria-hidden', 'true')
  node.innerHTML = path
  return node
}
const chevron = () => svg('<path d="m6 9 6 6 6-6"/>')
const check = () => svg('<path d="M20 6 9 17l-5-5"/>')
export function setupSettings() {
  const dialog = $('settings')
  dialog.querySelectorAll('.dropdown').forEach(pick)
  $('openSettings').onclick = () => dialog.showModal()
  $('closeSettings').onclick = () => dialog.close()
  dialog.onclose = () => openPick?.()
  // Clicking outside an open dropdown closes it; clicking the backdrop closes the modal.
  dialog.onpointerdown = (e) => {
    if (openPick && !e.target.closest('.dropdown.open')) openPick()
  }
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close()
  }
}
