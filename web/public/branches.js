import { $, el, button } from './ui.js'

// Each recorded position owns a tree. Shared prefixes retain their engine lines.
export function rootFor(roots, ply, context) {
  if (!roots.has(ply)) roots.set(ply, { ply, context, lines: context.before, children: [] })
  return roots.get(ply)
}

export function continuation(parent, move) {
  let node = parent.children.find((child) => child.move.lan === move.lan)
  if (!node) {
    node = { parent, move, children: [] }
    parent.children.push(node)
  }
  parent.preferred = node
  return node
}

export function pathTo(node) {
  const path = []
  while (node.parent) {
    node.parent.preferred = node
    path.push(node)
    node = node.parent
  }
  return [node, ...path.reverse()]
}

function branchRow(start, select, depth) {
  const row = el('section', '', 'branch')
  row.style.setProperty('--indent', Math.min(depth, 3))
  const icon = lucide.createElement(lucide.icons.GitBranch)
  icon.setAttribute('aria-hidden', 'true')
  row.append(icon)
  let node = start
  while (node) {
    const entry = node
    const { move } = entry
    const number = move.before.split(' ')[5]
    const prefix = move.color === 'w' ? number + '. ' : node === start ? number + '... ' : ''
    entry.button = button(prefix + move.san, () => select(entry))
    entry.button.title = entry.label || move.san
    row.append(entry.button)
    if (node.children.length !== 1) break
    node = node.children[0]
  }
  return [row, ...node.children.flatMap((child) => branchRow(child, select, depth + 1))]
}

export function showBranch(root, current, select) {
  if (!root.container) {
    root.container = el('section', '', 'branches')
    const turn = $('ply' + (root.ply + 1)) || $('ply' + root.ply)
    turn.parentElement.after(root.container)
  }
  if (!current.button) {
    root.container.replaceChildren(...root.children.flatMap((node) => branchRow(node, select, 0)))
  }
  current.button.title = current.label || current.move.san
  highlight(current.button)
}

export function highlight(target) {
  const list = $('moves')
  list.querySelector('.current')?.classList.remove('current')
  if (!target) {
    list.scrollTop = 0
    return
  }
  target.classList.add('current')
  const top = target.offsetTop
  if (top < list.scrollTop || top + target.offsetHeight > list.scrollTop + list.clientHeight)
    list.scrollTop = top + (target.offsetHeight - list.clientHeight) / 2
}
