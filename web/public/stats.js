import { aggregate, chance, moveScore, weightsFor } from "./accuracy.js";
import { rootMate } from "./engine.js";
export const grades = {
  Brilliant: "!!",
  Great: "!",
  Tricky: "!?",
  Book: "☷",
  Best: "★",
  Excellent: "↑",
  Good: "✓",
  Inaccuracy: "?!",
  Mistake: "?",
  Miss: "×",
  Blunder: "??",
};
export const phases = ["Opening", "Tactics", "Strategy", "Endgame"];
// Compare candidates at the same search depth whenever possible. A proven
// result takes precedence over the initial estimate for the played move.
export function evaluate(move, lines, after, features = {}) {
  if (!move || !lines?.length || !after) return;
  const best = lines[0],
    same = lines.find((line) => line.pv[0] === move.lan);
  const sign = move.color === "w" ? 1 : -1;
  const expected = (line) => chance(sign * line.cp, features.rating);
  const proven = after.terminal || after.mate != null;
  const before = expected(best);
  const played = expected(proven ? after : same || after);
  const second = lines[1] ? expected(lines[1]) : null;
  const mate = move.san.endsWith("#");
  const tiedMate = best.mate != null && best.mate === rootMate(move, after);
  const sameScore = same?.cp === best.cp && (!proven || played >= before);
  const improved =
    !same && best.mate == null && sign * (after.cp - best.cp) >= 0;
  const optimal =
    sameScore || tiedMate || improved || mate || (lines.length === 1 && !!same);
  const loss = optimal ? 0 : Math.max(0, before - played);
  // Accuracy uses the neutral curve. The rating-adjusted curve is for grades only.
  const neutral = (line) => chance(sign * line.cp);
  const playedLine = proven ? after : same || after;
  let scoreLoss = optimal
    ? 0
    : Math.max(0, neutral(best) - neutral(playedLine));
  // Letting a short forced mate slip while winning is a Miss, even though barely
  // any win chance is lost. Still being ten pawns ahead makes it harmless.
  const missedMate =
    !optimal &&
    !mate &&
    best.mate * sign > 0 &&
    Math.abs(best.mate) <= 5 &&
    sign * after.cp < 1000 &&
    !(after.mate * sign > 0);
  // Win chance flattens out once a game is decided, so also grade on how much
  // evaluation was thrown away there (capped at ±10 so mating lines don't count).
  const capped = (cp) => sign * Math.max(-1000, Math.min(1000, cp));
  const decided = neutral(best) >= 0.9 || neutral(best) <= 0.1;
  const thrown =
    !optimal &&
    best.mate == null &&
    decided &&
    capped(best.cp) - capped(playedLine.cp) >= 150;
  // Accuracy only: once the game is decided, charge 2.5% of a point for every
  // pawn of evaluation given away (capped at ±20, so mates count as 20).
  // Without this, sloppy moves in won or lost games scored almost 100.
  const material = (cp) => sign * Math.max(-2000, Math.min(2000, cp));
  if (decided && !optimal)
    scoreLoss = Math.max(
      scoreLoss,
      (0.025 * Math.max(0, material(best.cp) - material(playedLine.cp))) / 100,
    );
  if (missedMate) scoreLoss = Math.max(scoreLoss, 0.2);
  else if (thrown) scoreLoss = Math.max(scoreLoss, 0.1);
  // Don't praise walking into a short mate, even when the position was
  // already lost. Keep the actual expected loss for the accuracy calculation.
  const allowsMate =
    best.mate == null && after.mate * sign < 0 && Math.abs(after.mate) <= 3;
  const label =
    !optimal && allowsMate && loss < 0.1
      ? "Mistake"
      : classify(
          { loss, optimal, before, played, second, missedMate, thrown },
          features,
        );
  const critical =
    !features.recapture && second != null && before - second >= 0.08;
  const key =
    mate || critical || missedMate || (features.opportunity && before >= 0.6);
  return { label, accuracy: moveScore(scoreLoss), key };
}
function classify(
  { loss, optimal, before, played, second, missedMate, thrown },
  f,
) {
  if (f.book && loss < 0.05) return "Book";
  const novice = f.rating < 1000;
  const alternative = optimal ? second : before;
  if (
    loss < 0.02 &&
    f.sacrifice &&
    !f.recapture &&
    played >= 0.45 &&
    second != null &&
    alternative < 0.8
  )
    return "Brilliant";
  const decisive = novice && f.opportunity ? 0.08 : novice ? 0.12 : 0.15;
  if (
    optimal &&
    !f.recapture &&
    // Taking a piece is usually the obvious move, so it is Best rather than Great.
    !f.takesPiece &&
    second != null &&
    before - second >= decisive &&
    before >= 0.4 &&
    second < (novice ? 0.75 : 0.65)
  )
    return "Great";
  if (optimal) return "Best";
  // Failing to punish the opponent's error: the chance was there and most of it was given back.
  // If the move also leaves you clearly worse, it is graded as a Mistake or Blunder instead.
  const missed = missedMate || (f.opportunity && before >= 0.6 && loss >= 0.1);
  if (missed && played >= 0.43) return "Miss";
  if (thrown) return loss >= 0.2 ? "Blunder" : "Mistake";
  if (loss < 0.02) return "Excellent";
  if (loss < 0.1 && f.distinct && f.narrowReply && !f.retreat && !f.recapture)
    return "Tricky";
  if (loss < 0.05) return "Good";
  if (loss < 0.1) return "Inaccuracy";
  if (loss < 0.2) return "Mistake";
  return "Blunder";
}
export function assessment(positions, results, i) {
  const { move, features } = positions[i];
  const previous = results[i - 2]?.[0],
    best = results[i - 1]?.[0];
  if (!move || !best) return;
  const sign = move.color === "w" ? 1 : -1;
  const expected = (line) => chance(sign * line.cp, features?.rating);
  const opportunity = previous && expected(best) - expected(previous) >= 0.1;
  const [reply, alternative] = results[i] || [];
  const narrowReply =
    alternative && expected(alternative) - expected(reply) >= 0.1;
  const grade = evaluate(move, results[i - 1], reply, {
    ...features,
    opportunity,
    narrowReply,
  });
  if (grade?.label === "Book") grade.key = !positions[i + 1]?.features?.book;
  return grade;
}
function endgame(fen) {
  const weight = { q: 4, r: 2, b: 1, n: 1 };
  const pieces = fen.split(" ")[0].toLowerCase();
  return [...pieces].reduce((sum, p) => sum + (weight[p] || 0), 0) <= 6;
}
function matches(move, lines) {
  const late = endgame(move.before);
  const forcing =
    !!move.captured ||
    !!move.promotion ||
    /[+#]/.test(move.san) ||
    lines[0].mate != null;
  const gap = lines[1] && Math.abs(lines[0].cp - lines[1].cp) >= 120;
  const early = !late && Number(move.before.split(" ")[5]) <= 10;
  const tactical = forcing || gap;
  return [early, tactical, !early && !late && !tactical, late];
}
function side() {
  return {
    weights: [],
    decisions: 0,
    counts: {},
    plies: {},
    scores: {
      Accuracy: [],
      Opening: [],
      Tactics: [],
      Strategy: [],
      Endgame: [],
    },
  };
}
export function summarize(positions, results) {
  const weights = weightsFor(results);
  const players = { w: side(), b: side() };
  for (let i = 1; i < positions.length; i++) {
    const move = positions[i].move;
    const value = assessment(positions, results, i);
    if (!value) continue;
    const player = players[move.color];
    const { counts, scores } = player;
    // Book moves are graded but left out of accuracy, where they only pad short games.
    if (value.label === "Book") {
      counts.Book = (counts.Book || 0) + 1;
      (player.plies.Book ||= []).push(i);
      continue;
    }
    player.weights.push(weights[i]);
    const lines = results[i - 1];
    const locked =
      lines.every((line) => chance(line.cp) > 0.97) ||
      lines.every((line) => chance(line.cp) < 0.03);
    if (
      lines.length > 1 &&
      value.label !== "Book" &&
      (!locked || value.accuracy < 95)
    )
      player.decisions++;
    counts[value.label] = (counts[value.label] || 0) + 1;
    (player.plies[value.label] ||= []).push(i);
    scores.Accuracy.push(value.accuracy);
    matches(move, results[i - 1]).forEach((match, j) => {
      if (match) scores[phases[j]].push(value.accuracy);
    });
  }
  for (const p of Object.values(players))
    p.accuracy = aggregate(p.scores.Accuracy, p.weights);
  return [players.w, players.b];
}
export function average(values) {
  if (!values.length) return "—";
  return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1) + "%";
}
