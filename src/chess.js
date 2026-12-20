const BACK_RANK = ["r", "n", "b", "q", "k", "b", "n", "r"];

export const STARTING_BOARD = [
  ...BACK_RANK,
  ...Array(8).fill("p"),
  ...Array(32).fill(null),
  ...Array(8).fill("P"),
  ...BACK_RANK.map((piece) => piece.toUpperCase()),
];

export const index = (row, col) => row * 8 + col;
export const rowOf = (square) => Math.floor(square / 8);
export const colOf = (square) => square % 8;
export const colorOf = (piece) => (piece === piece.toUpperCase() ? "white" : "black");
const inside = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
const enemy = (piece, color) => piece && colorOf(piece) !== color;
const own = (piece, color) => piece && colorOf(piece) === color;
const opposite = (color) => color === "white" ? "black" : "white";

export function createGame(board = STARTING_BOARD) {
  const state = {
    board: [...board],
    turn: "white",
    castling: { white: { kingSide: true, queenSide: true }, black: { kingSide: true, queenSide: true } },
    enPassant: null,
    halfmoveClock: 0,
    fullmoveNumber: 1,
    positionHistory: {},
  };
  state.positionHistory[positionKey(state)] = 1;
  return state;
}

export function positionKey(state) {
  const rights = ["white", "black"].flatMap((color) => [state.castling[color].kingSide ? "K" : "", state.castling[color].queenSide ? "Q" : ""]).join("") || "-";
  return `${state.board.map((piece) => piece || ".").join("")}|${state.turn[0]}|${rights}|${state.enPassant ?? "-"}`;
}

function asState(input, color = "white") {
  if (!Array.isArray(input)) return input;
  const state = createGame(input);
  state.turn = color;
  state.positionHistory = {};
  state.positionHistory[positionKey(state)] = 1;
  return state;
}

function pseudoMoves(board, from, color, state, includeCastling = true) {
  const piece = board[from];
  if (!piece || colorOf(piece) !== color) return [];
  const type = piece.toLowerCase();
  const row = rowOf(from);
  const col = colOf(from);
  const moves = [];
  const add = (r, c) => {
    if (!inside(r, c)) return false;
    const destination = index(r, c);
    const pieceAtDestination = board[destination];
    if (!own(pieceAtDestination, color)) moves.push({ from, to: destination });
    return !pieceAtDestination;
  };

  if (type === "p") {
    const direction = color === "white" ? -1 : 1;
    const startRow = color === "white" ? 6 : 1;
    if (inside(row + direction, col) && !board[index(row + direction, col)]) {
      moves.push({ from, to: index(row + direction, col) });
      if (row === startRow && !board[index(row + 2 * direction, col)]) moves.push({ from, to: index(row + 2 * direction, col), doublePawn: true });
    }
    for (const dc of [-1, 1]) {
      const r = row + direction;
      const c = col + dc;
      if (!inside(r, c)) continue;
      const destination = index(r, c);
      if (enemy(board[destination], color)) moves.push({ from, to: destination });
      if (state.enPassant === notation(destination) && !board[destination]) moves.push({ from, to: destination, enPassant: true, captureSquare: index(row, c) });
    }
    return moves;
  }

  if (type === "n") {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) add(row + dr, col + dc);
    return moves;
  }

  if (type === "k") {
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) if (dr || dc) add(row + dr, col + dc);
    if (includeCastling && !isInCheck(board, color)) {
      const rights = state.castling[color];
      const homeRow = color === "white" ? 7 : 0;
      const canCastle = (side, rookCol, emptyCols, transitCols) => rights[side] && board[index(homeRow, rookCol)]?.toLowerCase() === "r"
        && emptyCols.every((c) => !board[index(homeRow, c)])
        && transitCols.every((c) => !isSquareAttacked(board, index(homeRow, c), opposite(color)));
      if (canCastle("kingSide", 7, [5, 6], [5, 6])) moves.push({ from, to: index(homeRow, 6), castle: "kingSide" });
      if (canCastle("queenSide", 0, [1, 2, 3], [3, 2])) moves.push({ from, to: index(homeRow, 2), castle: "queenSide" });
    }
    return moves;
  }

  const directions = type === "b" ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
    : type === "r" ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
      : [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of directions) {
    let r = row + dr;
    let c = col + dc;
    while (add(r, c)) { r += dr; c += dc; }
  }
  return moves;
}

function isSquareAttacked(board, square, byColor) {
  return board.some((piece, from) => piece && colorOf(piece) === byColor && pseudoMoves(board, from, byColor, createGame(board), false).some((move) => move.to === square));
}

export function applyMove(input, move) {
  const state = asState(input);
  const next = { ...state, board: [...state.board], castling: { white: { ...state.castling.white }, black: { ...state.castling.black } }, positionHistory: { ...state.positionHistory } };
  const piece = next.board[move.from];
  const color = colorOf(piece);
  const destinationPiece = next.board[move.to];
  next.board[move.from] = null;
  if (move.enPassant) next.board[move.captureSquare] = null;
  if (move.castle) {
    const homeRow = color === "white" ? 7 : 0;
    const rookFrom = move.castle === "kingSide" ? index(homeRow, 7) : index(homeRow, 0);
    const rookTo = move.castle === "kingSide" ? index(homeRow, 5) : index(homeRow, 3);
    next.board[rookTo] = next.board[rookFrom];
    next.board[rookFrom] = null;
  }
  const promotionRow = color === "white" ? 0 : 7;
  next.board[move.to] = piece?.toLowerCase() === "p" && rowOf(move.to) === promotionRow ? (color === "white" ? "Q" : "q") : piece;

  if (piece?.toLowerCase() === "k") next.castling[color] = { kingSide: false, queenSide: false };
  if (piece?.toLowerCase() === "r") disableRookRight(next.castling[color], move.from, color);
  if (destinationPiece?.toLowerCase() === "r") disableRookRight(next.castling[opposite(color)], move.to, opposite(color));
  next.enPassant = piece?.toLowerCase() === "p" && Math.abs(rowOf(move.to) - rowOf(move.from)) === 2 ? notation(index((rowOf(move.to) + rowOf(move.from)) / 2, colOf(move.from))) : null;
  next.halfmoveClock = piece?.toLowerCase() === "p" || destinationPiece || move.enPassant ? 0 : state.halfmoveClock + 1;
  next.turn = opposite(color);
  next.fullmoveNumber = color === "black" ? state.fullmoveNumber + 1 : state.fullmoveNumber;
  const key = positionKey(next);
  next.positionHistory[key] = (next.positionHistory[key] || 0) + 1;
  return next;
}

function disableRookRight(rights, square, color) {
  const homeRow = color === "white" ? 7 : 0;
  if (square === index(homeRow, 0)) rights.queenSide = false;
  if (square === index(homeRow, 7)) rights.kingSide = false;
}

export function isInCheck(input, color) {
  const state = asState(input, color);
  const kingSquare = state.board.indexOf(color === "white" ? "K" : "k");
  return kingSquare < 0 || isSquareAttacked(state.board, kingSquare, opposite(color));
}

export function legalMoves(input, color) {
  const state = asState(input, color || input?.turn || "white");
  const side = color || state.turn;
  return state.board.flatMap((piece, from) => {
    if (!piece || colorOf(piece) !== side) return [];
    return pseudoMoves(state.board, from, side, state).filter((move) => !isInCheck(applyMove(state, move), side));
  });
}

export function gameStatus(input, turn) {
  const state = asState(input, turn || input?.turn || "white");
  const side = turn || state.turn;
  const moves = legalMoves(state, side);
  if (state.positionHistory[positionKey(state)] >= 3) return { state: "draw", reason: "threefold repetition", winner: null };
  if (state.halfmoveClock >= 100) return { state: "draw", reason: "fifty-move rule", winner: null };
  if (!moves.length) return isInCheck(state, side) ? { state: "checkmate", winner: opposite(side) } : { state: "draw", reason: "stalemate", winner: null };
  return { state: isInCheck(state, side) ? "check" : "playing", winner: null };
}

export function notation(square) {
  return `${String.fromCharCode(97 + colOf(square))}${8 - rowOf(square)}`;
}
