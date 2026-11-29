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
