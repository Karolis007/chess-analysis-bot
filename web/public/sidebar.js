// Collapsible left sidebar. The collapsed state is set on <html> before paint (inline
// script in index.html) and saved in localStorage 'tempo.sidebar'.
import { $, el } from './ui.js'

const KEY = 'tempo.sidebar'
const root = document.documentElement
const collapsed = () => root.classList.contains('rail')

function label() {
  const button = $('collapse')
  button.setAttribute('aria-label', collapsed() ? 'Expand sidebar' : 'Collapse sidebar')
  button.setAttribute('aria-expanded', String(!collapsed()))
}

function toggle() {
  root.classList.toggle('rail')
  localStorage.setItem(KEY, collapsed() ? 'collapsed' : 'open')
  label()
  // The board size depends on the sidebar width; let anything sized in JS re-measure.
  setTimeout(() => window.dispatchEvent(new Event('resize')), 260)
}

// Names each icon in a bubble while the sidebar is collapsed and the labels are hidden.
function setupTips() {
  const tip = el('div', '', 'rail-tip')
  tip.ariaHidden = 'true'
  document.body.append(tip)
  const hide = () => tip.classList.remove('on')
  const show = (button) => {
    if (!collapsed() || button.getAttribute('aria-expanded') === 'true') return hide()
    const box = button.getBoundingClientRect()
    tip.textContent = button.ariaLabel || button.textContent.trim()
    tip.style.top = box.top + box.height / 2 + 'px'
    tip.classList.add('on')
  }
  for (const button of $('sidebar').querySelectorAll('nav button, #openAccount, #collapse, #gear')) {
    button.addEventListener('pointerenter', () => show(button))
    button.addEventListener('focus', () => button.matches(':focus-visible') && show(button))
    for (const event of ['pointerleave', 'blur', 'click']) button.addEventListener(event, hide)
  }
}

export function setupSidebar() {
  label()
  $('collapse').onclick = toggle
  setupTips()
}
