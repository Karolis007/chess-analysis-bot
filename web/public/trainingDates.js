import { $, button, el, icons } from './ui.js'
import { ranges } from './trainingHistory.js'

const label = (d) =>
  new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
function dateLabel(range) {
  if (range.index !== 5) return ranges[range.index]
  return label(range.start) + ' – ' + label(range.end - 1)
}

export function datePicker(change) {
  const root = $('trainingDates')
  const trigger = button('', () => toggle(!root.classList.contains('open')))
  const pop = el('div', '', 'date-pop')
  const body = el('div')
  pop.append(body)
  root.append(trigger, pop)
  let range = {},
    month,
    start
  function toggle(open) {
    if (open) choices()
    root.classList.toggle('open', open)
    trigger.setAttribute('aria-expanded', open)
    pop.inert = !open
  }
  function set(value) {
    if (value === range) return
    range = value
    const icon = el('i')
    icon.dataset.lucide = 'calendar-days'
    trigger.replaceChildren(icon, el('span', dateLabel(value)))
    icons()
  }
  function choose(value) {
    set(value)
    change(value)
    toggle(false)
    trigger.focus()
  }
  function choices() {
    body.replaceChildren(
      ...ranges.map((text, index) =>
        button(
          text,
          () => {
            if (index !== 5) return choose({ index })
            month = day(new Date(range.end ? range.end - 1 : Date.now()))
            month.setDate(1)
            start = null
            calendar()
          },
          range.index === index ? 'selected' : '',
        ),
      ),
    )
  }
  function calendar() {
    const head = el('div', '', 'row')
    const step = (n) => {
      month.setMonth(month.getMonth() + n)
      calendar()
    }
    const next = button('›', () => step(1))
    next.ariaLabel = 'Next month'
    next.disabled = new Date(month.getFullYear(), month.getMonth() + 1, 1) > new Date()
    const prev = button('‹', () => step(-1))
    prev.ariaLabel = 'Previous month'
    head.append(
      prev,
      el('b', month.toLocaleDateString(undefined, { year: 'numeric', month: 'long' })),
      next,
    )
    const days = el('div', '', 'date-days')
    for (const name of ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']) days.append(el('small', name))
    for (let i = 0; i < month.getDay(); i++) days.append(el('span'))
    const d = day(month)
    while (d.getMonth() === month.getMonth()) {
      days.append(cell(+d))
      d.setDate(d.getDate() + 1)
    }
    body.replaceChildren(
      head,
      days,
      el('small', start == null ? 'Select the first day' : label(start) + ' · Select the last day'),
      button('Back', choices),
    )
  }
  function cell(time) {
    const b = button(
      String(new Date(time).getDate()),
      () => {
        if (start == null) {
          start = time
          calendar()
          return
        }
        const end = new Date(Math.max(start, time))
        end.setDate(end.getDate() + 1)
        choose({ index: 5, start: Math.min(time, start), end: +end })
      },
      start === time ? 'selected' : '',
    )
    b.ariaLabel = label(time)
    b.disabled = time > Date.now()
    return b
  }
  document.addEventListener('pointerdown', (e) => {
    if (!root.contains(e.target)) toggle(false)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('open')) {
      toggle(false)
      trigger.focus()
    }
  })
  root.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !root.contains(e.relatedTarget)) toggle(false)
  })
  toggle(false)
  set({ index: 0 })
  return set
}
