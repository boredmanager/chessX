import { applyMove, colorOf, gameStatus, legalMoves, notation } from "./chess.js";

const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20_000 };
const MATE = 100_000;

function evaluate(state) {
  let score = 0;
  state.board.forEach((piece, square) => {
    if (!piece) return;
    const value = VALUES[piece.toLowerCase()];
    const row = Math.floor(square / 8);
    const center = 3.5 - Math.abs(3.5 - (square % 8)) + 3.5 - Math.abs(3.5 - row);
    const bonus = piece.toLowerCase() === "p" ? (colorOf(piece) === "white" ? 7 - row : row) * 2 : center * 2;
    score += colorOf(piece) === "white" ? value + bonus : -(value + bonus);
  });
  return score;
}

function orderedMoves(state, color) {
  return legalMoves(state, color).sort((a, b) => {
    const captureA = state.board[a.to] ? VALUES[state.board[a.to].toLowerCase()] : 0;
    const captureB = state.board[b.to] ? VALUES[state.board[b.to].toLowerCase()] : 0;
    return captureB - captureA;
  });
}

function negamax(state, color, depth, alpha, beta, context) {
  context.nodes += 1;
  if (Date.now() >= context.deadline) throw new Error("SEARCH_TIMEOUT");
  const status = gameStatus(state, color);
  if (status.state === "checkmate") return -MATE - depth;
  if (status.state === "draw") return 0;
  if (depth === 0) return (color === "white" ? 1 : -1) * evaluate(state);

  let best = -Infinity;
  for (const move of orderedMoves(state, color)) {
    const score = -negamax(applyMove(state, move), color === "white" ? "black" : "white", depth - 1, -beta, -alpha, context);
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseMove(state, color = state.turn, maxDepth = 2, options = {}) {
  const started = performance.now();
  const timeLimitMs = options.timeLimitMs ?? 1200;
  const context = { nodes: 0, deadline: Date.now() + timeLimitMs };
  const moves = orderedMoves(state, color);
  const telemetry = { depthRequested: maxDepth, depthReached: 0, nodes: 0, elapsedMs: 0, timedOut: false, legalMoves: moves.length, selectedMove: null };
  if (!moves.length) return { move: null, telemetry: { ...telemetry, elapsedMs: Math.round(performance.now() - started) } };

  let selected = moves[0];
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    try {
      let best = -Infinity;
      let alpha = -Infinity;
      for (const move of moves) {
        const score = -negamax(applyMove(state, move), color === "white" ? "black" : "white", depth - 1, -Infinity, -alpha, context);
        if (score > best) { best = score; selected = move; }
        alpha = Math.max(alpha, score);
      }
      telemetry.depthReached = depth;
    } catch (error) {
      if (error.message !== "SEARCH_TIMEOUT") throw error;
      telemetry.timedOut = true;
      break;
    }
  }
  telemetry.nodes = context.nodes;
  telemetry.elapsedMs = Math.round(performance.now() - started);
  telemetry.selectedMove = `${notation(selected.from)}-${notation(selected.to)}`;
  return { move: selected, telemetry };
}

export function bestMove(state, color = state.turn, depth = 2) {
  return chooseMove(state, color, depth, { timeLimitMs: 1200 }).move;
}

export function evaluatePosition(state) {
  return evaluate(state);
}
