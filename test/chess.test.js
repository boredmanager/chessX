import test from "node:test";
import assert from "node:assert/strict";
import { STARTING_BOARD, applyMove, createGame, gameStatus, legalMoves, notation, positionKey } from "../src/chess.js";
import { bestMove, chooseMove } from "../src/engine.js";

const notationToIndex = (square) => (8 - Number(square[1])) * 8 + square.charCodeAt(0) - 97;

function position(pieces, overrides = {}) {
  const board = Array(64).fill(null);
  for (const [square, piece] of Object.entries(pieces)) board[notationToIndex(square)] = piece;
  const state = createGame(board);
  return { ...state, ...overrides, castling: { ...state.castling, ...(overrides.castling || {}) } };
}

function movesFrom(state, color, square) {
  return legalMoves(state, color).filter((move) => notation(move.from) === square);
}

test("initial position has twenty legal moves", () => {
  assert.equal(legalMoves(createGame(), "white").length, 20);
});

test("computer engine returns a legal black move", () => {
  const game = createGame();
  const move = bestMove(game, "black", 1);
  assert.ok(move);
  assert.ok(legalMoves(game, "black").some((candidate) => candidate.from === move.from && candidate.to === move.to));
});

test("e2-e4 changes the turn and preserves legal black moves", () => {
  const game = createGame();
  const move = legalMoves(game, "white").find((item) => notation(item.from) === "e2" && notation(item.to) === "e4");
  assert.ok(move);
  const next = applyMove(game, move);
  assert.equal(next.board[notationToIndex("e2")], null);
  assert.equal(next.board[notationToIndex("e4")], "P");
  assert.equal(next.turn, "black");
  assert.equal(gameStatus(next).state, "playing");
  assert.equal(legalMoves(next, "black").length, 20);
});

test("rook moves along ranks and files but cannot jump a blocker", () => {
  const game = position({ e1: "K", e8: "k", d4: "R", d6: "P" });
  const moves = movesFrom(game, "white", "d4").map((move) => notation(move.to));
  assert.ok(moves.includes("a4"));
  assert.ok(moves.includes("d5"));
  assert.ok(!moves.includes("d6"));
  assert.ok(!moves.includes("d7"));
});

test("king moves one square and cannot move into check", () => {
  const safe = position({ e4: "K", a8: "k" });
  assert.equal(movesFrom(safe, "white", "e4").length, 8);

  const attacked = position({ e4: "K", a8: "k", e8: "r" });
  assert.ok(!movesFrom(attacked, "white", "e4").some((move) => notation(move.to) === "e5"));
});

test("bishop, queen, knight, and pawn have their basic movement", () => {
  const game = position({ e1: "K", e8: "k", d4: "B", a1: "Q", f3: "N", b2: "P" });
  assert.ok(movesFrom(game, "white", "d4").some((move) => notation(move.to) === "a7"));
  assert.ok(movesFrom(game, "white", "a1").some((move) => notation(move.to) === "a8"));
  assert.ok(movesFrom(game, "white", "f3").some((move) => notation(move.to) === "h4"));
  assert.ok(movesFrom(game, "white", "b2").some((move) => notation(move.to) === "b4"));
});

test("a rook can capture an enemy piece but not a friendly piece", () => {
  const game = position({ e1: "K", e8: "k", d4: "R", d6: "p", d2: "P" });
  const moves = movesFrom(game, "white", "d4");
  assert.ok(moves.some((move) => notation(move.to) === "d6"));
  assert.ok(!moves.some((move) => notation(move.to) === "d2"));
  const next = applyMove(game, moves.find((move) => notation(move.to) === "d6"));
  assert.equal(next.board[notationToIndex("d6")], "R");
});

test("king-side and queen-side castling move both king and rook", () => {
  const kingSide = position({ e1: "K", h1: "R", e8: "k" });
  const castle = movesFrom(kingSide, "white", "e1").find((move) => move.castle === "kingSide");
  assert.ok(castle);
  const afterKingSide = applyMove(kingSide, castle);
  assert.equal(afterKingSide.board[notationToIndex("g1")], "K");
  assert.equal(afterKingSide.board[notationToIndex("f1")], "R");

  const queenSide = position({ e1: "K", a1: "R", e8: "k" });
  const queenCastle = movesFrom(queenSide, "white", "e1").find((move) => move.castle === "queenSide");
  assert.ok(queenCastle);
  const afterQueenSide = applyMove(queenSide, queenCastle);
  assert.equal(afterQueenSide.board[notationToIndex("c1")], "K");
  assert.equal(afterQueenSide.board[notationToIndex("d1")], "R");
});

test("castling is forbidden through an attacked square", () => {
  const game = position({ e1: "K", h1: "R", e8: "k", f8: "r" });
  assert.ok(!movesFrom(game, "white", "e1").some((move) => move.castle === "kingSide"));
});

test("en passant captures the pawn beside the destination square", () => {
  const game = position({ e1: "K", e8: "k", e5: "P", d5: "p" }, { enPassant: "d6" });
  const move = movesFrom(game, "white", "e5").find((candidate) => candidate.enPassant);
  assert.ok(move);
  const next = applyMove(game, move);
  assert.equal(next.board[notationToIndex("d6")], "P");
  assert.equal(next.board[notationToIndex("d5")], null);
});

test("threefold repetition and fifty-move rule are draws", () => {
  const repetition = position({ e1: "K", e8: "k" });
  repetition.positionHistory[positionKey(repetition)] = 3;
  assert.deepEqual(gameStatus(repetition), { state: "draw", reason: "threefold repetition", winner: null });

  const fifty = position({ e1: "K", e8: "k" }, { halfmoveClock: 100 });
  assert.deepEqual(gameStatus(fifty), { state: "draw", reason: "fifty-move rule", winner: null });
});

test("engine returns a move and telemetry even when search is time-capped", () => {
  const result = chooseMove(createGame(), "black", 3, { timeLimitMs: 1 });
  assert.ok(result.move);
  assert.ok(result.telemetry.nodes >= 0);
  assert.ok(result.telemetry.elapsedMs >= 0);
});

test("computer continues when the human move gives check", () => {
  const sequence = [
    ["e2", "e4"], ["b8", "c6"], ["c2", "c3"], ["g8", "f6"],
    ["d2", "d3"], ["a7", "a5"], ["d1", "f3"], ["f6", "g8"],
    ["d3", "d4"], ["a8", "a7"], ["f1", "c4"], ["d7", "d6"], ["f3", "f7"],
  ];
  let game = createGame();
  for (const [from, to] of sequence) {
    const move = legalMoves(game).find((candidate) => notation(candidate.from) === from && notation(candidate.to) === to);
    assert.ok(move, `${from}-${to} should be legal`);
    game = applyMove(game, move);
  }
  assert.equal(game.turn, "black");
  assert.equal(gameStatus(game).state, "check");
  const reply = chooseMove(game, "black", 3, { timeLimitMs: 100 });
  assert.ok(reply.move, "the engine should reply to check");
  assert.ok(legalMoves(game, "black").some((move) => move.from === reply.move.from && move.to === reply.move.to));
});

test("checkmate is reported with the winning side", () => {
  const game = position({ h8: "k", g7: "Q", f6: "K" }, { turn: "black" });
  assert.deepEqual(gameStatus(game), { state: "checkmate", winner: "white" });
});
