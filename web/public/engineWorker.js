// Runs the full Stockfish with less memory. The stock build embeds its 94 MB network in the program,
// unpacks it at startup and never reads the embedded copy again, yet every engine keeps both.
// One worker unpacks the network and hands over a copy of its memory without the leftovers.
// Every other engine starts from that copy. See engineLoader.js.
const engine = '/fish.js'
const page = 65536
const large = 1 << 20
const load = WebAssembly.instantiateStreaming
const empty = new Uint8Array([0, 0x41, 0, 0x0b, 0])

function reader(bytes, at) {
  return {
    at,
    // LEB128, the variable-length integers used throughout the WASM format.
    number() {
      let value = 0
      for (let shift = 0; ; shift += 7) {
        const byte = bytes[this.at++]
        value += (byte & 127) * 2 ** shift
        if (byte < 128) return value
      }
    },
  }
}
function leb(value) {
  const out = []
  do {
    const rest = Math.floor(value / 128)
    out.push((value % 128) + (rest ? 128 : 0))
    value = rest
  } while (value)
  return out
}
function dataSection(bytes) {
  const read = reader(bytes, 8)
  while (read.at < bytes.length) {
    const start = read.at
    const id = bytes[read.at++]
    const size = read.number()
    const end = read.at + size
    if (id === 11) return { start, end, body: read.at }
    read.at = end
  }
  throw Error('No data section')
}
function segments(bytes, body) {
  const read = reader(bytes, body)
  return Array.from({ length: read.number() }, () => {
    const start = read.at
    // An active segment for memory 0, placed by a constant: flag 0, i32.const <offset>, end.
    if (bytes[read.at++] !== 0 || bytes[read.at++] !== 0x41) throw Error('Unknown data segment')
    const offset = read.number()
    read.at++
    const size = read.number()
    const data = read.at
    read.at += size
    return { start, offset, size, data, end: read.at }
  })
}
// Split the program into a small module and the embedded network's data.
function split(bytes) {
  const section = dataSection(bytes)
  const all = segments(bytes, section.body)
  const big = all.filter((s) => s.size > large)
  if (!big.length) throw Error('No embedded network')
  const from = big[0].offset
  const to = big.at(-1).offset + big.at(-1).size
  const network = all.filter((s) => s.offset >= from && s.offset < to)
  // Keep the segment count, which the program declares elsewhere too, by leaving empty ones behind.
  const kept = all.map((s) => (network.includes(s) ? empty : bytes.subarray(s.start, s.end)))
  const count = leb(all.length)
  const size = kept.reduce((sum, s) => sum + s.length, count.length)
  const parts = [
    bytes.subarray(0, section.start),
    new Uint8Array([11, ...leb(size), ...count]),
    ...kept,
    bytes.subarray(section.end),
  ]
  return { program: new Blob(parts), network, from, to }
}
async function unpack(response, imports) {
  const bytes = new Uint8Array(await response.arrayBuffer())
  const { program, network, from, to } = split(bytes)
  const module = await WebAssembly.compile(await program.arrayBuffer())
  const instance = await WebAssembly.instantiate(module, imports)
  const memory = memoryOf(instance)
  const target = new Uint8Array(memory.buffer)
  for (const s of network) target.set(bytes.subarray(s.data, s.data + s.size), s.offset)
  return { module, instance, memory, from: Math.ceil(from / page), to: Math.floor(to / page) }
}
const memoryOf = (instance) =>
  Object.values(instance.exports).find((value) => value instanceof WebAssembly.Memory)

// Copy every page in use, leaving out the embedded network.
function snapshot({ module, memory, from, to }) {
  const words = new BigUint64Array(memory.buffer)
  const pages = []
  for (let i = 0; i < memory.buffer.byteLength / page; i++) {
    if (i >= from && i < to) continue
    if (words.subarray((i * page) / 8, ((i + 1) * page) / 8).some((word) => word)) pages.push(i)
  }
  const data = new Uint8Array(pages.length * page)
  const source = new Uint8Array(memory.buffer)
  pages.forEach((p, i) => data.set(source.subarray(p * page, (p + 1) * page), i * page))
  return { module, pages, size: memory.buffer.byteLength / page, buffer: data.buffer }
}
async function restore({ module, pages, size, buffer }, imports) {
  const instance = await WebAssembly.instantiate(module, imports)
  const memory = memoryOf(instance)
  memory.grow(size - memory.buffer.byteLength / page)
  const target = new Uint8Array(memory.buffer)
  pages.forEach((p, i) => target.set(new Uint8Array(buffer, i * page, page), p * page))
  // The copied memory is already initialized, so skip the constructors (u) and main (v).
  return { module, instance: { exports: { ...instance.exports, u() {}, v: () => 0 } } }
}

const share = (copy, port) => port.postMessage(copy, [copy.buffer])

function prepare(port) {
  let engineState
  WebAssembly.instantiateStreaming = async (response, imports) => {
    try {
      return (engineState = await unpack(await response, imports))
    } catch (error) {
      port.postMessage(null)
      throw error
    }
  }
  self.postMessage = (line) => {
    if (line === 'uciok') setTimeout(() => self.onmessage({ data: 'isready' }))
    // Copy once the engine is idle. It is still printing this line while the call runs.
    if (line === 'readyok') setTimeout(() => share(snapshot(engineState), port))
  }
  importScripts(engine)
  self.onmessage({ data: 'uci' })
}
// The engine script swallows load errors. Rethrow outside its promise so the page hears about it.
function crash(error) {
  setTimeout(() => {
    throw error
  })
  throw error
}
function start(copy, port) {
  const network = self.fetch
  self.fetch = async () => new Response('')
  WebAssembly.instantiateStreaming = async (_, imports) => {
    const result = await restore(copy, imports).catch(crash)
    self.fetch = network
    WebAssembly.instantiateStreaming = load
    share(copy, port)
    copy = null
    return result
  }
  importScripts(engine)
}

// Commands can arrive before the engine's memory does.
const early = []
self.onmessage = ({ data }) => {
  if (typeof data === 'string') return early.push(data)
  self.onmessage = null
  if (data.prepare) return prepare(data.port)
  if (data.copy) start(data.copy, data.port)
  else importScripts(engine)
  early.forEach((command) => self.onmessage({ data: command }))
}
