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
