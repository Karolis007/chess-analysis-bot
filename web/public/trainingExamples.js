// Teaching positions are separate from the player's statistics. The engine
// checks proposed moves again before serving a position.
export const examples = {
  mate: [
    '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
    '6k1/5ppp/8/8/8/8/6PP/4R1K1 w - - 0 1',
    '6k1/8/8/8/8/8/5PPP/r1R3K1 b - - 0 1',
  ],
  fork: ['3q3k/8/8/4N3/8/8/5PPP/6K1 w - - 0 1', 'r3k3/8/8/1N6/8/8/5PPP/6K1 w - - 0 1'],
  pin: ['4k3/4q3/8/8/8/6B1/6PP/R5K1 w - - 0 1', '4k3/4q3/8/8/8/8/5PPP/R4K2 w - - 0 24'],
  take: ['6k1/5ppp/8/3q4/8/2N5/5PPP/6K1 w - - 0 1'],
  guard: ['4r1k1/5p1p/6p1/8/8/8/5PPP/2R3K1 w - - 0 1'],
  prevent: ['4k3/5ppp/8/8/1n6/8/5PPP/R3K3 w Q - 0 1'],
  protect: ['6k1/5ppp/8/2p5/3N4/8/5PPP/6K1 w - - 0 1'],
  develop: [
    '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Nxe4 6. d4 b5 7. Bb3 d5 8. dxe5 Be6',
    '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+',
  ],
  castle: ['1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5'],
  break: [
    'r4rk1/pp3ppp/8/3p4/8/2N1P3/PP3PPP/R1Q2RK1 w - - 0 21',
    'r1bq1rk1/ppp2ppp/2nb1n2/4p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 11',
  ],
  file: ['r5k1/pp3ppp/2p5/8/8/2P5/PP3PPP/R5K1 w - - 0 21'],
  outpost: ['r4rk1/pp2qppp/8/2p1p3/2P1P3/2N5/PP2QPPP/R4RK1 w - - 0 20'],
  king: ['4k3/8/4K3/4P3/8/8/8/8 w - - 0 44', '8/4k3/8/3K4/3P4/8/8/8 w - - 0 45'],
  race: ['8/P7/8/8/8/5k2/7p/3K4 w - - 0 36', '8/8/1P6/8/4k3/7p/8/K7 w - - 0 42'],
  convert: [
    '4qk2/5ppp/8/8/8/8/5PPP/R3Q1K1 w - - 0 30',
    '4rk2/5ppp/8/8/8/8/3B1PPP/4R1K1 w - - 0 30',
  ],
}
