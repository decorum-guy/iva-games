# Chess target visibility — 29 November 2026

The owner reported that Wildcard lesson 3/7 asks for a highlighted Cryostasis target while the rook on a6 has no visible marker. Ordinary move dots were also too faint. The defect was reproduced on the released `2789d123` UI: the occupied-target ring was smaller than the model base. Previous acceptance clicked known coordinates in 2D and only checked 3D mounting/context recovery; it did not establish visible guidance.

Scope: all seven chess games, preserving their rules, models, palettes, audio, save formats and network contracts. Empty destinations need a solid contrasting marker; occupied destinations need an outline that remains outside the model base. Selection, capture/card targeting and tutorial guidance must stay distinguishable.

| Game | Findings and repair | Durable browser regression |
| --- | --- | --- |
| Wildcard | Opaque bordered dots and cyan card diamonds; occupied-target perimeter frames. Filter lesson choices by the same contract used to accept them, prevent ordinary moves from stranding the lesson, keep confirmation previews stable and reset targeting axes. | `target-visibility.spec.ts`: actual PNG contrast on light/dark empty and occupied cells; Cryostasis cancellation and real 3D target click. |
| Chorus | Low-contrast and occluded rings replaced with opaque two-tone markers and persistent tutorial frames; include en-passant capture destinations. | `markers.spec.ts`: every tutorial action and ordinary quiet/capture targets in both views. |
| Chimera | Rings hid inside the piece base; light-tile contrast was too low. Added two-tone dots and occupied capture/fusion frames. | `targets.spec.ts`: all lessons plus quiet moves, captures, fusion and split targets on both tile colors. |
| Signal | Occupied targets hid under pieces, tutorial guidance disappeared on deselection, and rejected moves looked available. Added persistent numbered source/destination marks and only the prescribed tutorial destination. | `visibility.spec.ts`: all four lessons before/after selection plus ordinary quiet/capture pixels. |
| Remorse | Audit and final validation in progress. | Legacy visibility suite. |
| Overdrive | Audit and final validation in progress. | Legacy visibility suite. |
| Colossus | Audit and final validation in progress. | Colossus visibility suite. |

Actual Chromium/WebGL screenshots, not DOM classes or canvas existence, establish the rendered marker checks. Desktop and emulated mobile layouts are separate cases; these runs are not physical-phone or Safari acceptance. Unit checks cover unchanged game contracts but cannot establish visual quality. No audio change or new listening claim is made.

The coordinator reviews actual full frames and the diffs, repeats the reported Wildcard scenario, and checks the integrated build. Rejected intermediate results included thin mobile marker strokes and an HP label covering a legal destination. QA screenshots and traces stay ignored/local. Source-level descriptions and test totals do not replace this review.

The release remains pending until exact-head CI, the existing main/image/deploy pipeline and public target-visibility checks pass. Record the deployed SHA and public evidence in the PR/release receipt; do not infer delivery from a successful local test.
