# Grand Hotel — acceptance record

## Status and provenance

**Implementation available; release blocked by incomplete graphical acceptance.** This is a record of actual checks, not a declaration of a finished public game.

The implementation follows the owner's direct instruction, the supplied `GAME_EXECUTOR.md` and project role file, the approved twelve-trial hotel concept, and the repository workflow. Round durations, scoring thresholds and bot parameters are implementation choices; no human balance study is claimed.

- Working branch: `feat/grand-hotel-v1`.
- Review: [PR #62](https://github.com/decorum-guy/iva-games/pull/62).
- Platform baseline: `16491240cc134aa055b315461bf66fa6cefc1cd5`.
- Shared transport: unchanged `iva-live@1` dependency from PR #42 / `6a9337df076c9542c8c8a705bb0accc331cea304`.
- First published implementation: `85e2866c6682e13d0bf79f58932e11d1826e31e4` (its source tree exactly matches local implementation checkpoint `5da4bf3`). The remote dependency commit is `51f155489ecf87eb90313b202020027afbf71622`.
- Publication uses ordinary new commits and an expected-head lease. No force push, main update or modification to another game's branch has occurred.

## Executed checks

| Evidence | Observed result | Limit |
|---|---|---|
| Full local `npm run check` on the first implementation | Registry, boundaries, TypeScript, ESLint; 104 test files / 1,400 tests passed | Logic/contracts, not a human playthrough |
| Deployment Python unit checks | 49 passed | Does not establish delivery |
| Full `npm run build:all` | Passed | Build only; bundle-size warnings remain nonfatal |
| Focused game suite after geometry/spawn fixes | 5 files / 125 tests passed; platform TypeScript and relevant ESLint passed | Unit/simulation evidence |
| Real platform HTTP/WS integration | Two-account registration/session/room/start/action/reconnect tests passed | Synthetic local accounts, no real messages |
| Full standard-program simulation | 32-round programs with two and six participants reach their real engine ending using a simulated clock | Not elapsed-time browser play |
| Own browser inspection | Loaded the built portal catalogue, inspected the original hotel SVG card, entered the game menu, opened the programme modal, observed 12 trials / 32 rounds and focus restoration, returned to catalogue | 3D creation failed before playable scene acceptance |
| Offline original-asset inspection | Exported actual source meshes/materials/transforms to Blender; inspected three rooms, corrected defects and re-rendered all three | Geometry review only; different renderer/lighting; no WebGL, motion or FPS claim |

The tracked browser suite uses the built platform/portal, standard Chromium, real elapsed round durations, visible input controls and two independent contexts. It must fail on unavailable/blank WebGL. CI results are recorded below when observed; merely having these tests is not a passing result.

## Correction passes actually performed

1. **Rules and integration:** corrected lift bot braking and passenger-seat fairness; added meaningful game and runtime regression checks. Corrected ballet generation at seed 6559, facing direction, cinema phrase recognition, prompter control reassignment and real prompter variants.
2. **Client review and build:** corrected the canvas/container class collision, RTS selection/health fields, input bounds, modal focus/input isolation, settings persistence, integer round counts, locale/title, unavailable anchors and replay/return wording. Rebuilt and reran affected checks.
3. **Offline geometry review:** found a foreground mirror/wall hiding guests, ricochet spawns inside ammo stands, and a raised stage hiding the prompter trapdoor. Added intentional architectural cutaways, removed the raised surface and moved/shuffled fair ricochet spawns. Repeated the three actual-mesh renders and the physical regressions (43 tests).

These are engineering correction passes. They are **not** three completed gameplay acceptance rounds. No complete own 3D browser playthrough has succeeded.

## Exact graphical blocker

The managed browser reports `THREE.WebGLRenderer: A WebGL context could not be created`, `GL_VENDOR = Disabled`, `GL_RENDERER = Disabled`, and `BindToCurrentSequence failed`. The application displays its explicit graphics error. Loading the menu and inspecting an offline render do not establish that the game is playable in this browser.

Browser policy also rejected access to internal graphics diagnostics. No graphics flags, alternate browser infrastructure, security bypass, fake canvas or reduced acceptance gate is used to conceal this block.

## Still required before release

- Passing final-revision CI including actual Chromium rendering/gameplay and independent online participants.
- Own ordinary browser playthrough of the game with functioning WebGL: tutorial/briefing, genuine actions, full result, replay/return, all twelve trials, settings, reconnect and final result consistency.
- Visual review of moving scenes, hazards/targets, narrow-screen controls, camera occlusion and reduced detail/motion settings. Frame-rate measurements on the target environment.
- Actual listening to the integrated sound/music. Audio code generation is not listening.
- Fresh-main compatibility check, normal merge and main CI, exact `DEPLOYED` SHA, then catalogue launch and a genuine action on the public site.

No production release, public game URL, human-friends playtest or physical-phone test is claimed. QA images, database fixtures and test output remain outside Git/GitHub artifacts under ignored local QA paths.

## CI observations

Pending the final candidate. See the PR checks; an older passing run does not approve later changes.
