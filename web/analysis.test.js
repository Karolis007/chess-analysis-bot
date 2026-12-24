import test from "node:test";
import assert from "node:assert/strict";
import { accuracyFor, aggregate, chance, performance } from "./public/accuracy.js";
import { parse } from "./public/chesslogic.js";
import { parseInfo, positionCommand, reconcile } from "./public/engine.js";
import { annotate } from "./public/motifs.js";
import { assessment, evaluate, summarize } from "./public/stats.js";
import { gameStory } from "./public/gameStory.js";
import { usedSkills } from "./public/reviewSkills.js";

const players = [
  { accuracy: 76.37, decisions: 35 },
  { accuracy: 83.34, decisions: 36 },
];
const line = (uci, cp) => ({ pv: [uci], cp });

test("accuracy is always Tempo’s own, even when chess.com archived a score", () => {
  const game = { accuracies: { white: 77.18, black: 82.95 } };
  assert.deepEqual(
    accuracyFor(game, players).map((v) => v.text),
    ["76.4%", "83.3%"],
  );
  assert.deepEqual(
    accuracyFor({}, players).map((v) => v.value),
    [76.37, 83.34],
  );
  assert.equal(
    accuracyFor({}, [{ accuracy: null }, { accuracy: 50 }])[0].text,
    "—",
  );
});

test("game estimates respond to the player’s own accuracy and the time control", () => {
  const game = {
    white: { rating: 565, result: "checkmated" },
    black: { rating: 640, result: "win" },
    time_class: "blitz",
    time_control: "180+2",
    accuracies: { white: 77.18, black: 82.95 },
  };
  const [white, black] = performance(game, players);
  assert.ok(white > 565 && white < black && black > 1000);
  // Player ratings, Tempo's accuracies and chess.com's Game Ratings for four 3+2 games.
  for (const [ratings, accuracies, expected] of [
    [[565, 640], [70.7, 80.4], [600, 1250]],
    [[606, 572], [72.1, 70.7], [850, 750]],
    [[542, 602], [58.5, 62.0], [100, 250]],
    [[581, 554], [81.2, 70.0], [1200, 650]],
  ]) {
    const [w, b] = ratings.map((rating) => ({ rating }));
    const real = performance(
      { ...game, white: w, black: b },
      accuracies.map((accuracy) => ({ accuracy, decisions: 30 })),
    );
    real.forEach((value, i) =>
      assert.ok(Math.abs(value - expected[i]) <= 100, real + " for " + expected),
    );
  }
  const steady = [players[0], { ...players[1], accuracy: 75 }];
  assert.ok(performance({ ...game, time_control: "180" }, steady)[1] > performance(game, steady)[1]);
  assert.ok(
    performance(game, [{ ...players[0], accuracy: 85 }, players[1]])[0] > white,
  );
});

test("search history ends at the selected ply, including a drawn repetition", () => {
  const positions = parse(
    "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2",
  );
  const start = "position fen " + positions[0].fen;
  assert.equal(positionCommand(positions, 0), start);
  assert.equal(positionCommand(positions, 3), start + " moves g1f3 g8f6 f3g1");
  assert.ok(positions[4].count > 0);
  assert.equal(positions.at(-1).count, 0);
  assert.equal(positions.at(-1).terminal, "threefold repetition");
});

test("a drawn terminal position overrides an optimistic evaluation", () => {
  const pgn =
    '[SetUp "1"]\n[FEN "k7/8/2K5/1Q6/8/8/8/8 w - - 0 1"]\n\n1. Qb6 1/2-1/2';
  const position = parse(pgn).at(-1);
  assert.equal(position.terminal, "stalemate");
  const root = [line("b5a5", 1000), line("b5b6", 999)];
  assert.equal(
    evaluate(position.move, root, { cp: 0, terminal: true }).label,
    "Blunder",
  );
});

test("a tied line scores Best while a search bound supplies no exact score", () => {
  const move = parse("1. e4")[1].move;
  const lines = [line("d2d4", 27), line(move.lan, 27)];
  assert.equal(evaluate(move, lines, { cp: 18 }).label, "Best");
  assert.equal(
    parseInfo(
      "info depth 12 seldepth 16 multipv 1 score cp 30 upperbound nodes 10 pv e2e4",
      1,
    ),
    undefined,
  );
});

test("equivalent mates count even outside MultiPV, but a slower mate is distinct", () => {
  const move = { color: "b", lan: "f6g5", san: "fxg5+" };
  const lines = ["h1c1", "h1h4", "h1h3"].map((m) => ({
    ...line(m, -99998),
    mate: -2,
  }));
  const reply = { ...line("f4f5", -99999), mate: -1 };
  assert.equal(evaluate(move, lines, reply).label, "Best");
  assert.equal(
    evaluate(move, lines, { ...reply, cp: -99998, mate: -2 }).label,
    "Excellent",
  );
  const results = [lines, [reply]];
  reconcile([{}, { move }], results, 1);
  assert.equal(results[0].length, 3);
  assert.ok(results[0].some((l) => l.pv[0] === move.lan && l.mate === -2));
});

test("an avoidable short mate is highlighted, costing only the evaluation left to lose", () => {
  const move = { color: "w", lan: "b1a3", san: "Na3" };
  const lines = [line("b1c3", -1800), line("b1a3", -1900)];
  const after = { cp: -99998, mate: -2 };
  const grade = evaluate(move, lines, after);
  assert.equal(grade.label, "Mistake");
  // Mates count as 20 pawns for accuracy, so going from -18 to mate costs 2 pawns.
  assert.ok(grade.accuracy > 60 && grade.accuracy < 90);
  assert.equal(evaluate(move, [lines[1]], after).label, "Best");
  assert.equal(evaluate(move, [line("b1c3", 0)], after).label, "Blunder");
});

test("rating changes the conversion of small advantages without changing the evaluation sign", () => {
  assert.ok(chance(100, 600) < chance(100, 2200));
  assert.ok(Math.abs(chance(250, 600) + chance(-250, 600) - 1) < 1e-12);
  assert.equal(chance(0, 1000), 0.5);
  assert.equal(chance(99998, 600), 1);
  const quiet = annotate(parse("1. e4 Nc6 2. Nf3 Ne5 3. Nxe5"));
  assert.equal(quiet.at(-1).features.recapture, false);
  const exchange = annotate(parse("1. e4 d5 2. exd5 Qxd5"));
  assert.equal(exchange.at(-1).features.recapture, true);
});

test("a tactical reply to a blunder can earn Great from Black’s perspective", () => {
  const pgn =
    '[SetUp "1"]\n[FEN "3rr1k1/p3qppp/1p6/1R1pP3/P1p1nB2/2P1Q1P1/2P2P1P/5RK1 w - - 2 20"]\n\n20. a5 g5';
  const positions = annotate(parse(pgn), {
    white: { rating: 565 },
    black: { rating: 640 },
  });
  const results = [
    [line("f1d1", -40), line("f2f3", -47)],
    [line("g7g5", -427), line("e7a3", -278)],
    [line("f4g5", -475)],
  ];
  assert.equal(assessment(positions, results, 1).label, "Blunder");
  assert.equal(assessment(positions, results, 2).label, "Great");
});

// Calibrated against chess.com's move-by-move review of terrible_prayer vs Youick.
test("failing to punish a blunder is a Miss once the chance reached 60%", () => {
  const move = { color: "b", lan: "c5c4", san: "c4" };
  const lines = [line("e4c3", -270), line("h7h6", 20)];
  const grade = evaluate(
    move,
    lines,
    { cp: 57 },
    { opportunity: true, rating: 640 },
  );
  assert.equal(grade.label, "Miss");
  assert.equal(
    evaluate(move, lines, { cp: 57 }, { rating: 640 }).label,
    "Blunder",
  );
});

// Calibrated against chess.com's review of hoerer2000 vs Youick (25.Rxg7 and 26...Nd2).
test("wasting a chance and ending up losing is a Blunder, not a Miss", () => {
  const move = { color: "b", lan: "e4d2", san: "Nd2" };
  const lines = [line("h8f8", -464), line("h8g8", -422)];
  const features = { opportunity: true, rating: 572 };
  assert.equal(evaluate(move, lines, { cp: 468 }, features).label, "Blunder");
  assert.equal(evaluate(move, lines, { cp: -10 }, features).label, "Miss");
});

test("one disastrous move does not sink a whole game's accuracy", () => {
  const steady = Array(24).fill(95);
  const weights = Array(25).fill(1);
  assert.ok(aggregate([...steady, 0], weights) > 75);
  // Several bad moves still add up.
  const messy = [...Array(20).fill(95), 0, 0, 0, 0, 0];
  assert.ok(aggregate(messy, weights) < 60);
});

test("letting a short forced mate slip while winning is a Miss that costs accuracy", () => {
  const move = { color: "w", lan: "f2f3", san: "f3" };
  const lines = [{ ...line("d5d7", 99996), mate: 4 }, line("f2f3", 709)];
  const grade = evaluate(move, lines, { cp: 709 }, { rating: 776 });
  assert.equal(grade.label, "Miss");
  assert.ok(grade.accuracy < 60);
  // Chess.com calls it Good when the move still leaves you far ahead.
  const ahead = [lines[0], line("f2f3", 1382)];
  assert.equal(evaluate(move, ahead, { cp: 1382 }, { rating: 581 }).label, "Excellent");
  // Walking into mate when already lost is not punished the same way.
  const lost = { color: "w", lan: "c1c3", san: "Rxc3" };
  const grim = evaluate(
    lost,
    [line("c1c2", -1451)],
    { cp: -99992, mate: -11 },
    { rating: 565 },
  );
  assert.notEqual(grim.label, "Blunder");
});

test("throwing away a lot of evaluation in a decided position is still a Mistake", () => {
  const move = { color: "w", lan: "a5b6", san: "axb6" };
  const lines = [line("f3f6", -719), line("a5b6", -893)];
  assert.equal(
    evaluate(move, lines, { cp: -893 }, { rating: 565 }).label,
    "Mistake",
  );
  const small = [line("e1e3", -659), line("e3e1", -769)];
  const quiet = { color: "w", lan: "e3e1", san: "Re1" };
  assert.notEqual(
    evaluate(quiet, small, { cp: -769 }, { rating: 565 }).label,
    "Mistake",
  );
});

// Checked against chess.com accuracy on 19 games: without this, Tempo scored
// sloppy moves in won or lost games near 100 and ran about 4 points high.
test("giving away evaluation in a decided game costs accuracy, not the grade", () => {
  const move = { color: "w", lan: "a2a3", san: "a3" };
  const lines = [line("d1d8", 900), line("a2a3", 800)];
  const grade = evaluate(move, lines, { cp: 800 }, { rating: 600 });
  assert.ok(!["Mistake", "Blunder"].includes(grade.label));
  assert.ok(grade.accuracy < 90);
  // Near equality the same 100 centipawns still costs more, through win chance.
  const even = evaluate(move, [line("d1d8", 50), line("a2a3", -50)], { cp: -50 });
  assert.ok(even.accuracy < grade.accuracy);
});

test("book moves are counted but left out of accuracy", () => {
  const positions = annotate(parse("1. e4 e5 2. Na3"), {
    white: { rating: 800 },
    black: { rating: 800 },
  });
  const results = [
    [line("e2e4", 30), line("d2d4", 30)],
    [line("e7e5", 30), line("c7c5", 35)],
    [line("g1f3", 30), line("b1a3", -20)],
    [line("b8c6", -20), line("g8f6", 0)],
  ];
  const [white] = summarize(positions, results);
  assert.equal(white.counts.Book, 1);
  assert.equal(white.scores.Accuracy.length, 1);
});

test("taking a piece is Best, while an equally critical quiet move is Great", () => {
  const move = { san: "Bxa8", lan: "f3a8", color: "w" };
  const lines = [line("f3a8", 166), line("e2d4", -498)];
  const after = { cp: 166 };
  assert.equal(evaluate(move, lines, after, { takesPiece: true }).label, "Best");
  assert.equal(evaluate(move, lines, after, {}).label, "Great");
});

const story = (pgn, scores) => {
  const parts = gameStory(parse(pgn), scores.map((cp) => [{ cp }]), pgn);
  return parts?.map((part) => part.name || part).join("");
};

test("the game comment names the move that decided the game", () => {
  const moves = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 ";
  assert.equal(
    story(moves + "1-0", [20, 20, 30, 20, 30, 20, 400]),
    "The game was close until 3...Nf6, which put White ahead for good.",
  );
  assert.equal(
    story(moves + "0-1", [20, 400, 400, 400, 400, -500, -500]),
    "White was better until 3.Bc4, which put Black ahead for good. Black came back from a losing position.",
  );
  assert.match(story(moves + "1-0", [20, 20, 20, 20, 20, 20, -600]), /although Black was ahead/);
  assert.match(story(moves + "1/2-1/2", [20, 20, 20, 20, 20, 20, 20]), /ended in a draw/);
  assert.equal(story(moves + "*", [20, 20, 20, 20, 20, 20, 20]), undefined);
});

test("skills count good moves with a trained idea and leave out missed ones", () => {
  const positions = annotate(parse("1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0"));
  const results = positions.map(() => [line("a2a3", 0), line("a2a4", 0)]);
  results[6] = [
    { pv: ["h5f7"], cp: 99999, mate: 1 },
    line("h5e2", 0),
  ];
  results[7] = [{ cp: 100000, mate: 0, terminal: true }];
  const [white, black] = usedSkills(positions, results);
  assert.deepEqual(white, [{ ply: 7, san: "Qxf7#", name: "Finish in one" }]);
  assert.deepEqual(black, []);
});
