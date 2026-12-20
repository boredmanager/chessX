import "./styles.css";
import { applyMove, colorOf, createGame, gameStatus, legalMoves, notation, positionKey } from "./chess.js";
import { chooseMove } from "./engine.js";

const glyphs = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙", k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
let game = createGame();
let selected = null;
let history = [];
let thinking = false;
let difficulty = 2;
let engineTelemetry = null;
let engineError = null;
let generation = 0;
let lastMove = null;

const app = document.querySelector("#app");

function render() {
  const status = gameStatus(game);
  const moves = selected === null ? [] : legalMoves(game).filter((move) => move.from === selected).map((move) => move.to);
  const squares = game.board.map((piece, square) => {
    const dark = (Math.floor(square / 8) + square % 8) % 2 === 1;
    const classes = ["square", dark ? "dark" : "light"];
    if (square === selected) classes.push("selected");
    if (lastMove?.from === square) classes.push("last-from");
    if (lastMove?.to === square) classes.push("last-to");
    if (moves.includes(square)) classes.push(piece ? "capture" : "target");
    const moveLabel = lastMove?.to === square ? " last move destination" : lastMove?.from === square ? " last move origin" : "";
    return `<button class="${classes.join(" ")}" data-square="${square}" aria-label="${notation(square)}${moveLabel}" ${thinking || game.turn === "black" || !["playing", "check"].includes(status.state) ? "disabled" : ""}>${piece ? glyphs[piece] : ""}</button>`;
  }).join("");
  const statusText = thinking ? "Computer thinking…"
    : status.state === "checkmate" ? `Checkmate — ${status.winner} wins`
      : status.state === "draw" ? `Draw — ${status.reason}`
        : status.state === "check" ? `Check — ${game.turn} to move`
          : `${game.turn[0].toUpperCase()}${game.turn.slice(1)} to move`;
  const drawReason = status.reason ? `<span>${status.reason}</span>` : "";
  const engineInfo = engineTelemetry ? `<p class="telemetry">Engine: depth ${engineTelemetry.depthReached}/${engineTelemetry.depthRequested} · ${engineTelemetry.nodes} nodes · ${engineTelemetry.elapsedMs}ms${engineTelemetry.timedOut ? " · time-capped" : ""}</p>` : "";
  app.innerHTML = `
    <section class="shell">
      <header><div><p class="eyebrow">CHESSX / WEB EDITION</p><h1>ChessX</h1><p class="subtitle">A focused chess board with a local computer opponent.</p></div><div class="controls"><label for="difficulty">Computer</label><select id="difficulty"><option value="1">Casual</option><option value="2" selected>Balanced</option><option value="3">Strong</option></select><button class="reset" id="reset">New game</button></div></header>
      <div class="layout">
        <div class="board" role="grid" aria-label="Chess board">${squares}</div>
        <aside class="panel"><div class="status"><span class="dot"></span><strong>${statusText}</strong>${status.winner ? `<span>${status.winner} wins</span>` : ""}${drawReason}</div>${engineError ? `<p class="engine-error">Engine error: ${engineError}</p>` : ""}${engineInfo}<h2>Move history</h2><ol>${history.length ? history.map((move) => `<li>${move}</li>`).join("") : "<li class='empty'>Your first move starts here.</li>"}</ol><div class="architecture"><span>Coming next</span><p>Online play · profiles · openings · analysis</p></div></aside>
      </div>
    </section>`;
  document.querySelectorAll("[data-square]").forEach((button) => button.addEventListener("click", () => select(Number(button.dataset.square))));
  document.querySelector("#reset").addEventListener("click", reset);
  document.querySelector("#difficulty").value = String(difficulty);
  document.querySelector("#difficulty").addEventListener("change", (event) => { difficulty = Number(event.target.value); });
}

function moveLabel(move, computer = false) {
  const label = move.castle === "kingSide" ? "O-O" : move.castle === "queenSide" ? "O-O-O" : `${notation(move.from)}–${notation(move.to)}`;
  return computer ? `Computer: ${label}` : label;
}

function select(square) {
  const piece = game.board[square];
  const move = selected === null ? null : legalMoves(game).find((candidate) => candidate.from === selected && candidate.to === square);
  if (move) {
    history.push(moveLabel(move));
    lastMove = move;
    game = applyMove(game, move);
    selected = null;
    render();
    if (game.turn === "black" && ["playing", "check"].includes(gameStatus(game).state)) window.setTimeout(computerMove, 80);
    return;
  }
  selected = piece && colorOf(piece) === game.turn ? square : null;
  render();
}

function computerMove() {
  const run = generation;
  thinking = true;
  engineError = null;
  render();
  window.setTimeout(() => {
    try {
      const result = chooseMove(game, "black", difficulty, { timeLimitMs: 1200 });
      if (run !== generation) return;
      engineTelemetry = result.telemetry;
      if (result.move) {
        history.push(moveLabel(result.move, true));
        lastMove = result.move;
        game = applyMove(game, result.move);
      }
    } catch (error) {
      engineError = error instanceof Error ? error.message : String(error);
      console.error("[chess-engine]", error);
    } finally {
      if (run === generation) {
        thinking = false;
        render();
      }
    }
  }, 20);
}

function reset() {
  generation += 1;
  game = createGame();
  selected = null;
  history = [];
  thinking = false;
  engineTelemetry = null;
  engineError = null;
  lastMove = null;
  render();
}

render();
