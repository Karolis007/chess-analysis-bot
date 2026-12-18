// Collapsible left sidebar. The collapsed state is set on <html> before paint (inline
// script in index.html) and saved in localStorage 'tempo.sidebar'.
import { $ } from './ui.js'

const KEY = 'tempo.sidebar'
const root = document.documentElement

function label(collapsed) {
  const button = $('collapse')
  const text = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  button.title = text
  button.setAttribute('aria-label', text)
  button.setAttribute('aria-pressed', String(collapsed))
}

function set(collapsed) {
  root.classList.toggle('rail', collapsed)
  localStorage.setItem(KEY, collapsed ? 'collapsed' : 'open')
  label(collapsed)
  // The board size depends on the sidebar width; let anything sized in JS re-measure.
  setTimeout(() => window.dispatchEvent(new Event('resize')), 240)
}

export function setupSidebar() {
  label(root.classList.contains('rail'))
  $('collapse').onclick = () => set(!root.classList.contains('rail'))
  // In the icon rail, the user icon opens the sidebar and focuses the username box.
  $('account').addEventListener('click', (e) => {
    if (!root.classList.contains('rail') || e.target.closest('button')) return
    set(false)
    $('username').focus()
  })
}
