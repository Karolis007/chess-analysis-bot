// Move grade badges, drawn to match the familiar review style: a filled
// circle in the grade color with a slightly darker lower edge, and a bold
// white glyph. Colors come from the grade classes via currentColor.
const exclaim = (x) => `<path d="M${x - 6} 22h12l-2.2 37h-7.6z"/><rect x="${x - 6}" y="65" width="12" height="12" rx="1.5"/>`
const question = (x) =>
  `<path d="M${x - 12} 37c0-9 6-15 13-15s13 5 13 12c0 6-3 9-7 12-3 2-4 4-4 7v6h-11v-7c0-5 2-8 6-11 3-2 4-4 4-6s-1-3-3-3-3 1-3 4z"/><rect x="${x - 5}" y="65" width="12" height="12" rx="1.5"/>`
const star = (() => {
  const points = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 13.5 : 30,
      a = (Math.PI / 5) * i - Math.PI / 2
    points.push((50 + r * Math.cos(a)).toFixed(1) + ',' + (53 + r * Math.sin(a)).toFixed(1))
  }
  return `<polygon stroke="#fff" stroke-width="3" stroke-linejoin="round" points="${points.join(' ')}"/>`
})()
const glyphs = {
  Brilliant: exclaim(37) + exclaim(63),
  Great: exclaim(50),
  Tricky: exclaim(35) + question(62),
  Book:
    '<path d="M22 31c10-3 20-2 26 3v40c-6-5-16-6-26-3z"/><path d="M78 31c-10-3-20-2-26 3v40c6-5 16-6 26-3z"/>',
  Best: star,
  // Not a grade: marks the Skills row of the summary.
  Skill: star,
  Excellent:
    '<rect x="23" y="47" width="12" height="28" rx="2"/><path d="M39 47l11-20c3-5 11-3 10 3l-2 12h14c5 0 8 4 7 9l-4 18c-1 4-4 6-8 6H39z"/>',
  Good: '<path d="M24 51l16 16 35-35" fill="none" stroke="#fff" stroke-width="15"/>',
  Inaccuracy: question(38) + exclaim(65),
  Mistake: question(51),
  Miss: '<path d="M31 31l38 38M69 31L31 69" fill="none" stroke="#fff" stroke-width="14"/>',
  Blunder: question(37) + question(64),
}

export function gradeIcon(label) {
  const glyph = glyphs[label]
  if (!glyph) return null
  const tmp = document.createElement('div')
  tmp.innerHTML =
    '<svg class="grade" viewBox="0 0 100 100" aria-hidden="true">' +
    '<circle cx="50" cy="51.5" r="48.5" fill="currentColor"/>' +
    '<circle cx="50" cy="51.5" r="48.5" fill="#000" opacity=".22"/>' +
    '<circle cx="50" cy="48.5" r="48.5" fill="currentColor"/>' +
    '<g fill="#fff">' + glyph + '</g></svg>'
  return tmp.firstChild
}
