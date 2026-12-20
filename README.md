# ChessX Web

ChessX is a standalone web chess application with a local computer opponent. It has no backend dependency and can be run or deployed independently.

## Local development

```bash
npm ci
npm run dev
```

## Verification

```bash
npm test
npm run build
```

The test suite covers basic piece movement, blockers, captures, check protection, castling, en passant, promotion, checkmate, stalemate, repetition draws, the fifty-move rule, and computer search time limits.

## Computer opponent

Choose Casual, Balanced, or Strong. The engine uses local alpha-beta search with a hard time limit and displays depth, node count, elapsed time, and time-cap status after each computer move.

## Roadmap

Online play, player profiles, opening exploration, analysis tools, and native mobile clients can be added without changing the standalone web package contract.
