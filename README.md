# Tempo

Review completed Chess.com games with Stockfish 18 running in your browser. Compare both players’ accuracy, find the moves that changed the evaluation, and play through alternative lines on the board.

![Tempo showing the Opera Game, a missed defense and three candidate moves](docs/tempo.png)

## Quick start

Install [Node.js](https://nodejs.org/) 22 or newer with npm, then run the following commands.

```sh
git clone https://github.com/Karolis007/chess-analysis-bot.git
cd chess-analysis-bot
npm ci
npm start
```

Open [Tempo](http://127.0.0.1:4321/) and leave the server running. On Windows, you can also double-click **Start Tempo.cmd** after installing dependencies.

## Review a game

1. Explore the included 1858 Opera Game or enter a Chess.com username. Public games load one month at a time, newest first.
2. Search by opponent or opening and filter by result or time control. Select a standard chess game to open its summary.
3. Compare move counts, accuracy and the evaluation graph. Choose **Start review** to inspect individual moves while analysis continues.
4. Select a move to see coaching notes and up to three alternatives from the position before it. Select a line to preview it, use the arrow keys to step through it, and press **Escape** to return to the game.

Positive scores favor White. Negative scores favor Black. **M** indicates forced mate. Move symbols and colors match the summary, and hovering over a symbol reveals its grade.

## Understanding accuracy

**Accuracy** is calculated locally from Stockfish analysis. The ratings beside the board come from the archived game. Flags reflect current public profile countries when available. The separate game rating is a performance estimate.

Tempo adapts the [Lichess accuracy method](https://lichess.org/page/accuracy) with a steeper logistic win-chance curve (0.0043 per centipawn). The result can differ substantially from other services, especially in short games. Overall accuracy combines a volatility-weighted mean with a harmonic mean that floors individual scores at 5 for that calculation. It excludes forced moves and routine moves scoring at least 95 when all candidate lines favor one side by over 97%. If every move is excluded, it uses all scored moves. Phase percentages are simple averages over qualifying moves. A dash indicates no sample.

The six standard grades use [Chess.com’s published expected-point bands](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc) with Tempo’s own probability estimates. The special grades use local rules.

- **Book** matches the opening sequence against the [Lichess opening collection](https://github.com/lichess-org/chess-openings) (CC0). The bundled SAN lines in `public/openings.js` come from the five ECO tables.
- **Brilliant** recognizes a sound piece offer in a competitive position. **Great** rewards a critical best move with a large gap to the next choice.
- **Tricky** requires a distinct sacrifice or fork where the second-best reply loses at least ten percentage points of expected score. **Miss** flags a lost winning opportunity following an opponent’s error.

**Estimated game rating** is a rough one-game comparison. It appears after both players have at least ten non-book decisions and known ratings. A result weight of 50%, relative Tempo accuracy weight of 35% and prior rating expectation weight of 15% produce a score that is converted to a rating relative to the opponent and rounded to 50 points. It has not been calibrated against a population. [Chess.com’s Game Rating](https://support.chess.com/en/articles/10773754-how-is-game-rating-calculated-in-game-review) uses a separate model.

| Category | Moves included |
| --- | --- |
| Opening | The first ten full moves, excluding endgame positions |
| Tactics | Captures, checks, promotions, mating lines and positions with at least 120 centipawns between the leading two choices |
| Strategy | Quiet middlegame moves outside the tactical category |
| Endgame | Positions with six or fewer combined material units, counting queens as four, rooks as two, and bishops and knights as one each |

Tactics can overlap other categories. See [the scoring implementation](public/stats.js) for the exact formula. Player ratings come from the game archive.

## Analysis and privacy

Stockfish 18 Lite runs in a browser worker with a limit of 125,000 nodes or depth 16 per position. Results can change as analysis progresses. Searches start from individual positions and do not account for earlier repetitions. Coaching uses chess rules and engine lines. Scores and explanations can miss ideas and may differ from Chess.com’s own analysis.

The Node server listens on the local loopback interface. It requests public archives by username and month and looks up public profile countries for both players. No account password or API key is required. The browser remembers the last username in local storage. Public archives may lag behind play. Use **Refresh** to retry an incomplete import.

## Development

With the server running and Google Chrome installed, open a second terminal in the project directory.

```sh
npm test
```

The suite covers archive validation, evaluation signs, forced mates, accuracy estimates, review navigation, narrow screens and a simulated multi-month archive.

## Credits

Tempo is an independent project and is not affiliated with Chess.com. Game records come from the [Chess.com Published Data API](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it).

- [Stockfish.js](https://github.com/nmrugg/stockfish.js) provides the WebAssembly engine under GPL-3.0. The upstream repository includes source and build instructions.
- [chess.js](https://github.com/jhlywa/chess.js) handles legal moves and PGN parsing under BSD-2-Clause.
- [flag-icons](https://github.com/lipis/flag-icons) provides local country flag SVGs under MIT.
- [Lucide](https://lucide.dev/license) provides interface icons under ISC and MIT.
- [Cburnett pieces](https://github.com/lichess-org/lila/tree/master/public/piece/cburnett) by Colin M. L. Burnett, via Lichess, are included unchanged under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
