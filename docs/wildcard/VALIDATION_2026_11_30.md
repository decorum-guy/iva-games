# Joker follow-up: thaw, Cryostasis, layout and AI hand

The reported bot game cannot be retrieved from the server: local bot saves and their short undo history are written to `iva.wildcard.save.v1` in the player's browser localStorage. The screenshot shows a frozen white queen and a stalemate after Glacial Front, consistent with the independently reproduced forced-thaw position in `reported-endgame.test.ts`; it is not an exact replay of that browser save.

## Rules and interface

- A side with no legal action because every action immediately thaws an enemy attack on its king now loses by `thawMate`, shown as “Мат после оттаивания”, rather than receiving a draw by stalemate. Ordinary stalemate remains a draw.
- Cryostasis lasts through the target owner's next turn and the defender's next move, expiring after the owner's second turn. A bishop and knight attack test confirms the defender can move to safety before thaw. Glacial Front keeps its distinct one-round duration.
- The right action panel is wider, and confirmation is shown first. A browser geometry check verifies that its button is fully within the panel and viewport at 1440×900, 390×844 and 844×390. The frames were inspected.
- Bot cards remain hidden by default. A player can reveal the bot's hand with “Карты ИИ”; this assist is absent from online and hotseat play. The bot search receives only the player-facing projected state, never the real hidden opposing hand.

## Synthetic balance

Using paired seeds with swapped bot strengths, a 600-ply cap, and 80 search nodes per move:

| Rules | Games | Finished | White wins | Black wins | Draws | Censored |
|---|---:|---:|---:|---:|---:|---:|
| Before | 24 | 24 | 3 | 4 | 17 | 0 |
| After | 24 | 23 | 2 | 3 | 18 | 1 |

A separate 12-game paired series with levels 4 and 10, 700-ply cap and 250 search nodes per move finished all games: level 10 won six, level 4 won zero, and six were drawn. These are small synthetic samples, not estimates of human win rates. They show level 10 is deliberately much harder and do not support automatic exposure of hidden cards.

## Automated checks

- `npm run check`: passed, 1714 tests in 148 files, plus typecheck, lint and package boundaries.
- `npm run build:wildcard`: passed.
- Wildcard browser suite: 50 of 51 passed on the first run. The mobile 3D target-visibility test lost its canvas bounds during concurrent heavy runs; it passed when rerun alone. The new confirmation visibility test passed at all three viewports; the new optional AI-hand test passed at all three viewports. These are browser emulations, not physical device tests.
