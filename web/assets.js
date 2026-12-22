// Third-party files the page loads, by URL path. Shared by the web server and the desktop build.
export const assets = new Map([
  ['/chess.js', 'chess.js/dist/esm/chess.js'],
  ['/icons.js', 'lucide/dist/umd/lucide.min.js'],
  ...['js', 'wasm'].map((ext) => ['/fish.' + ext, 'stockfish/bin/stockfish-19-single.' + ext]),
  ...['js', 'wasm'].map((ext) => ['/fish-lite.' + ext, 'stockfish/bin/stockfish-19-lite-single.' + ext]),
])
export const flags = 'flag-icons/flags/4x3/'
