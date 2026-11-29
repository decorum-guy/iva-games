# Test Bench: functional completion, 29 November 2026

This is an ongoing coordinator-led audit of the existing `8de8f287` candidate, not a release approval. Tests below are automated software checks; they are not human play, physical-phone/Safari evidence or actual listening. The owner has deferred human and physical-device acceptance for this release; unrun checks remain unrun.

## Slow tutorial: reproduced physical defect

The old UI failure is intermittent: the original production bundles passed one fresh direct Chromium 156 run here, including the six-step 3D lesson, a complete ordinary 2D cup (two isolated account contexts and two labelled bots), all twelve three-cargo stage results, interruption/restart recovery and the beginning of a rematch. The unchanged bundle identities matched the recorded candidate-13 output. This does not disprove the earlier delayed-run tutorial failure or accept a new source revision.

A deterministic real-Rapier reproduction uses the actual tutorial track, its permitted front-terrain/rear-road build, one normally loaded capsule and the visible HUD's one-decimal speed. With a requested 0.85 m/s and throttle/brake decisions every 200, 300 or 400 ms, v1 can stop indefinitely at about 10.63, 11.63 or 12.63 m while retaining cargo and consuming its battery. A 500 ms decision interval also reproduced the stall. There is no timer jump, position injection or altered collision surface in that reproduction.

The cause is the tire force direction. Projecting the wheel-forward vector onto a slope produces a vector shorter than one. Scaling it directly by motor force therefore silently reduces the requested force in newtons. At one observed stalled rear-wheel contact, the resulting forward force was about 16.17 N and the opposing normal-spring component about 16.166 N, despite full throttle. The low-speed vehicle never climbed the rib. Normalizing the tangent preserves the intended tire-force magnitude. The track, motor, grip, cargo thresholds and tutorial success conditions are unchanged.

The new regression exercises the actual shared tutorial track with 50–500 ms feedback intervals. Every v2 case crosses all three ribs with surviving secured cargo and charge. Deliberate 50–400 ms cases preserve more integrity than the reference fast attempt. A 500 ms controller can overshoot its requested speed and damage more cargo; crossing is required, but that outcome is not relabelled a successful integrity comparison. The ordinary lesson's explicit retry remains applicable.

## Versioned continuation

New matches and local lanes use `test-bench-rapier@2`. Existing matches pinned to `test-bench-rapier@1` keep the projected-force behavior for every remaining stage, startup recovery and quarantine recovery. Each newly written physical checkpoint carries its actual physics version. Untagged old lane checkpoints are read as v1; conflicting or unknown pins are rejected. The SQLite schema, rules/content versions, wire contract and unrelated games are unchanged.

Fixtures confirm that an old SQLite cup restores its pose/charge/cargo, resumes after the five-second recovery, and continues identically under real input to an uninterrupted legacy lane. New cups created alongside it use v2. A separate legacy-rib fixture keeps the original failure and proves that restoring an untagged checkpoint does not silently change its physics.

## Checks executed before the first functional checkpoint

- Original source: 81 regular game tests and `build:foundation` passed.
- Versioned tire correction: 90 regular game tests passed; platform typecheck and lint of changed source/tests passed.
- Canonical `load.profile.ts`: 720 fixed steps, three six-seat rooms, fifteen bots, on-disk SQLite; p95 4.290219 ms against the unchanged 12.525 ms limit. Shift's two-browser matrix was active on the shared five-vCPU host; other coordinator/art work was paused for this measurement. This fixture uses deterministic `advanceSimulation`, so its `ownerMetrics.pump.samples` is zero. It does **not** close the separate automatic whole-worker-pump gate.
- Full production-browser validation of the corrected source, two-worker profiling, the remaining room/rematch/3D matrices and coordinator visual/gameplay acceptance are pending at this checkpoint.

Detailed logs, original observations, screenshots and diagnostic reports remain ignored under `.qa/bench-function/` and `.qa/test-bench-browser/`. They are not uploaded as repository or CI artifacts.

## Tutorial calibration and synchronized settings

The first corrected 3D/120 ms relay tutorial attempt still failed honestly: its fast run retained 91 HP and both slow attempts retained no more than that. The stalled wheel was fixed, but tightly clustered bumps could let the fast car skip a contact while the slow car received each one. Renderer contention also produced coarse 439–695 ms decision intervals in that run. Its failed comparison is retained, not replaced by a repeat of the same command.

The local teaching course now spaces three 0.08 m ribs at 8, 10 and 12 m, and explicitly asks for short throttle presses and about 1 m/s. These are ordinary data-driven physical surfaces, not generated damage or a speed limit. The normal cup tracks and all success assertions are unchanged. A calibration matrix used eight ordinary loading positions and several feedback intervals; both permitted front axles were then checked separately. Regular regression coverage now requires all twelve terrain/high-axle cases at 50–500 ms feedback to cross the ribs with secured cargo and **more** integrity than their real fast reference. All 96 regular game tests pass. The frozen old-course/v1 fixture remains separate.

Another real UI defect was reproduced while testing the actual portal: rapid native Sound slider Home → ArrowRight could revert to 0 or 0.6 instead of 0.05 despite document focus. The portal landing and game home both mount `useBenchPreferences`; both were publishing synchronized state from effects, so a queued old subscriber effect could overwrite a newer user edit. Only explicit user edits now write storage. Subscribers read updates without republishing stale state, and unavailable-storage edits remain usable in memory. On the actual built portal, the first pre-fix native-key probe failed; after the change all thirty rapid repetitions across other setting changes retained 0.05. The existing browser assertions are preserved and now also check volume/music after reopening settings.

One ongoing full RTT run had already recorded a settings failure when the agent rebuilt the portal for that isolated settings diagnosis. It was stopped, with its logs and an explicit abort note retained. Its later observations are **not** a final immutable-build acceptance result; a fresh whole run is required after all served outputs are stable.

## Actual whole-worker gate

After coordinator/artist/Shift browsers and builds were paused, the unchanged built-worker fixture passed with two owners, six six-seat rooms, thirty bots and real on-disk SQLite/IPC. During 10,172.7 ms it recorded 631/632 actual pump samples and p95 2.380507/3.180254 ms against the unchanged 12.525 ms gate. Parent-loop p95 was 5.578751 ms; overload pause was zero. All six rooms advanced 610–611 ticks against 610.36 expected. Crash recovery, receipt replay, a new epoch and resumed racing passed. Worker SHA-256 was `a3488a91a4403c7bc28d1066d5a4759172c769c8f0d0657741cc753c6f46d8a5`. This is fresh cloud-host software evidence, not a measurement of VPS or consumer-device capacity. The historical failed profile remains historical evidence.

The 54-combination real-physics matrix (three builds × three tracks × three difficulties × both mirrors) also passed on v2. No performance threshold or scoring/cargo assertion was changed.

## Expanded browser coverage commands

The original runner still defaults to a four-seat 2D diagnostic. Its optional settings now permit the actual missing matrices without changing app state or suppressing assertions:

```sh
IVA_BROWSER_SEATS=2 npm run test-bench:browser
IVA_BROWSER_SEATS=6 npm run test-bench:browser
IVA_BROWSER_ONLINE_RENDERER=3d npm run test-bench:browser
IVA_BROWSER_FULL_REMATCH=1 npm run test-bench:browser
```

The renderer assertion checks the actual race canvas, so a fallback cannot count as 3D. A full-rematch run plays all three additional stages through the existing new-room UI, rather than treating a start as a completed replay. Room size, labelled bot counts and completed-cup counts are recorded explicitly. These newly selectable scopes are authored here; their actual execution and final coordinator acceptance must be recorded on the stable integrated candidate.

If extended pickup/tie targets are combined with selected 3D online mode, the runner restores 3D through the ordinary settings UI before returning to the original cup. Those targets intentionally use 2D, and must not leak that setting into the subsequent explicitly 3D rematch. This optional combination is authored coverage; it has not yet completed a browser run here.

## Immutable `e1f3db6` RTT/rematch run

The fresh stable-output run at `e1f3db6` (clean working tree at startup, Chromium 156) used two account profiles, two labelled bots, four seats, the nominal 120 ms loopback relay and `IVA_BROWSER_FULL_REMATCH=1`. No served output was rebuilt during it.

- **Two complete ordinary 2D cups passed**, including all three stages of the actual UI-created rematch. Every one of the 24 participant-stage results finished with three delivered cargo items. The original cup and rematch retained independent room/match identities, invited the friend, preserved explicit bots, and exercised the existing reset/reconnect/process-restart checks.
- Native high-3D home/settings navigation hit the existing eight-second locator deadlines before configuration, so preferences, practice and tutorial scopes failed in this run. Later failure observations still showed the expected home DOM; this is not evidence of missing application markup. The final GLB-coverage scope also failed because the preceding 3D cases had not completed. No timeouts/assertions were relaxed and the aggregate result remains **FAIL**.
- Uncaught application errors, failed assets and unexpected action errors were zero. Eight console entries were retained around the intentional restart. The browser-measured network/server/body interval proxy was p50 122.8 ms and p95 124.7 ms; this remains a loopback relay measurement, not public-network RTT.
- Built main: `e4c0800f2e0c5e0e4a8c7c2379abe5e1b0b862584505598c55c2e72166161611`; worker: `a3488a91a4403c7bc28d1066d5a4759172c769c8f0d0657741cc753c6f46d8a5`; frontend index: `8f227a86349c4baa41e4112ca3aa964b698ce07fe0213f8799bc40f40b210fab`.

The failed high-3D entry scopes require a new run after a real resource/renderer correction. The art owner is separately removing continuous idle redraws from static workshops while preserving race animation and explicit quality settings. Sparse idle render statistics must not appear as a zero-millisecond measured p95: the browser reports now preserve absent frame timing as `null` and include actual frame/sample counters when the renderer provides them.

## Integrated `1c9445b`: genuine 3D two-seat/RTT attempt

The coordinator froze the combined game/art build at `1c9445be73466314d7abf03dd0be609608db5300`, and paused the other agents' browsers/builds. The runner used two isolated account profiles, zero bots, actual 3D online, the nominal 120 ms owned loopback relay and the full-rematch option. Quality remained the runner's explicit **low** setting after checking both fresh default-high home scenes; this is not a high-quality online claim. Served files stayed unchanged throughout.

- Both default-high cold homes, native RU/EN settings and persistence, catalog selections, real practice driving/pause/restart, loaded assembly comparisons, WebGL loss/fallback and short touch emulation passed. The full six-step 3D tutorial passed: the real fast attempt retained 46 HP and the slow attempt 93 HP. The previous high-home navigation failure did not recur after the genuine demand-render correction and resource change.
- The first ordinary race passed for both keyboard clients with three delivered cargo items, including the existing reset penalty and reconnect assertions. **The aggregate run failed** on Precision at its real 3900-tick deadline; the rematch was blocked by that prerequisite failure.
- Both cars really loaded all three capsules, then stalled before the first mirrored gate at `(1.45, 10)`, with zero gates passed. Alice ended near `(1.414, 9.762)`, yaw 1.044 rad, three secured capsules at 47 HP and zero charge. Bob ended near `(2.455, 8.898)`, yaw 0.124 rad, three secured capsules at 79 HP and 4.575 charge. No upright-stall recovery was requested, so the required stage-two process restart was never reached. This does not establish a new tire-force defect or accept 3D online.
- Real low-quality race frame p95 values were about 86–113 ms with two concurrent SwiftShader clients. These are software-renderer/cloud-host observations, not consumer-device or VPS measurements. Uncaught application errors, failed assets and unexpected rejected game actions were zero.
- Built main SHA-256: `de06a3094b31d72fa1709cfa7dbe1df02cce053f452ba206f398da0652fc8191`; worker: `a3488a91a4403c7bc28d1066d5a4759172c769c8f0d0657741cc753c6f46d8a5`; frontend index: `c3b956952a7051054977bb57a5a8a31b2880eb27fe178a7fa726adb45e8c3889`. Full local evidence: `.qa/test-bench-browser/integrated-1c9445b-2seat-3d-rtt120-rematch/` in the coordinator checkout.

An independent **external QA policy** defect was then isolated. The upright-stall observer required a strictly increasing input ACK for every advancing neighboring snapshot. Browser input timers and snapshot delivery have independent cadences; the retained actual Alice observations include ticks 90, 94 and 99 with ACK 332 while frames were being sent. The existing unit fixture always increased ACK on every observation, so it missed that ordinary repetition. The helper now allows repeated ACKs while requiring genuine ACK progress within the unchanged 18-tick continuity bound. It still requires a snapshot no older than 300 ms, valid scope/sequence, actual and planned throttle, insufficient physical progress for 90 ticks, and one held-R request per latch. It neither changes the game nor explains the initial steering failure.

A new fresh-cadence regression failed against the old helper and passed after this correction. All 32 QA-policy tests pass, including no ACK progress beyond 18 ticks, stale snapshots, duplicate ticks, braking, scope changes and latch safety. A fresh real-browser run must still show whether that legitimate escape works; no earlier failed run is relabelled.

## Native feedback obstruction

The artist's actual high-quality keyboard replay loaded all three capsules, crossed both Fragile gates and performed the held-R reset. Independent inspection of its moving/reset frames confirmed that the centered transient impact/reset button covered the car's cargo, and that the Roman pause numeral and northeast arrow appeared as missing-glyph squares. The UI now anchors transient feedback beside the left instruments with a bounded responsive width, keeping the central vehicle visible. Pause/resume and the event-details arrow use inline SVG shapes; their localized labels and normal button actions are preserved. Changed-source lint and platform typecheck pass. The new arrangement still requires inspection on the next integrated built candidate; the artist's pre-fix native replay is not its acceptance.

## CI worker failure and observable diagnostics

The coordinator observed a real `test-bench:workers` failure on CI revision `256b90a` (run `46249493363`, job `141304225595`). The build step passed, but the available public annotation exposed only exit 1; authenticated full logs were unavailable. The cause is **unknown**, and local success does not relabel that CI failure.

The coordinator then executed a new quiet whole-worker run on `3632ce3`. Its retained data reports 10,161.36 ms, 629/631 real pump samples, p95 2.838868/2.942145 ms, parent p95 5.537791 ms, zero overload pause, 609–610 ticks for all six rooms and passed crash/receipt/epoch/resume checks. This confirms that the CI failure was not reproduced there; it does not establish the CI machine's failure cause.

The smoke runner now emits a GitHub error annotation containing the exact phase/assertion and available compact pump/input metrics, then rethrows the original exception. Its full reachable diagnostic state is printed to the ordinary job log; there is no retry and no relaxed gate. An intentional invocation from a directory without a built worker produced the expected nonzero startup error and the new annotation.

A separate final-ACK observation race was corrected: the old final snapshots could be captured before later timer-produced input sequences, then be compared with that later sequence number. The runner now stops input production, awaits its pending input task and reads current ACK snapshots for the **unchanged** packet-count/queue assertion. The original timed snapshots and interval remain the source of tick-pacing metrics. Both observations and the final read duration are reported. An explicitly synthetic two-Worker IPC fixture demonstrated old snapshots at ACK -1, final submitted sequence 22 and both already-drained ACKs at 22: the old comparison failed while the contemporaneous comparison passed with no pending backlog. This fixture proves the ordering bug, not the unknown CI cause. Node syntax and changed-file lint pass; the updated full runner still requires the coordinator's final quiet execution.

## Reproduced real concurrent-store startup failure

The new diagnostic then exposed a real production-worker failure on the coordinator's `bf85383` run: `worker-startup`, `SQLITE_BUSY: database is locked`, at `Database.pragma` in `BenchStore`, before any inputs. A targeted test opens two actual `BenchStore` instances in synchronized Node Workers on each of sixteen fresh files. Old source failed on round 13 with the same SQLite error; it was not a missing bundle or a pump-budget assertion.

The actual store constructor now retries **only** `SQLITE_BUSY` during its idempotent WAL/schema initialization. SQLite can reject a competing journal lock upgrade immediately instead of invoking the configured busy handler. Failed statements return before the retry; short worker-local waits share one five-second deadline. Runtime `busy_timeout=5000`, WAL, foreign keys, receipt transactions, schema version and the saved data format are preserved. Exhausted or unrelated initialization errors close the failed handle and propagate the original error. The smoke fixture still starts both production workers concurrently.

The synchronized sixteen-file startup regression now passes, with actual WAL mode and all three tables checked. A persistent real SQLite writer lock still produces `SQLITE_BUSY` after the bounded wait, an unsupported schema remains unchanged and rejected, and receipt foreign keys still reject a missing match in an in-memory store. These four store tests plus the existing durable-runtime and legacy/v2-continuation tests pass (11 tests across three files); platform typecheck and changed-file lint pass. Full rebuilt-worker/CI acceptance must be repeated on the integrated fix. The earlier CI failure remains a failure; a matching local startup defect is now established, rather than assumed to be CPU contention.

## Frozen `01a1f3f`: dock overshoot, separate from Precision

The next quiet immutable two-seat 3D/120 ms/full-rematch attempt passed entry, preferences, practice and the six-step tutorial (real fast 90 HP, slow 92 HP), but **failed its first normal Fragile stage**. Bob delivered all three capsules at 291 total integrity. Alice's deliberate R was accepted once after a measured 739 ms hold; she then stopped at `(0.015, 4.496)` with all cargo still at the dock and 28.1875 charge. The retained tail shows actual Space/brake inputs and advancing accepted sequences 473–632 while position and charge remain unchanged. Alice sent no E/interact; the only loading interaction was Bob's. No uncaught application, asset, console or rejected-action errors were recorded. The bounded trace had evicted the precise overshoot transition, so its timing is not claimed.

This exposes a separate external-driver gap: its forward-only bot target is at dock z + 0.12; after passing it the policy requests a stop, but its missed-route reset threshold is two metres farther on. Alice stopped outside actual loading range in between. The QA helper now uses real S/Space for an aligned empty car in that gap, while the unchanged public interaction and speed/ACK checks still govern real E. It preserves the existing reset decision outside this gap and does not alter product bots, physics, docking radius, cargo, clocks or finish assertions. A fixture physically drives/stops the real legal car in that gap: all three 33/100/250 ms cases failed to load with the old policy; ordinary and overshot approaches now load three intact capsules without reset. The 32 existing ACK/recovery tests also pass. External drive traces now retain the first 96 unique dock-area observations per profile/stage, with dropped counts, so a future failed approach is not hidden by the final stationary tail.

The actual new practice frames were inspected: the event toast is clear of the vehicle beside the left instruments, and pause/details SVG icons render correctly. These frame observations do not relabel the failed online cup or supply physical-device/human evidence.

## Separate external Precision keyboard anticipation

A second QA-only change addresses the previously isolated coarse steering problem. The controller aims at half of the estimated next held-command period and chooses the legal -1/0/1 steering key whose actual 2.8 rad/s actuator will be closest to the requested wheel angle. Existing network-arrival prediction remains separate. The product bot, authoritative input limits, physics and every cup/deadline/cargo assertion remain unchanged.

The real-physics regression now covers **every integer period from 2 to 15 ticks (33–250 ms)**: the dock-only/old steering policy failed ten of fourteen cases; midpoint plus actuator anticipation passed all fourteen with four actual gates, three surviving deposited cargo items, no reset and the unchanged real 3900-tick deadline. There is no injected pose/cargo/damage. These are explicitly synthetic regular-observation physics fixtures, not a browser or network replay.

Browser wiring measures valid `keyboardDrive` decision timestamps independently from positive receipt-time gaps of real in-scope WebSocket input sends. It estimates the effective held-command period as the larger median of their last eight intervals: a new decision cannot affect server steering before input publication. Both observed distributions (median/p95) and the separately named **estimated** command-period distribution are reported; publication cadence is not labelled feedback or render cadence. The initial 30 Hz value is the client's configured fallback before observations. Connection/match/epoch/stage/phase changes clear both histories; inactive/stale lanes also clear the decision estimate. A unit fixture proves the distinction between 25 ms decisions and 100 ms sends and verifies scope/clock rollback resets. All fifty targeted cadence/dock/recovery tests, platform typecheck and changed-file lint pass. Actual browser completion remains pending on the next frozen integrated candidate.

## Frozen `8f124023`: two complete actual 3D cups pass

The next immutable, quiet coordinator build at `8f124023d5e9dc407a7cedfb2171e3ee012ad09f` passed **all eleven required browser scopes**, including two complete three-stage cups through the ordinary new-room rematch. Two isolated account profiles drove actual 3D at the explicitly selected **low** quality after both fresh default-high homes were checked. There were zero bots in this two-seat run. All twelve participant-stage results finished with three delivered cargo items. This is automated software evidence, not a human/physical-device or high-quality online-performance claim. The earlier failed runs remain failed.

The six-step actual 3D tutorial passed (fast 34 HP, slow 95 HP). Settings/persistence, legal builds, draft privacy, reset scoring, reconnect, both genuine process restarts/recovery, result agreement, invitation and rematch checks passed. Dense public observations show actual S/negative input for both clients during the first Uphill loading approach and for Alice during rematch Fragile, followed by successful loading and completion. Three actual Precision stall resets were observed; all subsequent course-completion assertions passed. The first Fragile variant was mirrored and its rematch standard; no track variant was replaced to obtain a pass.

Observed decision intervals had median 26 ms and p95 about 94–96 ms; positive input-send receipt gaps had median 125 ms and p95 215–220 ms. The separately labelled effective command estimate had median 130–133 ms and p95 161–179 ms. Actual low-quality software-rendered race frame p95 values were about 76–108 ms. The maximum measured low-quality draw calls were 51, and the maximum measured backing buffer 230,112 pixels, satisfying the unchanged 150-call/230,400-pixel limits. These are shared cloud/SwiftShader observations, not consumer-device measurements.

Uncaught application errors, failed assets, unexpected rejected actions and transport error frames were zero. Three retained console entries (five occurrences) were verified inside the two intentional server-restart intervals. Both cold-home browser transfer estimates were complete and about 4.827 MB against the unchanged 6 MB decimal budget; these estimates include the specified fixed header allowance and are not exact wire bytes. The clients loaded 39/35 final GLBs. The browser network/server/body interval proxy was p50 121.2 ms, p95 122.0 ms on the owned delay relay, not the public Internet.

Build identities: main `b3d0df17b4e668acb66264c765c1da127de353752853a850079040cf5b92f948`, worker `0cfd1c7a0378a26cdbe1f66185738343c087262987634c78ccbfeb212c777abf`, frontend index `ae92992edeb8d4f3e3394d0426fb56d1a98681a5233bd4e755c15eb36a0dd361`, external QA policy `e06aba511a2dc0f140d9dc2b8f3469e68334cb5f0ada9e9bb23332bbc50c264e`. Full ignored report: `.qa/test-bench-browser/integrated-8f12402-2seat-3d-rtt120-rematch/report.json` in the coordinator checkout.

The coordinator's separate rebuilt-worker run after the store fix also passed: worker `0cfd1c7a…`, 624/628 real pump samples, p95 5.587068/5.507595 ms, zero overload pause, at most 0.746 tick lag, all 298 final inputs acknowledged and successful crash/receipt/epoch/resume. This is distinct from the earlier startup failure. Six-seat 3D, current-candidate extended targets and coordinator final visual/gameplay acceptance remain in progress at this checkpoint.

## Separate frozen `8f124023`: six-seat 3D passes

A separate fresh run, `integrated-8f12402-6seat-3d-rtt120-rematch`, passed all eleven required scopes with **two isolated account profiles and four explicitly labelled server bots**. It completed both ordinary three-stage cups, including the entire UI-created rematch. All **36 participant-stage results** finished with three delivered cargo items, including all **24 bot-stage results**. This is not six human players. It uses actual 3D low quality online; both cold default-high homes and the separate six-step 3D lesson also passed.

The first cup used mirrored Fragile and Precision, then standard Uphill; the rematch used standard Fragile, mirrored Precision and standard Uphill. Five genuine Alice Precision resets were observed (two in the first cup, three in the second); each later finished with cargo. Both actual server restart/recovery sequences, race reconnect, private drafts, allowed refits, result agreement and rematch invitations/capacity/bots passed. The earlier two-seat results remain in their own report and are not combined into this run's counts.

Decision intervals had median 26 ms and p95 88/103 ms. Positive input-send receipt gaps had median 120/118 ms and p95 226/205 ms; estimated held-command periods had median 122/125 ms and p95 155/170 ms. Low-quality race frame p95 values were about 72–111 ms on SwiftShader. Browser network/server/body proxy p50 was 121.3 ms, p95 122.6 ms on the owned relay. Cold browser transfer estimates again passed at about 4.827 MB each. These retain the same measurement/hardware limits as the two-seat report.

Uncaught application errors, failed assets, unexpected action rejections and transport error frames were zero. Three console entries occurred around the second intentional process restart; the final callback was 27 ms after server-ready, consistent with receipt of the preceding failed handshake. They remain recorded rather than suppressed. Main, worker, frontend index and QA-policy hashes are exactly the frozen `8f124023` identities above. Full ignored report: `.qa/test-bench-browser/integrated-8f12402-6seat-3d-rtt120-rematch/report.json` in the coordinator checkout.

**A separate boot defect remains open at this checkpoint:** CI on `8f124023` reproduced extended `SQLITE_BUSY_RECOVERY` during the concurrent-startup unit test. The existing retry caught only exact `SQLITE_BUSY`. The coordinator assigned its bounded open/init and error-family correction to a separate isolated reviewer; no source/build was changed during this six-seat run. This passing steady-gameplay result does not accept the known startup failure. The new constructor still needs targeted startup, full built-worker/restart and CI confirmation.

Remaining feasible software scopes reported to the coordinator: the latest-candidate canonical four-seat direct-extended targets (surviving loose pickup, actual exact tie/shared win and return to saved finished results), browser reconnect while building, and targeted 130% race/toast frames. The historical combined six-room/36-seat load with multiple browsers has not been established by combining separate server-only and one-room browser results. Coordinator native acceptance and authorized publication are tracked separately.

## Final combined six-room browser/worker profile

The dedicated private profiler passed once on the clean frozen coordinator
revision `cde1fa7f066b52b55af78e4ab719e2b3b357ef35`, after integration of the
reviewer's extended SQLite busy-family/open correction and the coordinator's
responsive pause control fix. `node --check` passed; the private SSR entry
compiled successfully. The coordinator separately reported changed-script
ESLint and foundation-build success before granting a quiet measurement window.
No other acceptance browsers or heavy tasks ran during this profile.

The actual command was:

```sh
node games/test-bench/scripts/runtime-load-profile.mjs --run --source-ref cde1fa7 --label combined-6x6-cde1fa7 --port 4391 --browser /usr/bin/chromium
```

This was **six ordinary six-seat rooms**, six isolated verified account
controllers in six Chromium contexts/three browser processes, and thirty
explicit normal server bots. Real pages confirmed and locked builds through the normal
UI, waited for the unchanged countdown and sent native Space/brake input using
the application's own publisher. Both unmodified built production worker
owners ran their normal automatic clocks, with the actual PlatformService,
HTTP/WebSocket gateway, IPC, private on-disk SQLite WAL and file mailbox. Only
presentation preferences and read-only renderer/diagnostic observations were
instrumented; no gameplay state, input sends, physics or deadlines were replaced.

The full invocation lasted **27.602 seconds**, 11:38:43.310–11:39:10.912 UTC.
Its actual measured window was **15,005.563 ms**, not sixty seconds. Both owners
had three active matches and each recorded 2,700 simulation steps and 16,200
real physics steps. All 36 lanes remained active for the complete window;
zero bots had finished by its final observation. Six rooms remained in their
ordinary first Fragile race (three mirrored, three standard), with about
49.2–49.5 seconds remaining. Each room advanced exactly 900 ticks. The maximum
final canonical wall-clock debt was 0.334 tick; the additional seventeen-sample
series had maximum observed debt 1.04 ticks, within the unchanged six-tick gate.

| Actual metric | Owner 0 | Owner 1 |
| --- | ---: | ---: |
| Whole-pump samples | 903 | 901 |
| Whole-pump p95, gate <12.525 ms | 6.528486 ms | 6.779692 ms |
| Whole-pump p99 | 14.848940 ms | 18.176507 ms |
| Whole-pump maximum | 31.902219 ms | 34.105042 ms |
| Actual checkpoint samples | 24 | 24 |
| SQLite p95 | 18.781029 ms | 18.255066 ms |
| Overload pause | 0 ms | 0 ms |

Parent event-loop p95 was **9.912319 ms**, below its unchanged 20 ms gate;
p99 was 18.776063 ms and maximum 52.035583 ms. These occasional pump/write/loop
peaks remain in the report rather than being hidden by its passing p95.

Each real browser sent 455–456 input frames, 30.262–30.328 frames/s; median
observed publication gaps were about 33 ms, p95 37.2–38.9 ms. Each received
221–222 actual snapshots; final input ACK gaps were `[0,1,3,1,1,1]`, within the
unchanged three-sequence bound, and accepted sequences advanced throughout the
observed window. Input-to-acknowledged-snapshot p95 was about 60.4–67.7 ms on
direct isolated loopback, without the separate gameplay suite's delay relay.
Each page opened exactly one socket with zero closes/reconnects, and page,
request, console, protocol and worker errors were zero.

All six visible canvases were actual **2D**, 1024×686 backing buffers. They
recorded 902–904 native full-background draw invocations; this is not completed
GPU paint timing or 3D FPS. The selected low preference is recorded alongside
Canvas2D's actual `not-applicable` quality dataset. Chromium was
`156.0.8078.79`, Node `v24.22.3`; the host exposed five logical CPUs but its
actual cgroup quota was four CPUs (`400000/100000`), with
`availableParallelism=4`. This passes the bounded combined cloud-host software
load case, not production VPS capacity, human driving, consumer-device FPS,
audible mix, full cups or sixty-second endurance.

Frozen build SHA-256: main
`92ca3f8f95970394950faebefed7be0730b20c94fd4f758ff713f6b4622c98ac`,
worker `cf7e4ca7999452bcf2adfe3a8a21dbc725fd4d92e8e5695e277476e4ec0680d9`,
portal index `43d37454543c6ebfce7d1193ee04061acdfe0cf14bb9138d30f11f764fda524a`.
Copied source-tree fingerprint was
`402e57405d74bc9c73f360a15b41ad3c81b1d58344446132442a39ad581d2b8e`;
copied build-tree fingerprint
`b12d0bd137850d6cf959dad773c94bdd96020d693a23087225223de2197d04b6`.
The private copy explicitly used nested Rapier **0.19.3**, verified by package
version and module hash, rather than the root package's older Rapier. Runner
hash: `61c170601fd0adaa9284fdee657742591c45d3c328319131df8a54c19c9cbb70`;
entry-template hash:
`9236be32cfdf07e47256e64b4be3663ade9fa971087a218e5fad713e9ddd97c8`.

Exit status was zero. All three BrowserServers were killed by their official
Playwright API, the platform/workers shut down normally, and the private server
process exited zero. Full sensitive/local data stays ignored at
`.qa/test-bench-load/combined-6x6-cde1fa7-GfzEaE/report.json` in the coordinator
checkout. It remains distinct from the previous complete two-/six-seat 3D cups
and all retained failed attempts. The coordinator separately owns the accepted
four-seat direct-extended CI evidence, building reload and responsive 130%
inspection, final native gameplay and publication; those are not inferred from
this load result.

## Startup recovery family: actual CI failure and bounded correction

The first exact-`SQLITE_BUSY` startup retry was insufficient: CI `8f12402`
failed the actual concurrent-store test with `SQLITE_BUSY_RECOVERY`. The failure
annotation, round 14 and native stack are preserved in the coordinator's
ignored `.qa/portfolio/pr46-check-job-8f12402.html`. Later browser/performance
steps were skipped, not failed performance observations.

Integrated `3fbaad9` gives opening, WAL, idempotent initialization and schema
validation a single monotonic five-second budget. Each failed native handle is
closed before reopening; only `SQLITE_BUSY`/`SQLITE_BUSY_*` retries. Normal
runtime busy timeout returns to 5000 ms; runtime commands, permission, foreign
key and incompatible-schema errors keep their existing behavior. Twenty-two
explicitly injected family/stage regressions and four native cases passed
(26 total), including 32 concurrent real stores and the persistent writer lock.
The injected recovery code is not called a local native reproduction of CI.

The coordinator rebuilt `9174f52`: full production worker pacing/crash/replay/
epoch recovery and platform HTTP smoke passed. Its ordinary full CI check,
workers, both Bench browser jobs and both image jobs then passed. The newer
UI/profile candidate and main delivery remain separately tracked in the
central release journal.

## Coordinator native input, result loop and enlarged responsive controls

The coordinator used Chromium 156 with genuine SwiftShader 3D, ordinary UI and
manually selected keyboard input. The isolated account was registered and
verified through the normal form/file mailbox. A normal two-seat online cup
with one labelled normal bot reached all three stages and the final result.
The bot won 6:0 with nine delivered cargo; the coordinator's stages timed out.
Own Precision cargo loading, collisions/health feedback and both Uphill gates
were actually exercised, but no own online finish is claimed. The completed
result's event details opened normally. Rematch created a different lobby;
closing that fresh lobby preserved access to the completed original cup.
Reload during the first workshop retained every selected Berezhnaya part.

Separately, the coordinator drove a whole ordinary Fragile practice manually:
actual loading, both gates, ribs, bridge, braking and automatic unloading.
All three capsules were delivered, total integrity **156**, time **40.87 s**.
The real UI pause held the lane between decisions; no game state/clock writes,
hidden lane feedback, automatic driving policy or result injection were used.
The workshop was inspected HIGH; driving used explicit LOW and 130% text.

Native 130% reset feedback was viewed at 1366×900, 844×390 and 390×844. The
portrait check found the Pause button cut off by the previous single flex row.
`9d8a878` uses two bounded columns on widths ≤599 px, puts Pause below the timer
and moves the minimap clear of it. On the rebuilt candidate the entire Pause/
Resume button was visible and clicked, the real reset showed +5 seconds and
the toast stayed left of the car/instruments. SVG pause and detail arrows
rendered without missing-font boxes. Foundation build, scoped lint and native
repeat passed; no mirrored CSS test was added. These are emulated viewports,
not physical phones or Safari.

Manual requests/results remain ignored in
`.qa/portfolio/root-bench-9174f52.ndjson`; captures are under
`.qa/portfolio/manual-frames-1795950962116/`: workshop reload `0022`, online
result/rematch `0060`–`0062`, manual delivery `0086`–`0087`, landscape toast
`0090`, rejected portrait `0092`, corrected portrait/resume `0097`. The browser
was then navigated to `about:blank` before the combined load window above.
No actual listening, hardware-GPU FPS, human playtest or public-site gameplay
is inferred from these observations.
