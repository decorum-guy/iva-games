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
| Focused game suite after the first CI fixes | 7 files / 138 tests passed; platform TypeScript and relevant ESLint passed | Unit/simulation evidence |
| Focused suite after the second CI fixes | 10 files / 165 tests, plus three real platform HTTP/WS tests; TypeScript, scoped ESLint, diff checks and foundation build passed | Includes eight synthetic-image tests for the compositor pixel gate; not a browser playthrough |
| General platform CI on `5f03d67` | 106 test files / 1,419 tests; 49 Python tests; full build, platform smoke and existing portal/chess/District browser checks passed | Does not approve the failed hotel job or later changes |
| General platform CI on `054e340` | 109 test files / 1,447 tests, including 165 hotel tests and three hotel HTTP/WS tests; 49 Python tests, full build/smoke, 20 chess-home and 18 portal E2E checks plus the existing District browser jobs passed | Hotel's separate 14/15 browser result still blocks a fully green candidate |
| Real platform HTTP/WS integration | Two-account registration/session/room/start/action/reconnect tests passed | Synthetic local accounts, no real messages |
| Full standard-program simulation | 32-round programs with two and six participants reach their real engine ending using a simulated clock | Not elapsed-time browser play |
| Own browser inspection | Loaded the built portal catalogue, inspected the original hotel SVG card, entered the game menu, opened the programme modal, observed 12 trials / 32 rounds and focus restoration, returned to catalogue | 3D creation failed before playable scene acceptance |
| Offline original-asset inspection | Exported actual source meshes/materials/transforms to Blender; inspected all twelve rooms, corrected demonstrated defects and repeated the affected renders; the responsible executor inspected the first three images and the final nine-room contact sheet | Geometry review only; different renderer/lighting; no WebGL, motion or FPS claim |

The tracked browser suite uses the built platform/portal, standard Chromium, real elapsed round durations, visible input controls and two independent contexts. It must fail on unavailable/blank WebGL. CI results are recorded below when observed; merely having these tests is not a passing result.

## Correction passes actually performed

1. **Rules and integration:** corrected lift bot braking and passenger-seat fairness; added meaningful game and runtime regression checks. Corrected ballet generation at seed 6559, facing direction, cinema phrase recognition, prompter control reassignment and real prompter variants.
2. **Client review and build:** corrected the canvas/container class collision, RTS selection/health fields, input bounds, modal focus/input isolation, settings persistence, integer round counts, locale/title, unavailable anchors and replay/return wording. Rebuilt and reran affected checks.
3. **Offline geometry review:** found a foreground mirror/wall hiding guests, ricochet spawns inside ammo stands, and a raised stage hiding the prompter trapdoor. Added intentional architectural cutaways, removed the raised surface and moved/shuffled fair ricochet spawns. Repeated the three actual-mesh renders and the physical regressions (43 tests).
4. **Retained audio events:** reproduced twenty historical shot effects being scheduled on reconnect and ten missed effects on unmute. The audio cursor now starts from the current snapshot and skips muted history; two regression tests passed. This observes synthesis calls, not listening.
5. **First real Chromium CI:** all 15 scenarios failed. One trial completed its loop and failed the console audit because Vite embedded a small font subset as a data URL against the existing `font-src 'self'` policy. Five scenarios missed their results deadline; other failures exposed incorrect exact selectors or changing button targets in the driver. Fonts are now emitted as same-origin files without weakening CSP. The driver keeps real durations and outcome/render checks. A confirmed local clock defect capped every render frame at 100 ms; the replacement consumes elapsed foreground time in bounded simulation steps and discards hidden/paused/suspended gaps. Five simulated-clock regressions passed; the next real CI determines whether this resolves the observed browser deadlines.
6. **Chandelier continuity and remaining rooms:** the actual normal-bot engine runs exposed a 0.796-unit grapple jump in 50 ms and an abrupt finish-position change. Hook capture now retains its real length and momentum, gates use the continuous trajectory, and the guest must actually land. Six controlled bot runs (two/six seats, three seeds) finish in about 5.23–5.44 seconds instead of 1.70; their largest 50 ms move is 0.13 units. These are bot simulations, not a human balance study. The remaining room geometry review also found and corrected the clock face, chair orientation, lift slabs hiding cabins, cinema actor direction and furniture support; final asset-review details are in `src/client/ASSETS.md`.
7. **Second Chromium CI and responsiveness:** eight of fifteen scenarios passed, including seven complete trial/replay loops and the narrow touch case. Remaining failures included slow ordinary controls, the Banquet inventory assertion and online readiness. The application was repeatedly drawing the full scene under configuration dialogs; rendering now stops while covered and static menu/briefing/result scenes redraw when needed. Local simulation/HUD updates use their own 50 ms clock. Rigid meshes now batch compatible material colours without removing geometry. Source-derived draw-call estimates are recorded in `src/client/ASSETS.md`; they are not measured FPS or a promise that the remaining CI failures are fixed.
8. **Banquet surface and driver regressions:** the displayed table tilt had the opposite slope from the physical contact plane. Rendering and ray selection now derive the same normal as actual contact; twelve tests include settled bodies and real Three.js ray intersections. The driver's initial Banquet point was outside the legal sector; it now starts at a legal point and waits for the visible inventory change. The zero-inventory CI failure's complete cause is not established without the next browser result. A real HTTP regression reproduced ready-on-pre-join-revision returning `409 STALE_REVISION`; the browser driver now waits for the new participant in the host's visible roster. Expected conflicts are not suppressed.

9. **Third Chromium CI and foreground clock:** fourteen of fifteen scenarios passed, including Banquet inventory consumption, settings/save/reload and the complete two-account online path. Lift alone was still playing with three seconds on its visible timer at the results deadline. The clock code discarded every active callback gap over one second; that defect is independent of whether the tab was hidden. It now retains active elapsed time, resets on observed visibility/freeze/resume/pagehide/pageshow transitions, and advances only to the first phase change so a long foreground stall cannot skip a result or spend time on an idle briefing. A code review also found that a successful local Ready action can enter a non-ticking briefing or final phase before the periodic save; phase transitions now save immediately and synchronously update the view reference. The existing Second Take browser scenario reloads/resumes the actual finished evening before replaying it. New actual-engine tests cover 35- and 55-second rounds with callbacks up to three seconds apart. The new candidate's `npm run check` step passed; the complete job was still running when this follow-up was prepared. No local execution after environment loss is claimed.

10. **Fourth Chromium CI and observation timing:** candidate `5741281` completed with ten passed and five failed. Four scenarios stopped inside `locator.screenshot` waiting for element stability, before PNG analysis; the log does not establish actual bounding-box movement. The observer now captures the real viewport region and asserts unchanged x/y, size and viewport before/after, retaining live WebGL and all nonblank/HUD-exclusion thresholds. Cinema's six required ordinary clicks crossed its 25-second creation boundary while the driver spent the opening seconds capturing an image; its active-scene image now follows the full authored film and exact timeline assertion. No failed click is suppressed and no game duration, quality or test limit changes. The next CI must confirm these corrections.

These are engineering correction passes. They are **not** ten completed gameplay acceptance rounds. No complete own 3D browser playthrough has succeeded.

## Exact graphical blocker

The managed browser reports `THREE.WebGLRenderer: A WebGL context could not be created`, `GL_VENDOR = Disabled`, `GL_RENDERER = Disabled`, and `BindToCurrentSequence failed`. The application displays its explicit graphics error. This was repeated on the third candidate's built `index-HI1x6Abf.js` / `HotelApp-CO82Q1bn.js`, not an obsolete bundle. Loading the menu and inspecting an offline render do not establish that the game is playable in this browser.

Browser policy also rejected access to internal graphics diagnostics. No graphics flags, alternate browser infrastructure, security bypass, fake canvas or reduced acceptance gate is used to conceal this block.

The execution environment subsequently became unavailable. The next narrow clock correction is prepared from the exact published GitHub tree and validated by the existing CI; no unavailable local rerun is reported. The browser tool is also no longer available in this session.

## Still required before release

- Passing final-revision CI including actual Chromium rendering/gameplay and independent online participants.
- Own ordinary browser playthrough of the game with functioning WebGL: tutorial/briefing, genuine actions, full result, replay/return, all twelve trials, settings, reconnect and final result consistency.
- Visual review of moving scenes, hazards/targets, narrow-screen controls, camera occlusion and reduced detail/motion settings. Frame-rate measurements on the target environment.
- Actual listening to the integrated sound/music. Audio code generation is not listening.
- Fresh-main compatibility check, normal merge and main CI, exact `DEPLOYED` SHA, then catalogue launch and a genuine action on the public site.

No production release, public game URL, human-friends playtest or physical-phone test is claimed. QA images, database fixtures and test output remain outside Git/GitHub artifacts under ignored local QA paths.

## CI observations

- `61605c969319a3be070feb32d559dfcb8b8627a7`: [first hotel Chromium job](https://github.com/decorum-guy/iva-games/actions/runs/46199970229/job/141149796668) — **15 failed / 0 passed**. The real WebGL framebuffer checks ran successfully before the reported gameplay/driver/console failures. This establishes that this CI browser can render the scenes, not artistic or manual acceptance.
- `5f03d67e051651b8940740b8cb936f28fe0cee86`: [second hotel Chromium job](https://github.com/decorum-guy/iva-games/actions/runs/46201802411/job/141155490729) — **7 failed / 8 passed**. Passed Second Take, Ricochet, Chandelier Run, Prompter, Waltz, Shadows, Billiards and narrow touch. Full House reached its replay briefing but exhausted its test deadline during exit. Lift/Ballet/Cinema controls, Banquet placement, settings and online readiness still failed. The general platform job, Overdrive tutorial, Colossus review (36 passed / two existing skips) and image checks passed; publishing/deploying was skipped on this PR.
- `054e340d288cdb9935334813e7fc6779d1f93e7a`: [third hotel Chromium job](https://github.com/decorum-guy/iva-games/actions/runs/46204221308/job/141163080320) — **1 failed / 14 passed** in 6.9 minutes. All eleven other trial/replay loops, settings/save/reload, narrow touch and full online invitation/join/bot/ready/actions/reconnect/reload/result/return passed. Banquet placement consumed the visible inventory and hit the actual canvas. Lift remained in `playing`, with a visible three-second timer and no reported console errors. All reached WebGL and nonblank-scene gates passed; Lift's result scene was not reached. Short CI rAF samples had medians around 233–500 ms; these are callback measurements from this runner, not target-device FPS or human smoothness acceptance.
- `5741281e1730facbadf6730184cce45bb0813611`: [fourth completed hotel Chromium job](https://github.com/decorum-guy/iva-games/actions/runs/46206260144/job/141169608937) — **5 failed / 10 passed** in 4.9 minutes. Full House, Lift, Banquet and the online case timed out waiting for element stability in `locator.screenshot`, before pixel analysis. Cinema lost the Dance button when creation ended during its six-click sequence. Second Take's immediate final-state reload/resume passed; so did settings/save/reload, narrow touch and the other successful trial loops. This run does not establish Lift's final result. Intermediate superseded `c5941fe` / `ee231d6` workflow attempts are not counted as completed acceptance runs.
- The next candidate's result belongs in the PR checks and description. An older run does not approve later changes; this file records the observations available at its own commit.
