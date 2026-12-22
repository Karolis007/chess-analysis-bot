// The desktop app has no Windows title bar, so it draws its own drag strip and window buttons.
// Tauri provides window.__TAURI__; in a browser it is missing and nothing is added.
import { $, el, button } from './ui.js'

function control(label, names, action) {
  const b = button('', action)
  b.title = label
  b.ariaLabel = label
  for (const name of names) {
    const icon = el('i')
    icon.dataset.lucide = name
    b.append(icon)
  }
  return b
}

export function setupWindowControls() {
  if (!window.__TAURI__) return
  const app = window.__TAURI__.window.getCurrentWindow()
  const strip = el('div', '', 'titlebar')
  const maximize = control('Maximize', ['square', 'copy'], () => app.toggleMaximize())
  const close = control('Close', ['x'], () => app.close())
  close.classList.add('close')
  strip.append(control('Minimize', ['minus'], () => app.minimize()), maximize, close)
  document.body.append(strip)

  strip.dataset.tauriDragRegion = ''
  $('sidebar').firstElementChild.dataset.tauriDragRegion = ''
  document.querySelector('.brand').dataset.tauriDragRegion = 'deep'

  async function sync() {
    const maximized = await app.isMaximized()
    maximize.classList.toggle('restore', maximized)
    maximize.title = maximize.ariaLabel = maximized ? 'Restore' : 'Maximize'
  }
  window.addEventListener('resize', sync)
  sync()
}
