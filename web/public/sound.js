const preference = 'tempo.sound'
const clips = [
  'move-self',
  'move-opponent',
  'capture',
  'castle',
  'promote',
  'move-check',
  'game-start',
  'game-end',
]
const buffers = new Map()
let enabled = true
let context
let current = []
let sequence = 0

// The archive player's side stays fixed even when the board is flipped.
export function cueFor(move, self = 'w') {
  if (!move) return null
  if (/[+#]$/.test(move.san)) return 'move-check'
  if (move.promotion) return 'promote'
  if (move.san.startsWith('O-O')) return 'castle'
  if (move.captured) return 'capture'
  return move.color === self ? 'move-self' : 'move-opponent'
}

function load(name, decoder) {
  if (!buffers.has(name)) {
    const pending = fetch('/sounds/' + name + '.mp3')
      .then((response) => {
        if (!response.ok) throw Error('Audio unavailable')
        return response.arrayBuffer()
      })
      .then((data) => decoder.decodeAudioData(data))
      .catch(() => {
        buffers.delete(name)
        return null
      })
    buffers.set(name, pending)
  }
  return buffers.get(name)
}

export function unlockSound() {
  if (!enabled || !globalThis.AudioContext) return
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') context.resume().catch(() => {})
  } catch {
    // A missing audio device should not interrupt review.
  }
}

function stop() {
  sequence++
  for (const source of current) source.stop()
  current = []
}

export function playStart() {
  return playClips(['game-start'])
}

export function playMove(move, self, ended = move?.san.endsWith('#')) {
  const cue = cueFor(move, self)
  if (!cue) return stop()
  return playClips(ended ? [cue, 'game-end'] : [cue])
}

async function playClips(names) {
  stop()
  if (!enabled) return
  unlockSound()
  if (!context) return
  const request = sequence
  const decoded = await Promise.all(names.map((name) => load(name, context)))
  if (request !== sequence || !enabled) return
  let when = context.currentTime
  for (const buffer of decoded.filter(Boolean)) {
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.start(when)
    current.push(source)
    when += buffer.duration
  }
}

export function setupSound(button) {
  if (!globalThis.AudioContext) {
    button.hidden = true
    return
  }
  try {
    enabled = localStorage.getItem(preference) !== 'off'
  } catch {}
  if (globalThis.OfflineAudioContext) {
    const decoder = new OfflineAudioContext(2, 1, 48000)
    for (const clip of clips) load(clip, decoder)
  }
  function update() {
    button.setAttribute('aria-pressed', String(enabled))
    button.title = enabled ? 'Mute sounds' : 'Unmute sounds'
  }
  update()
  button.onclick = () => {
    enabled = !enabled
    update()
    if (enabled) unlockSound()
    else stop()
    try {
      localStorage.setItem(preference, enabled ? 'on' : 'off')
    } catch {}
  }
}
