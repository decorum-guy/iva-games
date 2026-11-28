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
