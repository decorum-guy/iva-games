# SIGNAL implementation — 29 November 2026

Local game package complete on candidate `33846e02e5a9c8ff9cd47910e1109436ae78affb` (`feat/signal-20261129`). The parent chess-expansion branch integrates the shared server, registry, composed build and release pipeline. This report does **not** claim a public deployment or physical-phone acceptance.

## Implemented

- A pure `signal@1` rules core: undirected geometric command graph, capture eligibility in S0, both networks recomputed in S1, active checks, original castling identities and transit/final safety, en passant, four promotions, repetition/quiet draws, resignation and side-aware draw agreement.
- A variant-aware engine SDK adapter and cancellable worker, ten genuinely different search budgets. The UI uses levels 1–10; no uncalibrated Elo is shown.
- Original 3D ivory/blue ceramic and brass models, legible SVG 2D fallback, selectable own/enemy network paths, complete/broken connection rings, move interpolation, board flip with matching player identities, keyboard navigation and reduced-motion support.
- RU/EN entry, bot and same-device play, save/reload, protection before replacing unfinished games, undo, result/history/rematch, rules and a four-action tutorial isolated from the ordinary save.
- Shared-server REST room client: create/join/invite, seat recovery, reconnect, draw/resign, fresh-room rematch, pending-command idempotency and archive of the last 20 room seats. Room entry waits for the authorized snapshot. All asynchronous snapshots pass one same-seat/room and monotonic-revision gate.
- Eight CC0 Kenney cues with bundled license, per-source/output hashes and measurements. All eight decoded successfully through an actual browser AudioContext. See [art and assets](ART_AND_ASSETS.md).

## Executed checks

- Scoped TypeScript and ESLint, 28 unit tests, production Vite build: passed. Current client assets include `index-Bb1wu4xo.js` and `Board3D-CvsT4Cf8.js`; the 3D chunk is lazy and remains approximately 251 kB gzip.
- The full browser entry/tutorial/game suite passed **9/9** on 1440×900, 390×844 and 844×390. It covers a real player move and worker reply, reload, unchanged saves after declined replacement, RU/EN switching, board flip labels, all four tutorial actions, and a full six-ply legal SIGNAL checkmate followed by history and a new game. No document overflow or page errors were observed.
- After the network-race fixes, two additional desktop browser regressions passed: hold an old GET until a newer POST succeeds, then release it without rolling back; restore an obsolete pending command, receive a definitive 409, discard it and show only the authorized room position. Unit tests separately cover late replies from departed rooms/replaced seats and distinguish a lost-response network error from a definitive stale revision.
- The server executor independently reported a real two-context UI pass on the shared local backend: invitation/join, three moves, reload, offline recovery, agreement out of turn, fresh-room rematch, and a controlled delayed GET; zero page errors. These are independent clients, not a human playtest. Final composed-server verification belongs to the parent branch.
- [Synthetic balance](BALANCE_2026_11_29.md): 32 paired games, 6,819 plies, 16 decisive results, 14 actual draws and two 360-ply censored games. No illegal committed transitions. The 14 stronger-profile wins are a direction check, not calibrated human strength.

## Actual-frame review and correction

Desktop/mobile Chromium frames were personally inspected. The first view exposed edge-on knight profiles, washed-out ivory and missing 3D coordinates; these were repaired. The independently observed flipped-player labels were corrected. Network display now limits itself to selected neighbors and a route to the king rather than drawing the whole graph.

An actual 3D e2–e4 pointer probe exposed a serious on-demand-rendering defect: the rules and target outline had advanced while the model remained near its origin. That result was rejected, the demand optimization removed and the exact move repeated. The final desktop and 390 px frames show the pawn standing on e4, e2 empty, Black to move and the real connection count changing 16→12. Files are outside Git at `.qa/signal/review-final/04-final-pose.png`, `05-mobile-final.png`, and `state.json`. Earlier `motion/` and `motion-final/` attempts are rejected diagnostic evidence and are not acceptance frames. A subsequent browser video ended on the initial position despite the later asserted move state; it is also rejected as motion evidence. The intermediate lift was subsequently accepted by the parent coordinator on integrated source `f4ef37f`, using a new ordinary-pointer e2–e4 run in the composed production build. A Chromium CDP screencast recorded 14 real frames: frame 003 still at the origin, 004 visibly in transit, 005 settled on e4, and 006 unchanged at rest. The coordinator personally inspected those frames; the independent state record reports ply 1 / e2–e4 and no page errors. Evidence remains local at `.qa/signal-root-motion/{003,004,005,006}.png` and `evidence.json`. This replaces the rejected video as motion evidence; software-rendered frame cadence does not establish hardware FPS or exact perceptual duration.

## Limits

The software-rendered Chromium checks do not establish real-device FPS, Safari behavior or human game balance. The equal-bot series often exchanged down into long bare-king endings; this remains a design risk rather than a reason to silently change the chosen rules. Sound selection follows source titles as explicitly allowed by the owner; decoding and signal measurements are not a claim of listening. Full source and asset provenance remain available for review. Public delivery is only accepted after the parent records its exact main CI/deploy and live catalogue/game checks.
