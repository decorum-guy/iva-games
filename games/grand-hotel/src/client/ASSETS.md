# Grand Hotel original art inventory

`models.ts` contains original geometry authored for this game during its implementation. No downloaded mesh, stock character, branded game asset, external texture or font is embedded here. Source meshes are formed from custom assemblies, lathe profiles, curves, instanced architectural tiles and generated label canvases. This is runtime 3D geometry, not an image pretending to be a game scene.

The collection has its own art direction: dark cutaway art-deco hotel, burgundy velvet, brass fittings, cool green marble, warm practical lamps, adult stylised guests in tailored evening wear. Twelve rooms share materials and ornamental vocabulary while their stages, props, hazards and spatial structure differ.

## Authored model families

- Six guest appearances with layered jackets, waistcoats, collars, bow ties, buttons, shoes, hands, shaped faces, eyes, brows, hair, hats and monocles. Independent limbs/head/body animate movement, swing, fall, pointing, bowing, dancing and celebrations.
- Architectural cutaways: fluted columns, cornices, fan ornaments, wall sconces, instanced marble/wood floors, stage curtains, footlights, balconies, lift rails and floors, bar shelving, billiard borders and projector housing.
- Eight-arm chandeliers with curved brass arms, candlesticks, crystals and simulated rope/chain attachments.
- China made from explicit lathe profiles: cups, dishes, teapot with a curved spout and handle. Table tilt and dish placement use the simulation's geometry coordinates.
- Mirrors, ammo pedestals, tactical flags, scenery blocks, elevator cabins, paddles and balls, trapdoors, gates, levers, shadow screens, spotlights and saws.
- Silent-film and memory props: gramophone, suitcase, theatrical mask, candlestick, portrait, clock, chair, umbrella, cake, fish, top hat, flower and vase.

## Rights and build

New art source is part of the Iva Games project under the repository's applicable source terms. There are no third-party model attribution requirements for this inventory. Three.js is a separately declared software dependency under its own licence. Rebuild by compiling the TypeScript; no asset extraction or external model-generation service is required.

## Verification boundary

This inventory records what the renderer constructs, not a claim of completed visual acceptance. The responsible executor must inspect the actual running scene, motion, visibility, input targets, low-quality setting, resize and cleanup. Algorithmic scene construction alone does not establish readability, good frame rate or finished game acceptance.

### Offline geometry review

All twelve rooms received an offline inspection of actual source meshes in Blender 4.3.2: Second Take, Ricochet, Full House, Chandelier Run, Uninsured Lift, Prompter, Last Waltz, Shadow Theatre, Last Pocket, Clockwork Ballet, Last Banquet and Silent Cinema. Prompter and Ricochet use module-created initial states; Banquet uses nine simulated seconds of bot actions. The remaining nine use public views from the real engine with seed 7029 and four normal bots, sampled during play. Their saved states record the selected phase and elapsed simulation time. Individual renders and a labelled contact sheet were inspected, with targeted repeat renders after concrete corrections. These are executable simulation snapshots, not claimed human playthroughs.

Export preserved mesh geometry, world transforms and source material properties. The final export workflow calls the production normalization and pose-transform functions without constructing a WebGL renderer. Blender lighting, shading and color management are approximations of the intended scene, not a reproduction of the browser pipeline.

The inspection led to these corrections:

- **Foreground and stage visibility:** the near/right perimeter wall becomes opaque brass-capped skirting. Ricochet's near mirror retains a polished lower band and slim full-height frame, with its centre omitted; far and back mirrors stay complete. The theatrical floor is at y=0, exposing actor feet and the trapdoor. Repeated Prompter, Ricochet and Banquet views show the previously obscured guests and hatch. A separate simulation correction also moves Ricochet spawns clear of ammunition stands.
- **Second Take:** the clock dial, bezel and hands sit in front of the case instead of inside it; chairs face the stage with their seated guests.
- **Uninsured Lift:** narrow rear landings replace slabs crossing the open shafts. Guest models fit the cabin interiors, with label size and height compensated for their scale.
- **Silent Cinema:** the presentation actor faces the audience; chair and clock props rest on the floor. Previously missing `give` and `fish` pose branches were added, but those two clips were not separately visually accepted by the sampled dancing frame.
- **Chandelier Run:** platform tops match the physical landing level at y=-0.1, duplicate decorative slabs are removed, and the near/right colonnade and cornice are cut away. The final active three-second view uses the updated rope physics and shows the route, ropes and both platforms.

**Known overlap:** in the four-bot Chandelier sample at three simulated seconds, two guests sharing each anchor have nearly identical trajectories; their X positions differ by about 0.128 world units, so their meshes overlap in pairs. This is present in the public engine state. The renderer does not move guests away from authoritative positions to conceal it. Name sprites are outside the offline export.

This review does not establish live input, animation continuity, visibility from every position, mobile rendering, measured performance, browser recovery, audio or release acceptance. React HUD, sprite labels, rhythm notes and some runtime markers/effects are not included in these renders. All scripts, state snapshots, exported meshes, contact sheets and before/after images remain ignored QA files and are excluded from the production bundle; no browser workaround was used.

### Geometry optimization audit

A source-based audit compared the same twelve public engine states with four and six participants, before and after rigid batching changes. Opaque meshes with matching PBR parameters now share a batch even when their diffuse colours differ: the original linear colours are stored in vertex attributes. Joint groups and entity ownership roots remain separate. Transparent projections and named runtime controls stay mutable; merged geometry/material caches reuse identical rigid assemblies. Flat transparent rings and planes retain both visible faces while using a single rendering pass. Guest-mounted memory-game chairs and saws also receive rigid batching.

| Sample | Estimated main colour calls, before → after | Shadow-pass candidates, before → after | Triangles, unchanged |
|---|---:|---:|---:|
| Second Take, 4 participants, 9.25 s | 307 → 130 | 285 → 116 | 70,736 |
| Uninsured Lift, 6 participants, 12 s | 817 → 461 | 700 → 388 | 213,440 |
| Silent Cinema, 4 participants, guessing at 27 s; one visible actor | 56 → 32 | 49 → 27 | 31,604 |

Triangle counts are identical before and after in **all 24 sampled states**. These are unculled estimates from the actual source geometry, including label counts but excluding transient VFX and auxiliary markers. They are **not `renderer.info` measurements, FPS results, or new visual acceptance**; shadow candidates are reported separately because the actual shadow pass depends on visibility and quality settings. The ignored QA JSON files retain the complete comparison.

Seven pure tests verify world-space surfaces and bounds, linear colours/PBR state, independent joint poses, raycast hit positions and ownership, protected controls and mutable projections, incompatible material/shadow state, immutable geometry reuse and the articulated guest draw-object budget. A separate scene-scheduling change stops continuous drawing behind menus and modal overlays while retaining the selected rendering quality during active play. No scene detail or triangle count was removed to obtain the reductions above.
