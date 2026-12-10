# Private combined runtime profile

This optional local profiler fills the combined browser/server load gap. It is
not a production entry point or a workflow change. Commit the candidate, build
its normal portal and platform artifacts, freeze those files, and coordinate a
quiet window with other acceptance agents before running:

```sh
node games/test-bench/scripts/runtime-load-profile.mjs --run --source-ref HEAD --label combined-6x6-final --port 4391 --browser /usr/bin/chromium
```

The runner checks the clean source against the supplied revision and copies the
source, portal and entire platform build under ignored `.qa/test-bench-load/`.
It records source/build/harness hashes, the actual Chromium version and host
limits. Its private source copy explicitly resolves the game's nested
`@dimforge/rapier3d-compat@0.19.3`; it never substitutes the root package's older
Rapier. The production worker file and its chunks are copied without changes.

The private entry creates the normal two-owner worker pool, PlatformService,
HTTP/WebSocket gateway and on-disk SQLite WAL databases. Six isolated verified
accounts each create a six-seat room with five explicitly labelled normal bots.
Six real Chromium contexts in three browser processes confirm the briefing,
ready the default legal build and wait for the normal countdown. Native Space
holds each host at the starting pad while the application publishes its own
normal live input stream. API setup and file-mail verification stay in the
isolated loopback fixture. There are no manual ticks, injected match state,
replaced socket sends or public diagnostic routes.

The sample lasts **15 actual seconds** in the ordinary first race. The human
controller lanes deliberately remain unfinished, so the six rooms continue
racing before their unchanged deadlines. Bots drive under the normal policy;
the report records any bots that finish during the window and the actual
physics-step count. This does not establish a full cup, 60-second endurance,
human play, 3D FPS, physical-device performance or production VPS capacity.

Existing private worker RPC reads the actual `ownerMetrics`, resetting only
diagnostic counters before the window. Read-only snapshots once per second
record the cohort, ticks, remaining race time and bot completion. The runner
requires both owners to have three live rooms, more than 300 actual pump
samples, whole-pump p95 below 12.525ms, zero overload pause, real checkpoint and
SQLite samples, parent event-loop p95 below 20ms and at most six ticks of debt.
Final wall-clock debt uses the canonical worker-smoke formula; the additional
one-second series uses each worker's own actual snapshot time to avoid treating
IPC ordering as debt.

Every page is checked for a stable real socket, advancing input ACKs, native
input publication above 25 packets/s, received snapshots and Canvas2D drawing.
The sole renderer instrumentation counts normal full-background `fillRect`
invocations while forwarding identical native parameters; it does not measure
completed GPU paints or device FPS. The selected low quality preference is
recorded, alongside Canvas2D's actual `not-applicable` quality dataset and
buffer dimensions. Muted automation does not accept the audible mix.

Private accounts, cookies, file mail, databases and detailed JSON/log output
remain ignored under `.qa`; do not upload them as CI artifacts. Cleanup uses
Playwright's BrowserServer API and the ordinary platform/worker shutdown path,
then waits for the private server process to exit. Report incomplete samples,
errors and cleanup failures as failures. Source preparation alone is unrun.
