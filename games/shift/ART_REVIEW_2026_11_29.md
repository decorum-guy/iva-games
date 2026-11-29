# SHIFT — scene readability review, 29 November 2026

Initial art checkout: `756c2b8`; baseline browser candidate: `6b635e9`.
This records an integration milestone. The coordinator still owns final combined
build and gameplay acceptance.

The modular cutaway floor, two drone silhouettes, teal/amber team identity and
architectural overlay are worth retaining. Actual pilot practice frames exposed
two composition defects: following the western gate literally left roughly 40%
of the scene outside the arena, while the small tactical inset printed full
room serials and gate captions over one another.

The pilot camera now clamps its ground footprint to the public arena bounds.
Its north direction, 62-degree angle, zoom, ray projection and authoritative
geometry are unchanged. The gate, adjacent rooms and battery route now use the
frame. No hidden actors or undisclosed state enter this calculation.

Inset-scale drawings use short room IDs, smaller actor/object markers and no
full gate captions, ally names or health-bar rows. Expanded tactical views retain
those details. The same permitted personal view still supplies every marker.

For a named tactical reference, the complete annotated
[Warzone 2100 interface image](https://github.com/Warzone2100/warzone2100/blob/eb99ed08d555e2731acc81773d06317c29db3ea6/doc/images/interface.jpg)
was viewed from its official source repository. Its small map communicates
positions and territory without duplicating the full scene's labels; its
selection markers separate units from the terrain. This is an archived static
reference, not a claim of playing Warzone or reviewing its animation. Steam
reference access was denied by the environment's network policy, and no bypass
was used. No reference artwork enters the product.

Actual full Chromium/Three.js pilot frames before and after were inspected using
`view_image`, including the current inset and battery room. Evidence is ignored
under `.qa/astra-art/baseline/` and `.qa/astra-art/review1/shift-pilot.png` in the
art checkout. TypeScript and focused renderer ESLint passed. Final integrated
movement/room-shift, expanded map and viewport regression remain separate from
this first milestone. This work changes no rules, collisions, visibility,
saves, controls, models or audio.

## Static instance upload cache

Predicted pilot movement/aim previously rebuilt and uploaded every static room,
wall, cover, gate and airlock instance buffer. Those buffers now update only when
the public arena, board, pilot/navigator wall treatment or room-motion tick
changes. Actors and battery remain dynamic; moving rooms still update on every
presentation tick. No visibility source, clock, collision or input changes.

A diagnostic replay sent identical genuine core/public-view snapshots through
the previous and revised production renderer at 1366×900/high. All fourteen
paired full frames (pilot and navigator at ticks 0/2/6/12/24/36/60) were pixel
identical, measured with image differences. The pilot's wall-buffer version stayed
1 rather than rising from 1 to 7; its drone-buffer version still rose 1 to 7. The
navigator's moving-room wall-buffer versions matched the previous renderer at
every sampled tick. Pilot movement/aim and the room-slide sequence were opened
with `view_image`, including the settled destination. Evidence is ignored under
`.qa/astra-art/shift-cache/`, with the precise buffer versions in `report.json`.
This is an upload reduction, not a claimed software-GL FPS improvement: active
pilot frames still have 75 high-quality draw calls. Shadows and every mesh remain.

Separately viewed the functional owner's native high-quality lesson frames after
crossing A→O and after pointer-aimed fire advanced the lesson. These corroborate
the actual doorway/input flow, while the functional owner's measured software-GL
slowdown remains a real performance limitation. No hardware/device acceptance
is inferred from the diagnostic replay.

The cache dependency audit includes every public geometry input: arena cover
layout/material treatment, board cells, pilot/navigator wall height and all
motion fields (room, from/to cells, start/end ticks and presentation tick).
Quality/shadow changes and camera orientation/size already invalidate the outer
render key. Team, goal side, round and phase do not alter these static meshes:
gate positions always include both airlocks, while team colours and own-goal
labels are drawn by the uncached overlay. Actor/battery privacy remains governed
by the supplied personal view.

Twenty-three additional previous/current full-frame pairs were pixel identical:
core-driven round 1 active/intermission to round 2 preparation/active, both teams'
permitted views with swapped goals, calibration/depot, reduced motion with low
quality, and an 844×390 navigator room slide. Swapped-goal, alternate-arena,
reduced-motion and compact-motion frames were personally opened. Evidence:
ignored `.qa/astra-art/shift-public-inputs/`. The round-transition fixture shortens
its initial lesson deadline to exercise the unchanged core; it is not a native
completed match or a product clock change.

A separate ignored prototype merged stationary board geometry by identical
material/shadow properties. It reduced high draw calls by 33 with unchanged
triangle counts and essentially identical pixels, but four sequential software
renderer timing trials showed no improvement. It was rejected; the production
change keeps the simple upload cache and the existing meshes and shadow passes.
