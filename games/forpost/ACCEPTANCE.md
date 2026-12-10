# Forpost acceptance evidence

The latest local review covers six complete map and renderer combinations, personal deliveries, live invite recovery, iPhone Simulator interaction and a three-client single-slot test. Current results and exact revisions are in [STATUS.md](STATUS.md).

## Archived review through R6

Implementation is in progress. This document records observed results, not a release certificate. Executor-operated browser passages: **0**. Completed automated UI rounds: **6**, none accepted as a whole; one automated full match (FP02, 2D). No public Forpost release has been made by this task.

Sources: the normative project documents merged from PR #41 at `0479cdd43d783afbccc54ed7050637a052edb220`, the local implementation, and actual command results. No remembered conversations or fabricated play sessions are used as evidence.

## Environment limitations observed

The execution environment gives separate commands isolated process and network namespaces. A realtime server launched on loopback port 4274 remained alive in its command session, but a separate command and the cloud browser both received connection refusal. An explicit request to run that loopback server outside the command sandbox was rejected by the configured approval policy (`sandbox_approval: false`). No namespace or permission bypass was attempted.

The cloud browser also rejected inspecting its resulting internal error page because its URL protocol is outside the permitted HTTP/HTTPS protocols. This is not a game failure or a passed browser check.

The installed Chromium wrapper has no matching browser executable. The normal `npx playwright install chromium` download from `cdn.playwright.dev` failed with HTTP 403. No browser rendering, pointer passage, visual FPS, audio listening or physical touch-device result is claimed from that attempt.

The repository's release mechanism currently needs host provisioning before enabling a third image/service. An ordinary two-image release does not implicitly authorize or configure the new realtime service. The implementation preserves the existing fail-closed activation gate. No administrator SSH access has been established in this session.

## Development defects found before browser acceptance

These are integration, code-review and automated-test findings, **not browser acceptance rounds**.

| ID | Finding and original scenario | Change | Verification evidence |
|---|---|---|---|
| D01 | Creating practice without optional weapon/tool returned HTTP 503 | Canonicalize the serialized request shape before fingerprinting | Real HTTP/WS smoke reran practice creation successfully |
| D02 | Client expected different control/phase fields and sent an extra claim field | Match `controlling`, `phase`, strict claim envelope; gate spectator input | Static protocol comparison; browser verification pending |
| D03 | Setting controller every simulation tick reset repair/input | Apply controller changes only on actual transitions | Runtime takeover and pause regressions passed; UI passage pending |
| D04 | Opposite-team transport payload copied escort/private timers | Explicit radar projection, own-team-only private fields | Core privacy regression and filtered real WS snapshots; pixel/audio checks pending |
| D05 | Chamfered model triangles wound inward | Correct generator winding; regenerate 52 GLBs | Structural GLB validation; browser render pending |
| D06 | Maximum-scene server tick exceeded its budget | Navigation/visibility caches reduced routine cost; maximum scene still fails | Frozen f2fe93 p99 wall 48.996 / 15.977 / 22.287 ms; two variants exceed 16.667 ms |
| D07 | Build confirmation closed after a rejected command | Return command success and close preview only on success | Typecheck/lint; original browser scenario pending |
| D08 | Reload/build/delivery sound names did not match engine events | Explicit sound-event mapping; play weapon audio once per sound event | Code audit; audible verification pending |
| D09 | Lobby lacked per-seat team/loadout/bot setup | Ownership-checked setup endpoint and room controls | Platform HTTP tests; browser verification pending |
| D10 | A future runtime image could not recover an older artifact's unfinished match | Retain verified simulation and client artifacts for each match | Real restart/old-artifact smoke passed; final candidate retest recorded by runtime report |

| D11 | Result/reconnect/paused overlays left controls active | Neutralize and disable controls outside connected gameplay | Source audit; UI passage pending |
| D12 | New guest practices could leave the sole resumable prior practice occupying capacity | Explicitly abandon the prior guest practice before creating a replacement | Endpoint smoke passes; repeated UI replacement pending |
| D13 | Occupied pad navigation opened construction options instead of its building | Resolve the selected pad to its current visible building | Typecheck/lint; UI passage pending |
| D14 | Own fighter disappeared on death, making loadout controls inaccessible | Keep loadout in the inspector and add a respawn entry; explain base restriction | Source audit; UI passage pending |
| D15 | Explicit attack moved toward the selected enemy but shot a different priority enemy | Prefer the valid explicit target for fighter/drone fire | Regression verifies actual shots; final core 57 tests pass |

| D16 | Saved mute/volume values were not applied when the audio object was first created | Configure the mixer immediately from saved settings | Source audit and client build; listening pending |
| D17 | Neutral input during host pause received an error that falsely restored connected status; claim did not resume simulation | Gate input/actions by host phase; resume paused matches using fresh admission | Five added client protocol regressions; 10/10 client protocol tests pass |
| D18 | Unlisted power consumers appeared in creation order rather than the core default order | Use explicit priority, RULES.powerOrder, createdTick and ID; identify each pad | TypeScript/ESLint; visible interaction pending |

| D19 | A retained fire-press counter looked like a new press after controller input reset | Reset local input only on fresh session/generation/epoch | Real-core regression reproduces the phantom shot and verifies zero shots after reset; ordinary pause/errors preserve the counter |
| D20 | Releasing a movement finger also released repair held by another finger | Track tool pointer IDs and keyboard ownership independently | Controls EventTarget regressions for own/other pointer, keyboard combination, blur and cancel |
| D21 | Focus on a button/link blocked movement after using the HUD | Keep movement active while preserving native button/link activation and editable-field shortcuts | Controls keyboard/focus/modifier regressions; physical/browser interaction still pending |

## Evidence already obtained

- Full `npm run check` passed: 106 files, 1304 passing tests, one intentionally disabled opt-in 72-match test. TypeScript, ESLint, registry and boundary checks passed. Later explicit-target regression passed in the 57-test core suite.
- `npm run build:all` passed for existing games, portal, platform, Forpost and realtime.
- Same-command real HTTP/WebSocket stack passed 10 checks including all 151 asset hashes, real account admission and acknowledged mode/build actions; this was not browser play.
- Package-boundary validation passed across 301 source files at the full regression checkpoint; pure core imports remained isolated.
- Final core rule/tutorial/privacy suites passed 57 tests at aggregate source hash f2fe9304a57859a8a7767f49f31df9bfba31dfe1e19c0d4de63088bcca367e08. The final technical series completed 72/72 normal matches with zero technicalErrors; see CORE_HANDOFF.md for all rows.
- Seven lessons were walked through with real core commands in automated tests. This demonstrates the lesson predicates, not the usability of their visible controls.
- Realtime tests used actual HTTP, WebSockets and SQLite: signed admission, one-use tickets, isolated guests, controller takeover, idempotent durable actions, empty pause, restart and abandonment. Final rerun results will be recorded below.
- Existing deployment Python tests passed after the third-service changes. Docker itself is unavailable here, so no container-build result is inferred from those tests.
- Original assets were structurally validated. Sources, licenses, hashes, polygon counts and audio measurements are in `art/ASSET_REGISTER.md` and its machine manifests.

## Required release matrix

`Pending` means not accepted. An implementation or passing unit test does not change that status by itself.

| Area | Required evidence | Current status |
|---|---|---|
| Exact build | Client and running server identities; asset hashes; immutable source revision | Pending final candidate |
| Three maps | FP01, FP02, FP03 completed through normal UI to match result | One R5 FP02/2D automated match; all six R6 map cases failed; executor browser access blocked |
| Combat | All three weapons, reload, protection, ray collision, smoke/barrier/repair | Core tests; UI pending |
| Tactics | Own selection, group selection, orders, drones, delivery without direct shooting | Core tests; UI pending |
| Construction | Reservations, physical builder, queue/reorder/cancel, limits and refunds | Core tests; UI pending |
| Power | Relay graph, personal supply, priority, outages, generator restoration | Core tests; UI pending |
| Objectives | Stations, routes, escort, unloading, same-tick deaths/deliveries, overtime | Core tests; UI pending |
| Outcomes | Three-operation progression, side changes, wins/draws, repeat and menu | Core tests; full UI pending |
| Tutorial | Seven actual exercises, skip/restart/resume, isolated save | R6 automated lesson predicates and restart passed; full executor usability acceptance pending |
| Network | 2+3 independent clients; latency/loss/jitter; backpressure; controller handover | Real HTTP/WS smoke and 14 controlled TCP-delay profiles passed on their recorded old artifacts; true IP loss and final-build matrix pending |
| Privacy | Raw views, events, sound sectors, statistics, stale memories and pixels | Projection tests; pixel/audio checks pending |
| Recovery | Crash, durable receipts, owner fencing, 24h empty pause, exact old artifact | Partial tests; final matrix pending |
| Interaction | Every element/state in `UI_COVERAGE.md` | Inventory prepared; specific R2 automated subcases observed, complete state matrix pending |
| Desktop/touch | Keyboard, pointer/touch, focus loss, fire release, rotation, 390×600, 130% text | R6 layout/rotation/native CDP multitouch assertions passed; both headed focus gates failed; physical device and executor acceptance pending |
| Performance | Maximum scene, four-room/hour load, client FPS/frame times on named hardware | Named R3–R6 CI core gates passed; historical local p99 failure retained; three actual four-room attempts failed before an hour; default-3D FPS unaccepted |
| Bot series | 3 maps × 3 sizes × 2 sides × 4 seeds = 72 normal-rule matches | Final 72/72 technical matches, zero technicalErrors; not UI acceptance |
| Human balance | Separate observed matches with shooter and strategy players | Not performed; bot data is not a proxy claim |
| Public release | Accepted candidate, normal merge/CI/deploy, actual public catalog/room/game actions | Not released; provisioning prerequisite unresolved |

## Post-series correctness fixes

These are the technical corrections preceding CI round 2, not browser rounds. Their core source aggregate is `22a7132db389203fa93bb430998c92d4cf632e827a708c74d7c138208c60c768`; 59 targeted tests passed. The previous 72-match result and maximum-scene measurements remain attached to `f2fe9304…`. Later optimization `14d49d29…` and its still-failing performance gate are recorded separately in `CORE_PERFORMANCE.md`.

| Finding | Correction | Actual verification |
|---|---|---|
| New controller generation could acknowledge the previous generation’s consumed sequence | Reset consumed sequence on admission | Reproduced old ACK713 on generation2; real reconnect regression checks initial −1 |
| A slow/failed durable write could expose an uncommitted tick or final outcome | Maintain a separate committed publication boundary | Four runtime fault-injection tests, including failed writer and drain race |
| Silent half-open sockets could delay empty pause twice | Count from the actual last-seen heartbeat | Deterministic runtime regression |
| Temporary human takeover used normal reactions but original strong/novice strategy branches | Use one effective normal profile for all decisions | Two decision regressions fail before the change and pass after |
| Client stopped recovering after one failed renewal and could lose a finished-game receipt | Retry recoverable admission errors; replay original pending IDs after reconnect/control; suspend timeout during pause | 23 mocked client protocol tests pass; not a browser/WAN claim |
| Docker builder lacked git metadata and the build revision | Pass VCS_REF to IVA_BUILD_SHA in builder stage | Source check; actual container build delegated to repository CI |

See `ACCEPTANCE_MATRIX.md` for all F01–F22 and E01–E16 requirements, and the realtime validation report for actual artifact IDs and the two failed load attempts.

## Executor-operated browser rounds

None completed. Any future round must record source commit, compiled client hash, server artifact ID, actual environment, UI scenarios, defects and original-scenario retests here before release.

## Repository CI round 1 — automated, not executor browser play

PR [47](https://github.com/decorum-guy/iva-games/pull/47), branch head `03530767e678fe2017b520d14f1b81665345d8ed`, tree `2f0444e6ed83e4faa845e81c3f166dd035ebd191`; GitHub checks built PR merge ref `4a4fde3f38a727f3434ea233ad822487e9b690a4`. Fresh accepted main `1f571a7fa24a5c682a236d5fa0ef5a499f09c24d` is included.

- [Platform run](https://github.com/decorum-guy/iva-games/actions/runs/46157811110): full check passed **1332 tests in 107 files**, one optional series test skipped; TypeScript, ESLint, boundaries, 55 deployment tests and build:all passed. The network-smoke step failed at reading `participant.statistics.spent`: live statistics are deliberately absent. The corrective test uses its own readonly QA SQLite ledger; privacy is not loosened. The corrected smoke subsequently passed locally, awaiting the next CI run. Downstream portal/District checks in this failed job were skipped, not passed.
- The same platform run's **overdrive-tutorial job passed**. Its [Forpost browser job](https://github.com/decorum-guy/iva-games/actions/runs/46157811110/job/141018214763) completed with **0 passed / 6 failed**. Catalogue navigation, matching build attributes, all three map selections and opening a lesson were reached. Exact label locators for language, building pad and lobby capacity timed out; all three match scenarios stopped before room creation. The mobile test's teardown masked its first timeout. **No match was played to a result.**
- Corrected selectors use the real combobox role and visible label prefix; mobile settings use the visible Game menu. Playwright now preserves the originating mobile error and limits individual actions to 15 seconds while keeping the full match deadline unchanged. Static checks and discovery of the same six tests passed; original-scenario browser replay is still pending. These are test-harness corrections, not a passing acceptance claim.
- [Release image run](https://github.com/decorum-guy/iva-games/actions/runs/46157811112): **all three images** (chess/platform/realtime) built and passed isolated runtime/volume verification. Publish and deploy jobs were **skipped** on this PR.
- [Colossus review](https://github.com/decorum-guy/iva-games/actions/runs/46157811117): rules/server tests, full build and Colossus browser tests passed. This is regression evidence for the existing game, not Forpost acceptance.

## Public catalogue observation

The executor opened `https://iva-games.pro/games` in the cloud browser and waited for the actual catalogue to render. It showed «Пробный стол» and «Район» as playable and «Гавань» as coming soon. There was **no Forpost card**. This was a read-only inspection of the existing public site, not a Forpost game round or a publication of this branch. The visible catalogue did not expose its exact deployed commit; no public Forpost revision is asserted.

## Repository CI round 2 — automated, not executor browser play

PR head `0120205d3b4ac8399ab394a0eafe896d7e03eb67`, tree `87803efc0a68a84b5304f11df2e468a4281d912b`; the observed checkout and client/server build revision were GitHub merge commit `f957ca52d7e3899f9075a7a4197d6b18e3fcb27f`. This round does not test subsequent local renderer, admission, core or control changes.

- [Platform general check](https://github.com/decorum-guy/iva-games/actions/runs/46160751975/job/141027294700) **passed**: 1351 tests / 108 files, one optional series skipped; types, lint, boundaries, 55 deployment tests, full builds, real network smoke and existing portal/District browser regression steps. The earlier statistics-fixture failure is closed by its original real-server scenario. Overdrive tutorial and [Colossus review](https://github.com/decorum-guy/iva-games/actions/runs/46160751960) also passed.
- [All three release images](https://github.com/decorum-guy/iva-games/actions/runs/46160751947) passed their actual container/volume checks. Publish/deploy were skipped.
- [Forpost automatic browser job](https://github.com/decorum-guy/iva-games/actions/runs/46160751975/job/141027294468): **2 passed / 4 failed**, no complete match. Catalogue/build identity/all maps/RU–EN/settings persistence passed. Touch layout, 130% text, visible menu-to-settings route, 2D and rotation passed. These replay and close the corresponding R1 selector/navigation failures.
- FP01/FP02 created real account rooms, started matches and loaded the pinned client. Their initial battle wait failed: preparation remained at 15 seconds and the UI reported a saved pause. The cause is not yet established; a blocked client and missing application heartbeats are a hypothesis, not a measured conclusion.
- The construction lesson accepted both real orders but did not complete them. After the timeout the visible clock had advanced about two simulation seconds, with both orders still queued. Browser scheduling/rendering requires diagnosis; this is not a passing build lesson.
- FP03 reached two actual operation results (1:1). During the transition, its result overlay intercepted an Escort click, and the automation failed before the third operation. The full match was not completed. The correction must handle an observed phase transition through the visible interface, without forced clicks or removing the overlay.

Independent executor browser rounds remain **0**. There have been **2 completed automated Forpost UI rounds**, both failed overall. New interaction scenarios and isolated map jobs are prepared for the next candidate; discovery/static validation is not their execution.

## Candidate corrections prepared for CI round 3

These changes have source/unit validation and are awaiting original-scenario browser replay. They are not counted as a third executed UI round yet.

- Restoring a lesson now resets the local input stream's consumed fire sequence, preserving the lesson itself. The regression failed before the fix and passed afterwards. Enter and Space release only the tool input that they own; two regressions failed before the fix and passed afterwards. Gameplay buttons and dispatched actions share the same paused/modal/result/controller guard.
- Scene work reuses unchanged visibility contours, fog textures and hazard geometry. There were 580 exact comparisons with the previous contours and six invalidation/upload tests. Default 3D, shadows and sight rules are preserved. Node CPU timings do not establish browser FPS or prove the cause of R2's stalls.
- The FP03 automation tolerates a click timeout only when it has actually observed a new operation or result phase. It never force-clicks through the result screen. Every suite now logs bounded failure diagnostics without world snapshots, cookies or tokens.
- The UI suite contains 17 scenarios in three files: existing map/catalogue checks, all seven lessons and associated settings/economy/control assertions, plus native Chromium-emulated multitouch. CI isolates each map in its own real server/database/browser job and runs the interaction suite separately in WebKit. No new UI scenario is accepted before execution.
- The complete local unit run initially had 1399 PASS, one skipped test and a timeout in the existing Remorse king-fracture test. Its four original tests passed alone. Repeating the full suite with two workers passed **1400 tests in 114 files**, one optional series skip; no test timeout or old game source was altered. TypeScript, ESLint and boundaries passed; **55 infrastructure tests passed**. A subsequent narrow cgroup-ancestor correction has its own 14 passing capacity tests. The final CI checkout will bind these changes to one immutable revision.
- Admission FIFO/reservations, resource checks, durable commit batching and explicit age/CPU metrics are implemented in this candidate. A production capacity profile is not asserted; the conservative fallback permits one room. Exact-artifact network replay and the four-room/hour gate remain separate requirements.

## Repository CI round 3 — automated, not executor browser play

PR head `5cc963b84aa8401e24621e595beca9ed16f9e0ae`, tree `f3ff57573fb9ce7f3399e6cc0312aee56160943e`; actual CI checkout/build `d0e1833c75685ce51612b58bac3db2e555cdf1f5`. Runtime artifact `sha256:f9190c52e5085d217299aec0957894aed6694028b639618f382b8903a7956826`; CI client content `sha256:7a2aa7a3428005155829e41523d0beef3dd7fa5cd74c4501ada86ded91fd42e3`. Sanitized observations: [ci-round-3.json](qa/ci-round-3.json).

- [Chromium interface](https://github.com/decorum-guy/iva-games/actions/runs/46164755197/job/141039707438): **13 PASS / 1 FAIL**. All ten interaction cases passed in the explicitly selected 2D renderer, plus catalogue/settings, mobile layout and native browser-emulated multitouch. Six lessons reached their completed predicates; the infrastructure interaction checked cancellation/refund but did not yet wait for completion. Default-3D construction still failed: about three simulation seconds advanced during the observed 60.4 seconds. SwiftShader frame p50 was 266.6 ms, p95 350 ms; 215 long tasks totalled 59.155 seconds. No page errors were reported. This identifies slow rendering/scheduling, not its precise expensive operation.
- [FP01](https://github.com/decorum-guy/iva-games/actions/runs/46164755197/job/141039707659), [FP02](https://github.com/decorum-guy/iva-games/actions/runs/46164755197/job/141039707741) and [FP03](https://github.com/decorum-guy/iva-games/actions/runs/46164755197/job/141039707679) all **failed**, with no complete match. Every pause explicitly reported `SERVER_BUSY`. FP01/FP02 paused during preparation; FP03 reached battle first. Worker p99 was 2.3 / 3.1 / 3.7 ms, durable commit RPC p99 155 / 261.5 / 79.1 ms, maximum commit 267.3 / 396.2 / 343.6 ms. `storageFailures=0`; connection queues were empty. Missing heartbeats are not the observed cause. Writer/checkpoint attribution remains under investigation; thresholds and `synchronous=FULL` are not relaxed.
- [WebKit 27.2](https://github.com/decorum-guy/iva-games/actions/runs/46164755197/job/141039707733): **9 PASS / 1 FAIL**. Tab-switch firing continued after `bringToFront`; R3 did not record a real blur/visibility transition. Installed Playwright's WebKit setup forces active/focused state, so driver behavior is a hypothesis requiring an explicit focus-loss precondition, not a confirmed Safari game defect.
- Across Chromium's 17 and WebKit's 10 executions: **22 PASS / 5 FAIL**. These are automated scenarios, not 22 full games or physical-device checks. Complete browser matches and executor-operated Forpost passages remain **0**.
- [Strict maximum-scene CI probe](https://github.com/decorum-guy/iva-games/actions/runs/46164755197/job/141039707705) **passed** the unchanged 500-sample, 30-warmup, p99 <16.667 ms criterion: smoke 7.492575 ms, barriers 4.326724 ms, mixed 2.698969 ms. Runner: Node 24.22.3, AMD EPYC 7763, available parallelism 4 and about 16.76 GB reported memory; explicit cgroup quotas unavailable. This named CI result does not erase the local 17.939 ms failure or establish production capacity, a four-room hour or browser FPS.
- [All three images](https://github.com/decorum-guy/iva-games/actions/runs/46164755199) passed actual container checks; publish/deploy skipped. [Colossus review](https://github.com/decorum-guy/iva-games/actions/runs/46164755218) and Overdrive tutorial passed. [The general check](https://github.com/decorum-guy/iva-games/actions/runs/46164755197/job/141039707765) also passed 1401 tests in 114 files (one optional skip), types/lint/boundaries, infrastructure checks, full builds, real network smoke and existing-game browser regressions.

Local real-server smoke R6 on the identical source tree passed **14/14**, including lost purchase ACK/SIGKILL/recovery and exact prior runtime/client restoration. Its local build revision gives client hash `sha256:0b5313c7c6ef1456ba7c9dd554a81860bd2535c7add5f33bcd389aa93a48f48c`, distinct from CI. Its two-room profile is explicitly a test fixture; maximum observed commit batch size was one. R5 core series finished **72/72**, with the same recorded game outcomes as R4; this does not replace the failed browser passages.

There have now been **three completed automatic Forpost UI rounds**, all failed overall. Further candidate work adds separate 2D full-map passages while preserving all three default-3D checks, finishes the infrastructure lesson after its refund case, records actual focus history and measures writer/render work. These additions remain unaccepted until replayed on another exact build.

## Candidate corrections for round 4 — not an executed browser round

The old lesson scheduler ran one core step per main-thread timer callback. R3's long tasks therefore delayed the tutorial clock itself. The candidate moves that isolated simulation into a module Worker with fixed 30Hz steps and at most two catch-up steps per timer cycle. It never substitutes a larger dt or advances from render frames. One unconsumed view bounds Worker-to-UI delivery. A genuine new input sample has a new sequence; 250ms input expiry, the core expiry and a discarded press counter prevent blocked UI or delayed neutral samples from reviving old fire.

Acknowledged lesson actions are saved before their receipt resolves. The client caches the exact serialized world paired with its latest displayed view, saves that synchronously on pagehide, and requests a final Worker flush on ordinary close. Reload cannot reliably await a final Worker reply: recovery is from the last delivered snapshot, not an asserted unavailable final tick. A later lesson owns the save; an older worker cannot overwrite it. Pagehide neutralizes input without permanently closing a page that may return from the back/forward cache.

The focused engine/client run passed **31 tests**: eight Worker clock/input/lifecycle regressions and 23 existing protocol tests. The transport fixture uses the real core with asynchronous message delivery and controlled test timers; this is not native Worker execution, browser FPS or a fourth UI round. TypeScript and the owned ESLint checks passed. The unchanged default-3D construction scenario still needs its original browser replay.

Other R4 preparations include bounded static geometry merging, read-only render wall-time counters, actual blur/visibility history, and a native Web Audio scenario for the 29 shipped WAVs. That scenario checks real decode/voices, fresh cues, mute and saved-lesson reload without replaying old shots. Source/static checks do not establish native audio execution or listening. The writer checkpoint candidate and version-retention image/preflight work likewise require combined build and real recovery/container replay.

A source-derived navigation race is also corrected: a delayed create/ticket response must not reopen a game over a newer menu or lesson. A navigation generation guards these transitions and later session callbacks; a cancelled create attempts to abandon only its returned match. The prepared UI regression holds delivery of a real server response, selects another real lesson, then requires app-driven cleanup and a working new lesson. Practice fixtures now clean up their own matches after assertions so the one-room admission guard remains active. This scenario has passed discovery/types/lint, not native browser execution yet.

The capped-image harness has 17 passing Node fixture tests. Its planned four-room hour uses the actual production image bytes, a separately labelled diagnostic admission profile and observed cgroup resources. Socket closure, stopped ticks, storage failure and queue overflow cannot silently reduce the workload. No production capacity profile is generated from these fixture checks.

### R4 local combined verification and real network R7

The normal merge includes accepted main `81597cefd83ba278bbaa41c782b1e6aa7f9d0999`, including PR49/51/52. The sole HTTP-route conflict retained both room-history operations and Forpost setup/tickets. Clean local commit `e5f91064e1ece289c719356f19c2456b8b93d0af`, tree `99ba139440905da0e3b497eaf3f0249c55bc3ce8`, passed boundaries, global TypeScript/ESLint, **1440 tests in 120 files** (one optional series skip), **17 profile-harness tests**, **74 infrastructure tests**, and `build:all`. Infrastructure tests mock host activation; their `ACTIVE` messages are not a deployment. Exact commands, exit codes and raw-log hashes are recorded in [local-round-4.json](qa/local-round-4.json).

Real HTTP/WS/SQLite smoke R7 on that exact build passed **14/14**, exit 0, 57.909 seconds. It replayed the real purchase/lost ACK/SIGKILL/one charge-and-receipt scenario and continued an older exact runtime/client after a controlled compiled-artifact change. All own server processes shut down normally. Runtime: `sha256:e943da72ab09c23299e5649a6339a40dc02807a7cced95f98467a1f7c31abbb7`; local client: `sha256:f03c0ec6de5fa1ca95e133deaad04450c46cfcf5883241e6ccd3e0d3378283a9`. New source inventory `iva-forpost-source-2` covers 245 files and hashes to `9de79f7fe50cde2e0c51256b07c2dc05325f38732bc55621696b4d29b348023a`; it is a broader inventory than the old 55-file R6 method. Core hash remains `14d49d29954d0f7f427feea026beb23113699ff8ecb36ec4480f61f339a61e68`.

Observed functional-probe metrics: worker work p99 5.2 ms, worker RPC p99 11.7 ms, commit RPC p99 19.4 ms, writer transaction p99 9.9 ms, writer queue p99 4.9 ms, checkpoint p99 7.5 ms. Storage/checkpoint failures and queued output bytes were zero. FULL remained `synchronous=2`; `wal_autocheckpoint=0`. The two-room admission is still an explicit synthetic test fixture, observed maximum commit batch size is one, and the new sealed-image path is not exercised by this local non-container probe. These numbers do not close the R3 browser overload failures, prove causation, or accept capacity. Native browser, image and hour jobs must report their own CI checkout and client hash.

### R4 dispatch correction — zero browser executions

Remote commit `c678ac4fc581ef646df4512722964c54d20581ce` has the exact local checkpoint tree `9f281b5f954d326236841a6e10d3b2f289f92761`. [Workflow run 46171589955](https://github.com/decorum-guy/iva-games/actions/runs/46171589955) failed before creating any jobs. Source review found `runner.temp` in job-level `env`, where GitHub's [context availability table](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability) does not allow `runner`. The variable is moved to the actual measurement step's `env`, which does permit that context. Native job execution is still required to confirm the correction; YAML parsing alone did not catch the semantic error. This dispatch failure adds no browser round and no match.

Accepted documentation PR53 advanced main to `7c2be21db5743b15b4a42d708ac959039c6b725e` during that dispatch. It is included by a normal merge. The AGENTS conflict preserves the new complete-cycle rule and both PR41 sections verbatim. No game/runtime source changed after the tested `e5f9106` build; new CI must nevertheless identify its own final checkout.

## Repository CI round 4 — automated, not executor browser play

PR head `19042c8ad92a9c638370f8db8411dec7df963d75`, tree `f1ad83d218111a6296b5f2b658fa78c7685d8129`; actual checkout/build `51748ae944081b5a33a08a630b42b31310b09546`. Runtime `sha256:e943da72ab09c23299e5649a6339a40dc02807a7cced95f98467a1f7c31abbb7`; CI client `sha256:a830bb0b9488e243f0ef16276daaf3a7d4ae838716a166e01d2a0cf9fbf26065`. The local client above is a separate build. [Completed evidence](qa/ci-round-4.json) preserves job IDs, log hashes and measurement boundaries.

The corrected workflow created native jobs. [Platform run 46171988515](https://github.com/decorum-guy/iva-games/actions/runs/46171988515) finished with failures. Across 22 Chromium and 10 WebKit executions: **20 PASS / 12 FAIL**, no skips. There are now **four completed automated Forpost UI rounds**, all failed overall; **zero complete UI matches and zero executor-operated passages**.

| Scope | Actual result | Boundary |
|---|---|---|
| Chromium interface, job 141062236049 | 12 PASS / 4 FAIL | Default-3D construction/queue/power/save-resume passed in 37.4 s, replaying the original R2/R3 defect after the Worker correction. This does not accept rendering FPS. |
| Native audio in that job | All 29 WAVs decoded; fresh order/carbine voices, mute, consumed muted events and reload without old shots passed | Native APIs without audio mocks; no listening or physical-device claim. |
| Lessons/settings/touch | Infrastructure now cancels/refunds, rebuilds and reaches completion; power/squad/cover/delivery, settings and native-emulated multitouch cases passed | First-lesson restart failed before its first movement objective. All seven lessons are not accepted together. |
| WebKit 27.2, job 141062235876 | 8 PASS / 2 FAIL | Restart and actual focus-loss preconditions failed. Final lesson → separate real practice passed here. |
| All three maps, each 2D and 3D | Six full-match failures after actual paused/SERVER_BUSY messages | FP01/FP02 stopped during preparation; FP03 reached battle. No full match result. |
| General check, job 141062235578 | Types/lint/boundaries, 1440 tests / 120 files (+1 opt-in skip), 17 profile-harness and 74 infrastructure tests, full build and 14 real HTTP/WS cases passed | The subsequent District territorial browser helper failed; the overall job is not green. |
| Existing-game browsers | Chess home, portal, avatar and preceding District suites passed; compact trade six variants/audio eleven checks. Overdrive 16 PASS/2 skips; Colossus 36 PASS/2 skips | Territorial cancellation remains separately recorded below. |
| Images, run 46171988502 | Chess/platform passed; realtime failed before Docker build | Collector rejected the live portal HTML fallback. Publish/deploy skipped. |
| Four-room hour, job 141062235867 | Same collector failure before Docker build | Workload never started; not an additional short load attempt or completed hour. |

### Defects and original-scenario retests

| ID | Observed scenario / failure | Correction or next discrimination | Actual retest |
|---|---|---|---|
| D22 | Default-3D lesson construction should complete and reopen its saved world; R3 clock stalled | Fixed-30Hz tutorial Worker and bounded view/input lifecycle, shipped before R4 | **Original R4 native scenario PASS**, including completion/save/resume. |
| D23 | A real room on every map should reach its match result; six R4 scenarios instead paused with SERVER_BUSY | Separate PASSIVE checkpointer did not close the defect. Measure checkout filesystem, small-file fsync and existing FULL writer; no durability/overload relaxation | **OPEN**, zero complete matches in either renderer. |
| D24 | Restart lesson 1, then move with the visible Restart button focused; the test pressed its key before the new Worker was ready | Wait for old button detachment, renewed connected/enabled view, then focus its new visible button | Source/types/lint passed; browser replay **pending**. |
| D25 | Last lesson created a real Chromium practice, but pinned-client navigation invalidated the test response-body read and prevented fixture cleanup | Capture actual route.fetch response before unchanged fulfillment; require 201 and matching persisted ID; cleanup only that context's room | Static checks passed; browser replay **pending**. Following lifecycle case's actual 503/ROOM_LIMIT is not a confirmed product-navigation failure. |
| D26 | Fire, then activate another tab; neither R4 driver produced required real blur/visibility loss | Chromium disables Playwright's forced focus through public CDP, then still requires actual initial focus/loss. WebKit unavailable capability stays explicit | R4 **FAIL** of capability precondition; no fake DOM event, skip or weaker ammo assertion. Chromium replay pending. |
| D27 | Compatibility read returned HTTP 200 portal HTML instead of inventory JSON | Narrow proof of independently observed legacy shell, health and exact legacy catalogue; unknown responses fail and actual-volume preflight remains | 15 focused Python tests and actual public collector read passed. Docker/image/hour replay **pending**. |
| D28 | District author withdraw: disabled button → detached → 30s click timeout | Accepted product owns stale retries while the old helper also clicks again. Narrow helper observes one click and actual 200 for same intent/actionId | Source-derived probable cause; failed log does not prove a particular 409. Static checks and six retry-policy tests passed; browser replay **pending**. |
| D29 | Default 3D kept producing long frames after host pause | QA-only bounded RAF camera/layout/animation/effects/submit and synchronous Scene timings, optional numeric LoAF | Instrumentation, **not a performance correction**; GPU completion/React render and commit remain unmeasured. |

The 2D FP01/FP02 runs had approximately 16.7 ms median frame intervals and zero observed long tasks, yet paused. Worker work p99 was 0.8 ms, commit RPC p99 138.9/176.4 ms, writer body p99 0.4 ms, transaction-minus-body p99 119.5/173.7 ms. The server failure also occurs without slow 3D frames. The latter timing includes transaction boundaries, locking and scheduling: **it is not exact fsync**. Storage/checkpointer errors were zero.

FP03 failed its assertion roughly twenty minutes after the already observed pause. Its final cumulative latency includes later paused activity; 3D commit p99 23.4 ms does not negate the earlier overload (maximum 246.9 ms). The next scenario fails at its next observation of an actual overload message. Match-result, escort and privacy requirements remain mandatory.

The unchanged 500-sample maximum-scene gate passed: smoke **4.980646 ms**, barriers **3.170490 ms**, mixed **3.185302 ms** p99 wall. Node 24.22.3, AMD EPYC 9V74, parallelism 4, reported RAM 16,759,435,264 bytes; explicit CPU/RAM quotas unavailable. This neither erases the local 17.939 ms failure nor accepts production capacity.

### Prepared next candidate

Precondition/cleanup/focus/collector/District-helper changes await a new immutable build. A separate storage diagnostic uses the actual checkout disk and existing RealtimeStore.commitBatch with FULL/WAL/PASSIVE unchanged. Optional tracing follows only its own child and is distinguished from baseline. CI supplies an outer timeout because internal metadata/cleanup awaits are not all abortable. Only sanitized stdout/summary is published; private report/source/raw files are not uploaded. Diagnostic completion is not a capacity PASS.

### Local verification of the post-R4 candidate

Clean local commit `4730994b95746b31ecf6e5c99415a814957c6e8c`, tree `d24ee6afd350d27267a6022681117040f3e750f1`, passed boundaries, global types/lint, 26 Node harness tests, 80 infrastructure tests and the Forpost client build. [Exact commands/exit codes/log hashes](qa/local-round-5.json). These are focused candidate checks, not another executed UI round, full unit-suite rerun, image build or deployment. New native CI must report its own checkout and client/runtime identities.

## Repository CI round 5 — automated, not executor browser play

Actual completed [platform run 46175575314](https://github.com/decorum-guy/iva-games/actions/runs/46175575314) checked PR head `defb53049ffc594a42c01eb61cdc0a8667f4d756`, source tree `7b3bfe3688c52a5da1833e18a288fe7cd75d6db5`, merge/build revision `9ebeb9e75054876409d81e615743254a1ba976ac`. Runtime `sha256:e943da72ab09c23299e5649a6339a40dc02807a7cced95f98467a1f7c31abbb7`; client `sha256:45e5392176830ca3b151d7956e63a228a26a51046f5fcabeb3d52fbb388a76d1`. [Sanitized numeric evidence](qa/ci-round-5.json) retains source identities and raw-log checksums, not session credentials or raw worlds.

**25 PASS / 7 FAIL in 32 UI executions:** Chromium 16/22, WebKit 9/10. FP02 in 2D completed one real network match through visible controls in 9.5 minutes: actual tactical escort order, two operations, final winner B, tick 16775, result panel and return to menu. This is one automated passage, not executor-operated play, acceptance of all maps, successful delivery by the controlled team or 3D performance. The controlled team recorded zero deliveries in that match.

Four map jobs (FP01/FP03 in both renderers) observed an actual `paused/SERVER_BUSY` message. FP02 3D failed differently: a 1500ms click timed out after an enabled, visible and stable fighter button reached the scroll-into-view step. No overload pause was observed in that job. None of these five map failures is converted to a pass by the independent FP02 result.

| Finding | Original-scenario replay in R5 | Remaining boundary |
|---|---|---|
| D22, default-3D tutorial clock | Construction/queue/power/completion/save-resume PASS again, 38.5s | 3D frame-time acceptance still open |
| D24, restart before new Worker readiness | First lesson and movement with visible Restart focused PASS in Chromium 7.4s and WebKit 9.9s | Physical keyboard/device matrix not inferred |
| D25, practice response/cleanup | Final lesson → real HTTP201 practice PASS in both; subsequent rooms=0. Late-response lifecycle PASS: create201, abandon200, new lesson0 retained and mode action accepted | Not a full online matrix or arbitrary navigation proof |
| D26, actual focus loss | Both headless drivers failed `BROWSER_FOCUS_LOSS_UNAVAILABLE` after confirmed initial visible/focused state; Chromium CDP override was actually disabled | Fire-release assertions after the missing event did not run. Same test is prepared for headed Xvfb in R6; no event fabrication or skip |
| D27/D30, legacy collector | Both image/hour jobs reached the new legacy branch but failed before Docker because the portal asset filenames changed | Canonical two-token correction has 20 focused tests and a fresh actual public read; container replay still pending |
| D29, slow default 3D | FP01 RAF callback p50/p95 2.4/5.4ms while frame gaps were 266.8/350ms; no measured Scene phase explains the gap | React render/commit, async model completion and GPU completion remain unattributed; no quality reduction or FPS claim |

Native Web Audio replay again decoded all 29 WAVs and verified fresh cue/shot, mute stopping voices, consumed muted events and absence of old shots after reload. No listening occurred. Browser-emulated native touch passed again; no physical phone was tested.

The unchanged core p99 gate passed its original 500 measured samples and 30 warmup steps: 6.322694 / 4.501500 / 3.484693ms. Separate bounded storage diagnosis completed, with actual plain-file fsync p99 118.640ms and FULL SQLite Store.commitBatch call wall p99 18.818ms untraced / 13.538ms traced. The different CI jobs are different machines and windows; these data do not prove every map pause is caused by fsync. Details are in the [writer report](../../docs/iva-games/REALTIME_WRITER_2026_11_28.md).

Chess/platform images, Overdrive (16 PASS/2 SKIP) and Colossus (36 PASS/2 SKIP) passed. Realtime image and the four-room job stopped before Docker/workload; both are failures, with zero seconds of new load. Publish/deploy were skipped. No public revision is accepted.


### R5 shared-game replay and next terminal-phase correction

General job141073352848 completed **success**:1440unit/120files(+1opt-in skip),26Node-harness,80Python, types/lint/boundaries,build:all,14realHTTP/WS and all existing-game browser steps passed. D28's original District territorial passage now completed with trade/groupCancel/restart true,298commands,29rounds and one winner. The accepted200/retry assertions stayed active; this does not reconstruct the missing POST trace of R4.

D31 is a separate newly reproduced runtime defect: after a delayed durable final transition, the scheduler's unconditional backlog check could overwrite finished/abandoned/pendingOutcome-paused with SERVER_BUSY. The narrow phase guard applies overload only while still running. [Deterministic red/green evidence](qa/runtime-terminal-phase.json): three failures before,11/11 publication tests after, including a positive control that still pauses an overloaded running match. The1500ms delayed writer-RPC confirmation is fault injection, not an observed1500ms fsync. FULL, thresholds and the committed publication boundary are unchanged. This correction requires a new runtime build and native replay; it does not explain or close the preparation-time map pauses.

## Repository CI round 6 — automated, not executor browser play

PR head `dae2eabfaaa03bd186b14b34a566b5af5a7fffd5`, tree `50a7b075bfbead0a4328e140b3679c011d347ac0`; actual checkout/build **`4c3c86fb405f11409a48fb941f8be72c077b00d6`**. Runtime: `sha256:98a6727de9c2a9a6b63664cffa8b96842dd3fdc7ed6d78338f9b4f6e7cb62561`; CI client: `sha256:77bdcc2d7d64fbfa36a830e46f68c7dcd10d3312d5384969cea3b5a7f04e4f4d`. The local `a3312fc` client differs and is not substituted for the CI client. [Completed R6 evidence](qa/ci-round-6.json) records individual job IDs and raw-log hashes.

[Platform run 46179995591](https://github.com/decorum-guy/iva-games/actions/runs/46179995591): **24 PASS / 8 FAIL / 32 UI cases**, no skips. Passed cases: Chromium 15/22, WebKit 9/10. Completed UI matches: 0 this round; 1 across all rounds (R5 FP02/2D). Executor-operated Forpost passages: 0.

| Scope | Completed result | Limit |
| --- | --- | --- |
| Chromium interface | 15 PASS; default 3D construction: 25.8 s; native 29 WAV: 7.2 s; native CDP touch: 8.2 s | No listening, physical phone or whole-game visual acceptance |
| WebKit interface | 9 PASS; seven tutorial predicates, restart, final lesson → real practice | The job prints checkout/outcomes, but no independent runtime/content hashes |
| Late practice lifecycle | PASS in 31.0 s; real 201, appAbandon 200, new lesson 0 retained, next mode action accepted | Actual response delay: 272.17 ms; other timings are not established |
| Six map jobs | 0 PASS / 6 FAIL; all observed actual SERVER_BUSY | FP01/3D later timed out on the mode switch disabled by the pause; no R6 result/replay |
| Two required headed focus jobs | 0 PASS / 2 FAIL; actual headless:false and DISPLAY | No real blur/hidden; subsequent stable-ammo assertions were not reached |
| General check | 1452 unit tests / 121 files + 1 opt-in skip, 26 Node, 85 Python, types/lint/boundaries/build-all, 14 real HTTP/WS checks: PASS | Automation, not executor passage |
| Existing games | PASS: Chess home 8, portal 18, District territorial 161 commands / 15 rounds / 1 winner; Overdrive 16 PASS / 2 skip, Colossus 36 PASS / 2 skip | Not Forpost acceptance |
| Three Docker images | PASS; realtime manifests: 0→1→1 | Isolated CI volume, not production; publish/deploy skipped |
| Four-room hour | FAIL after 389.063260 s load / 402.056788 s wall time; 4 technical matches / 8 admissions | No completed hour; generic failRoom count: 4; no registered overload pause; cause unknown |

### Defects and original-scenario retests

D22 default 3D lesson clock/build passes in R4/R5/R6; this does not establish acceptable SwiftShader FPS. D24 restart/focused-keyboard passes in R5/R6 in both browsers. D25 final lesson → practice and D30 late-response cleanup pass in R5/R6 with real 201/200 responses, the retained lesson and an accepted next action. D27 collector canonicalization passes the original **native realtime Docker sequence** in R6, including actual seal/store/drain/restart/readmission; host preflight remains outstanding. The D28 District territorial scenario passes in R5/R6; the earlier failed HTTP response remains unknown.

D31 terminal guard is in the R6 runtime. Controlled writer confirmation delayed by 1500 ms retains finished/abandoned/pendingOutcome and running-overload protection; native network/image checks pass. This does not repair preparation-phase overload. D23 SERVER_BUSY remains open in all 6 map cases; D26 focus remains open in both headed drivers; D29 default 3D remains slow.

### Actual runtime correlation

[Bounded trace](qa/ci-round-6.json): tick 472 → RPC 252 / store 473 / batch 222. Worker: 0.541 ms; commit RPC: 1756.874 ms; queue: 2.117 ms; writer execution: 1754.367 ms; reply: 0.287 ms; backlog: 1757.066 ms. SQLite transaction maximum 1754.317 ms matches this interval. Freeze: 19.780494 s; ordinary durable pause confirmed. The trace has 474 rows, with one concurrent consumeBridge pending. The trigger is complete, with no eviction, truncation or missing link. Completeness of the entire trace is not claimed.

This localizes one interval inside writer execution; it does not separate fsync, locking, the SQL body or descheduling. Cumulative checkpoint max 1617.086 ms has no exact temporal pairing. In the separate storage job, untraced commit p99/max was 1.793/3.485 ms, traced p99/max was 20.693/94.428 ms, and measured writer fsync max was 92.973 ms. These measurements came from a different runner/window and do not attribute the map event.

The unchanged maximum-scene gate with 500 samples / 30 warmup passed: p99 **4.847924/3.089975/3.061874 ms**. The older local failure at 17.939 ms remains in the record; capacity is not accepted.

### Hour and following candidate

R6 is the third actual 4-room workload; R4/R5 never reached load. Actual limits: 2 CPU / 2 GiB / swap 0. There were 4 technical matches (FP01×2, FP02×1, FP03×1), followed by observer closure, health failure and drain failure. Pauses: 0; stepWork p99: 3.6 ms; commit p99: 13.8 ms / max 31.662 ms; CPU headroom ≥53.41%; peak memory headroom ≥64.58%.

`storageFailures` counts generic failRoom calls. The original error was discarded; no uploaded artifacts or private server.log are available. **The R6 hour failure's root cause is unknown.** The last sampled WAL size, 61,960,712 bytes, is below 64 MiB and does not prove a later guard failure.

After R6, a separate bounded experiment with real SQLite and an explicitly injected pinned reader reproduced the allocated-WAL latch. After reader release, all 16,334 frames were checkpointed and quick_check was ok, but the 67,296,112 allocated bytes still failed the 64 MiB guard. Diagnostic SQLite TRUNCATE restored the budget and preserved 4 world hashes. Narrow native reclaim and fixed first-failure reason counters are implemented for the next candidate. The byte-identical local scenario now reclaims automatically before its manual control, with matching world hashes and journal sequences; see [exact replay](../../docs/iva-games/REALTIME_WAL_RECLAIM.md). These results do not retroactively establish the R6 cause or constitute a passing hour replay.


## Candidate R7: owned delivery and clean local checkpoint

This is preparation, not a completed seventh browser round. [Local evidence](qa/local-round-7.json) records clean commit `4817856`: boundaries, types, lint, 1462 tests in 121 files (+1 skip) using one worker, E2E discovery, `build:all` and 14 real HTTP/WS scenarios passed. Earlier ordinary parallel checks on `fdf6f02` twice timed out in the unchanged main kingFracture white test at its existing 5000 ms limit; the original file replay and serial full suite passed. Four type diagnostics in new E2E callbacks were corrected before the successful typecheck. These failures remain in the record.

[Owned-delivery regression](qa/own-delivery-regression-r7.json): the same frozen tests produced 5 FAIL / 44 PASS on old production sources and 49/49 PASS after the patch. Personal delivery credit now uses the eligible unloading list, excluding protected/dead/noncombat participants. The squad lesson strengthens the broader E13 requirement with an actual independent drone delivery; the final lesson requires fighter-autopilot delivery and a finished operation. Previously completed saves retain their status; an unsuccessful final lesson offers retry guidance.

The full UI candidate keeps normal 1v1 and the original match timing, but now uses visible dock/drone/respawn controls and requires a witnessed autonomous unload of the delivered vehicle, positive team and personal delivery credit, correct visible results, an unchanged restored result and a new-room replay. No live success is claimed before execution. R5 FP02/2D remains a completed historical UI match with zero own deliveries under its older assertions.

Candidate core `805ab712…` and source `1a385fd9…` differ from R6, so earlier differential/bot/performance evidence is not silently transferred. The subsequent normal merge `44fe1e7` includes accepted main `bcb69e7` / PR55. Only a District QA helper required compatible conflict resolution; accepted diagnostics and stricter intent checks were retained, syntax/lint passed and all 252 Forpost source hashes still agree. Exact native combined CI remains required.
