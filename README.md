# Tempo

Review completed Chess.com games with Stockfish 19 running in your browser. Compare both players’ accuracy, find the moves that changed the evaluation, and play through alternative lines on the board.

![Tempo showing the Opera Game, a missed defense and three candidate moves](docs/tempo.png)

## Recent features

Completed reviews are saved automatically in IndexedDB in this browser profile. Reopening the same starting position and moves with the same engine settings restores the saved analysis. Interrupted reviews run again. Clearing site data removes saved reviews.

- Eight Chess.com sounds for moves, review start and game end
- A quick Stockfish pass followed by full analysis, with critical positions checked first
- An animated advantage graph and optional top moves
- **Start review** appears when refinement finishes
- Drag-and-drop and touch practice with legal move hints, promotion choices and live engine suggestions
- A lighter practice board that returns to the recorded move with either navigation arrow
- Chess.com profile pictures with initials as a fallback
- A full evaluation bar and a 1-0 or 0-1 result at checkmate
- One-sentence tips from Mako, the coach

## Quick start

Install [Node.js](https://nodejs.org/) 22 or newer with npm, then run the following commands.

```sh
git clone https://github.com/Karolis007/chess-analysis-bot.git
cd chess-analysis-bot/web
npm ci
npm start
```

Open [Tempo](http://127.0.0.1:4321/) and leave the server running. On Windows, you can also double-click **web/Start Tempo.cmd** after installing dependencies.

## Desktop app (trial)

The project has two versions that share the same screens:

- `web/` runs in a browser through a small local server.
- `tauri/` packs `web/public` into an installable app with its own window. It needs no server.

Building the desktop app on Windows takes [Rust](https://rustup.rs/) and the Visual Studio C++ build tools. Run `npm ci` in `web`, then:

```sh
cd tauri
npm ci
npm run build
```

The installer is written to `release/bundle/nsis` in the Cargo target folder. Use `npm run dev` to try changes without installing. Edit the screens in `web/public`; `tauri/ui` is a generated copy.

To update the Tempo already installed on this PC, push to `main` and run `npm run release` in `tauri` (about 5 minutes). It builds the pushed `main` in a separate checkout and swaps the result into the installed folder, so the existing shortcut opens the new version. It never opens or closes Tempo; a window that is already open changes the next time it is opened. `build.txt` in the installed folder names the commit it was built from.

On Windows the first build downloads the official Stockfish 19 (81 MB) and checks its published hash. The app runs that program instead of the browser build. It's faster, and its copies share one neural network in memory.

The desktop app keeps your games, reviews, training progress and settings in `%LOCALAPPDATA%\com.tempochess.desktop`, so clearing browser data leaves them alone. It does not import anything saved in the browser version.

## Train with Mako

Load your Chess.com username and open **Training**. Choose a date range and select **Begin scan** when you’re ready. Loading games or opening Training leaves the scanner idle. You can try a sample without an account. Sample attempts stay out of your progress.

- **My plan** suggests a lesson based on the cost, frequency and age of your mistakes. The date menu starts at All time. Choose a rolling period or select the first and last days on the calendar. Older games can still supply practice positions.
- **Weaknesses** shows affected games. Two or more distinct games establish a recurring pattern. A single example is available for practice while Tempo looks for more.
- **Lessons & puzzles** lets you pick a topic. Try a move, compare lines with Mako, then practice on other games, checked examples and legal variations. Tempo labels repeats as reviews when new examples run out.
- **Progress** compares first attempts on unfamiliar puzzles with detected chances in games played before and after your first practice. Results are grouped by time control. Games without an identified opportunity are excluded.

Tempo currently looks for 15 specific decisions across tactics, opening play, middlegame strategy, positional play, defense, endgames and converting advantages. These are estimates based on selected Stockfish lines. Some mistakes have no confident explanation and will not appear. Large histories take time. You can start practicing while results are partial.

Once started, the scan runs in the background while Tempo is open. Closing Tempo stops it. The Training button in the sidebar shows its progress on every page. Each game is saved by username as soon as it's scanned and is never scanned again, along with attempts and date preferences. Select **Continue scan** to check remaining or new games after reopening. A suspended tab can pause scanning. Clearing site data removes local progress. If the archive is incomplete, use **Games → Refresh**. Use **Retry failed games** for an interrupted engine search.

## Review a game

1. Explore the included 1858 Opera Game or enter a Chess.com username. Public games load one month at a time, newest first.
2. Search by opponent or opening and filter by result or time control. Select a standard chess game to open its summary.
3. Compare move counts, accuracy and the evaluation graph. Once refinement finishes, choose **Start review** to inspect individual moves.
4. Use the magnifier in the summary or review to compare the played move with the best move and up to three more candidates. Tempo searches for the fourth candidate on demand and keeps it while the game is open. Select a line to preview it, use the arrow keys to step through it, and press **Escape** to return to the game.

Positive scores favor White. Negative scores favor Black. **M** indicates forced mate. Select or hover over any move to see its grade. The move list marks the end of the opening book, key best moves, special grades and serious errors. Inaccuracies appear in amber. The summary counts every grade.

The gear in the top right opens a menu with a **Sound** switch and a **Theme** window. Theme lets you pick a piece set and board colors with a live preview, and turn coordinates, last-move highlights, legal-move dots and piece animation on or off. Choices are saved in the browser.

The Sound switch toggles the [Chess.com default sounds](https://www.chess.com/forum/view/general/chessboard-sound-files?page=2) stored in `web/public/sounds/`. Starting a review plays the start cue. The last recorded move plays its move sound followed by the game-end cue. Check takes priority over promotion, castling, capture and regular moves. Self and opponent follow the selected account even after flipping the board. Going back plays just the move being undone.

Gold arrows show tactical ideas from the latest move. A pin points through the highlighted piece to the king or queen behind it. A fork shows both targets. A possible recapture can also highlight pawns that would double. Select a piece to clear the overlay while you move.

## Player profiles

**Player dashboard** opens from names and avatars in Games and Analysis. Choose a time control for results, rating history, accuracy and openings. Opponent dashboards initially fetch the latest three available months. Load older games to expand the window. Tempo and Chess.com accuracy use separate samples.

## Practice a variation

Each move you try gets a grade from Mako and a badge on the piece. Practice uses the review grading rules without opening-book labels and leaves the saved game unchanged.

In the review, drag a piece or select its starting and destination squares. Legal destinations appear on selection. Tempo adds a clickable branch under the corresponding move. Select a branch move to try another reply or use the arrows to step through that line. Select a recorded move or press Escape to return to the game. Branches stay available until you open another game or reload the page. Checkmate fills the evaluation bar with the winning color and shows the game result.

## Understanding accuracy

**Accuracy** uses each player’s [Chess.com Game Review score](https://support.chess.com/en/articles/8708970-how-is-accuracy-in-analysis-determined) when the public game archive provides it. Tempo shows the first decimal digit and retains the full value for the game rating estimate. Hover over a score to see its source.

When the archive has no score, **Accuracy** uses a local estimate. Tempo adapts the [Lichess accuracy method](https://lichess.org/page/accuracy). It combines a volatility-weighted mean across all scored moves with a harmonic mean (85% of the result) that floors individual scores at 20, so one disaster cannot sink a whole game. Phase percentages always use local averages. A dash indicates no sample.

**Move grades** are calculated locally using [Chess.com’s published expected-point bands](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc). Tempo adjusts the Lichess probability curve for the mover’s rating. The adjustment is strongest near equality and tapers off in decisive positions. Unknown ratings use the unadjusted curve. The local model and search depth can produce different grades from Chess.com, even for a game with imported accuracy.

- **Book** matches the opening sequence against the [Lichess opening collection](https://github.com/lichess-org/chess-openings) (CC0). The bundled SAN lines in `web/public/openings.js` come from the five ECO tables.
- **Brilliant** recognizes a sound piece offer in a competitive position. **Great** rewards a critical best move with a large gap to the next choice. Taking a piece is usually the obvious move, so it counts as Best instead.
- **Tricky** requires a distinct sacrifice or fork where the second-best reply loses at least ten percentage points of expected score. **Miss** flags a lost winning opportunity following an opponent’s error, or a missed mate in five or fewer unless you are still at least ten pawns ahead. If the move also leaves you clearly worse, it is a Mistake or Blunder instead.
- **Skills** counts each side’s good moves that used an idea Mako trains, such as a fork, a pin or a safe retreat, when another candidate was clearly worse. Recaptures don’t count. Chess.com’s Skills row follows its own unpublished rule, so the two can differ.
- Mako’s comment above the graph names the move after which the winner stayed ahead for good.
- An avoidable mate in three or fewer moves gets at least a **Mistake** warning even in an already lost position. Local accuracy still reflects the actual change in expected points.

**Game Rating** is a local estimate. It compares a player’s accuracy with a rating-based baseline. The baseline draws on [GM Larry Kaufman’s blitz and rapid study](https://www.chess.com/blog/hissha/accuracy-and-ratings-on-chess-com), with a small adjustment for color. For blitz, its level is set from eight of Chess.com’s Game Ratings. Formats outside blitz use the rapid baseline. Tempo rounds to 50 points and requires known ratings and ten non-book decisions per player, excluding forced moves and routine play in decided positions. This is a rough estimate. [Chess.com’s Game Rating](https://support.chess.com/en/articles/10773754-how-is-game-rating-calculated-in-game-review) uses a separate model.

| Category | Moves included |
| --- | --- |
| Opening | The first ten full moves, excluding endgame positions |
| Tactics | Captures, checks, promotions, mating lines and positions with at least 120 centipawns between the leading two choices |
| Strategy | Quiet middlegame moves outside the tactical category |
| Endgame | Positions with six or fewer combined material units, counting queens as four, rooks as two, and bishops and knights as one each |

Tactics can overlap other categories. See [the scoring implementation](web/public/stats.js) for the exact formula. Player ratings come from the game archive.

## Analysis and privacy

Tempo loads the full single-threaded [Stockfish 19](https://stockfishchess.org/blog/2026/stockfish-19/) build from the local server (about 95 MiB). The preliminary pass searches to depth 9 or 12,000 nodes per position. Its scores and move grades can change. The full pass prioritizes the selected move, swings, sacrifices and forced mates, then checks every remaining position using the original depth 15 or 300,000-node limit across three candidate lines. Depending on available hardware, one to three workers can run simultaneously. Practice lines are independent and use depth 13 or 80,000 nodes. Searches replay the game history to account for repetition. Tempo resets the engine between positions to keep results consistent when you jump ahead.

Coaching uses legal moves, board features and engine lines. For instance, it checks possible escapes and exchanges before calling a piece trapped. The exchange check looks ahead up to four captures on a square. Longer combinations and indirect defenses can still be missed.

The Node server listens on the local loopback interface. It requests public archives by username and month and looks up public profile countries and avatars for both players. Profile pictures are loaded directly from the Chess.com image host when available. No account password or API key is required. Downloaded games are saved in IndexedDB, so reopening Tempo shows them at once and only asks for months that can still change. The browser remembers the last username and sound preference in local storage. Public archives may lag behind play. Use **Refresh** to retry an incomplete import.

## Development

With the server running and Google Chrome installed, open a second terminal in the `web` folder.

```sh
npm test
```

The suite covers the engine version, scoring, forced mates and draws, tactical coaching, audio rendering, review navigation, narrow screens and a simulated multi-month archive.

## Credits

Tempo is an independent project and is not affiliated with Chess.com. Game records come from the [Chess.com Published Data API](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it).

- [Stockfish.js](https://github.com/nmrugg/stockfish.js) provides the WebAssembly engine under GPL-3.0. The upstream repository includes source and build instructions.
- [chess.js](https://github.com/jhlywa/chess.js) handles legal moves and PGN parsing under BSD-2-Clause.
- [flag-icons](https://github.com/lipis/flag-icons) provides local country flag SVGs under MIT.
- [Lucide](https://lucide.dev/license) provides interface icons under ISC and MIT.
- [Cburnett pieces](https://github.com/lichess-org/lila/tree/master/public/piece/cburnett) by Colin M. L. Burnett, via Lichess, are included unchanged under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The desktop icon (`tauri/icon.svg`) is a recolored version of the knight under the same license.
- The extra piece sets (`web/public/pieces/set-*.svg`) come unchanged from [Lichess](https://github.com/lichess-org/lila/blob/master/COPYING.md), which lists each author and license. Merida is GPLv2+; Chessnut is Apache 2.0; Fantasy, Celtic and Spatial are MIT; Shapes is CC BY-SA 4.0; Kiwen Suwi, Firi, Papercut and Totoy are CC BY 4.0; 8-Bit (rhosgfx) is CC0; Pirouetti, Pixel and Letters are AGPLv3+; Staunty, California, Cardinal, Maestro, Tatiana and IC Pieces are CC BY-NC-SA 4.0 (non-commercial); Alpha, Leipzig and Companion are free for personal use.
