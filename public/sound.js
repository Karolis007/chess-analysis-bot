const preference = 'tempo.sound'
let enabled = true
let audio

// Each partial is [frequency in Hz, amplitude, decay time in seconds].
// Short, uneven resonances give the wooden tap a body and a crisp edge.
const wood = [
  [176, 0.11, 0.022],
  [364, 0.24, 0.016],
  [582, 0.17, 0.013],
  [1140, 0.15, 0.009],
  [1880, 0.12, 0.006],
  [3090, 0.09, 0.004],
]
const bell = [
  [784, 0.105, 0.078],
  [1570, 0.035, 0.051],
  [3124, 0.016, 0.025],
]

function synth(context, partials, duration, noise = 0) {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(rate * duration), rate)
  const samples = buffer.getChannelData(0)
  const attack = noise ? 0.00035 : 0.004
  let grain = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    let value = 0
    for (const [hz, amplitude, decay] of partials)
      value += amplitude * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay)
    if (noise) {
      grain = grain * 0.6 + (Math.random() - 0.5) * noise
      value += grain * Math.exp(-t / 0.004)
    }
    samples[i] = value * Math.min(1, t / attack, (duration - t) / 0.008)
  }
  return buffer
}

export function unlockSound() {
  if (!enabled || !globalThis.AudioContext) return
  try {
    if (!audio) {
      const context = new AudioContext()
      audio = { context, tap: synth(context, wood, 0.14, 0.36), chime: synth(context, bell, 0.48) }
    }
    if (audio.context.state !== 'running') audio.context.resume().catch(() => {})
  } catch {
    // A browser without an available audio device can still review games.
    audio = null
  }
}

function strike(buffer, delay, pitch, volume) {
  const { context } = audio
  const source = context.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = pitch
  const gain = context.createGain()
  gain.gain.value = volume
  source.connect(gain).connect(audio.active)
  source.start(context.currentTime + delay)
}

function fade() {
  audio?.active?.gain.setTargetAtTime(0, audio.context.currentTime, 0.004)
}

export function playMove(move) {
  unlockSound()
  if (!enabled || !audio) return
  fade()
  const { context, tap, chime } = audio
  audio.active = context.createGain()
  audio.active.connect(context.destination)
  if (!move) return strike(tap, 0, 0.86, 0.48)

  if (move.captured) {
    strike(tap, 0, 1.48, 0.68)
    strike(tap, 0.043, 0.81, 0.94)
  } else if (move.san.startsWith('O-O')) {
    strike(tap, 0, 0.89, 0.75)
    strike(tap, 0.092, 1.09, 0.72)
  } else {
    const pitch = move.piece === 'p' ? 1.09 : 0.96
    strike(tap, 0, pitch, 0.76)
    strike(tap, 0.011, pitch * 1.17, 0.17)
  }

  if (move.san.endsWith('#')) {
    strike(chime, 0.07, 0.75, 0.85)
    strike(chime, 0.19, 1, 0.95)
  } else if (move.promotion) {
    strike(chime, 0.07, 1, 0.8)
    strike(chime, 0.15, 1.5, 0.65)
  } else if (move.san.endsWith('+')) strike(chime, 0.068, 1.25, 0.85)
}

export function setupSound(button) {
  if (!globalThis.AudioContext) {
    button.hidden = true
    return
  }
  try {
    enabled = localStorage.getItem(preference) !== 'off'
  } catch {}
  function update() {
    button.setAttribute('aria-pressed', String(enabled))
    button.title = enabled ? 'Mute sounds' : 'Unmute sounds'
  }
  update()
  button.onclick = () => {
    enabled = !enabled
    update()
    if (enabled) playMove()
    else fade()
    try {
      localStorage.setItem(preference, enabled ? 'on' : 'off')
    } catch {}
  }
}
