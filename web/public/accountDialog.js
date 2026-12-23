// Chess.com account modal, opened from the collapsed sidebar so the sidebar can stay closed.
import { $ } from './ui.js'
import { normalize } from './archive.js'
import { closeDialog } from './dialogs.js'

export function setupAccountDialog() {
  const dialog = $('accountDialog')
  const name = $('accountName')
  const error = $('accountError')
  const close = () => closeDialog(dialog)

  $('openAccount').onclick = () => {
    name.value = $('username').value
    error.hidden = true
    dialog.showModal()
    name.select()
  }
  $('cancelAccount').onclick = close
  dialog.onclick = (e) => {
    if (e.target === dialog) close()
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  name.oninput = () => (error.hidden = true)
  // The sidebar form owns loading; the modal only fills it in and submits it.
  $('accountForm').onsubmit = (e) => {
    e.preventDefault()
    try {
      $('username').value = normalize(name.value)
    } catch (problem) {
      error.textContent = problem.message
      error.hidden = false
      return
    }
    close()
    $('account').requestSubmit()
  }
}
