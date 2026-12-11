# Resonator strike saddle — 29 November 2026

## Packaging correction after independent CSP rejection

Root's real Chrome test under the exact platform CSP rejected the three embedded image blob URLs in both ImageBitmapLoader and TextureLoader fallback. The earlier fixture had no platform CSP and did not establish delivery compatibility. `loaded:true` alone was insufficient evidence because the existing maps still loaded.

The accepted image payloads are now three uniquely named local PNGs under `public/knock-first/textures/`, using the established external URI export path. CSP and runtime remain untouched. No Blender re-export or image re-encoding was used for this correction: the exact three PNG payloads were extracted from fe8 GLB; decoded 512×512 pixels and encoded bytes match. Geometry binary prefix, meshes, nodes, accessors, materials, texture/sampler definitions and anchors are identical to fe8. Only image references/buffer packing change. The temporary embedded exporter and validator exceptions are removed; future exports use the original external-image path.

Current SHA256:
- `resonator.glb`: `831aa1dd329fc45afac1c1ddd8c26ffc1f32e595a5278ee820b8a12058735a87` (762,832 bytes).
- `resonator-face-color.png`: `208c5e6cfb5b1c4597a5540ffc4d5dfa7d7c51415ea4ebcc91ff1f7bd4a8ab90`.
- `resonator-face-normal.png`: `b4d8c2736bfb3b7c8c76d03c3ecaf257a7d23383f4c0ddfbc2c489c93d85f8c1`.
- `resonator-face-orm.png`: `7d807432acfce0471e68bc9a01f0aa8a382ffce799ba931521211b7a087a7ccd`.

Full original asset validator PASS: 35 models / 23 clips / 47 WAV / 4 fonts / 35 textures. Both manifest copies contain 141 assets with refreshed provenance. All pre-existing 32 texture files, other 34 GLBs, cover/audio and runtime source remain byte-identical. No browser or service was launched for this packaging correction. Root's independent CSP/native verification is recorded below; the historical visual evidence describes the same pixels before externalization.

## Original visual checkpoint fe8cc4d (historical packaging)

Narrow prop revision from b8538c5. Replaced the beige square strike plate, wire target ring and emissive strip with a split cast saddle, four paired bolted ears and an integral machined strike boss. The existing pipe, gauge, inventory marking, flanges and supports are retained. No new text or emission was added.

The original geometry and deterministic face color/normal/roughness-metal maps are authored in `assets-src/resonator_clamp.py`; the three 512² PNGs are embedded only in `resonator.glb`. Export uses Blender 4.3.2 and `generate_models.py --only resonator`. Editable Blender output remains under ignored `.qa/knock-first/assets/resonator-editable.blend`. The validator now decodes/verifies embedded PNG bufferViews as well as existing local external images.

Construction reference personally viewed: [ASC adjustable pipe saddle](https://www.asc-es.com/products/265-adjustable-pipe-saddle-support-with-u-bolt), official product photograph. Gameplay material/composition comparison: Alien Isolation Engineering screenshot from [Paul David Abbott's portfolio](https://www.pauldavidabbott.co.uk/alien-isolation). These inform construction/readability only; no reference pixels or meshes are shipped. License remains Original-project-asset.

## Contract and isolation

- GLB SHA256: `8154e568ec4d8fbae4a0fe092eb86e4b4041bb9dff5d35ede8506add55347d71`.
- Global dimensions unchanged: 0.478 × 2.65 × 0.55 m. Capsule unchanged: radius .16, height 2.65.
- KnockPoint remains (0, 1.30, −.137); decoded float32 position (0, 1.29999995, −.13699999). Strike disk radius .075, front plane exactly −.137 in authored Y-up space. Core target, aim tolerances, world yaw and contact code unchanged.
- 21,104 triangles, 5 material primitives; three embedded 512² maps. This increases the single prop's asset size; no FPS claim is made.
- SHA comparison against b853: all other 34 GLBs, all 32 shared textures, audio, cover and every game runtime source file remain byte-identical. Only public resonator GLB, its contract entry and manifest changed. Both manifest copies refreshed with actual bytes/source provenance.

## Executed evidence

- Asset validator PASS: 35 models / 23 clips / 47 WAV / 4 fonts / 32 external textures, plus embedded PNG verification.
- Existing client rig/contact suite: 12/12 PASS, including physical resonator contact.
- Three CPU Cycles renders of the actual exported GLB, 1200×1000: ignored `.qa/art/resonator-front.png`, `resonator-three-quarter.png`, `resonator-side.png`. Personally inspected all angles. Parent independently inspected the earlier identical clamp shape.
- Actual unchanged KnockWorld fixture, public tutorial view and staged camera: high65, 1512×761, near .65 m / ordinary 1.4 m / oblique .65 m+.4 m. Ignored `.qa/art/resonator-client-{near,normal,side}.png`, metadata `resonator-client.json`; all three personally inspected, zero page errors. Runtime was headless ANGLE SwiftShader, not native Metal, and this is not a completed gameplay/Q or performance acceptance.
- First material iteration was rejected: torch whitened the face and five separate wear marks looked stamped. Final version removes those meshes and uses restrained grain and irregular micro-scuffs; the oblique face is darker than the front, with no lighting change.
- Temporary portal fixture files moved to ignored `.qa/art/resonator-fixture-source/`; isolated browser closed and own 4192 frontend stopped. Backend4193 was never restarted; root5294/5295 and its QA database untouched.

Parent's subsequent independent native review is recorded below. No main merge or deployment is claimed.

## Independent root repeat on integrated fdc1d8f

Both real Chrome loader paths under the exact platform meta CSP now load5meshes and11 material-map references with zero violations: normal ImageBitmapLoader and a deliberately forced TextureLoader fallback. The rejected embedded artifact loaded only7map references with three blocked blob requests. This repeat is not native Safari or a production release. Root independently verified exact PNG payloads, the unchanged geometry/material graph, both manifest copies, all141 asset SHA/bytes,139 source refs, and HTTP delivery of the corrected GLB/PNGs. No CSP expansion was needed.

Root then personally completed the full native10-action course `b530b6ee-35bc-4033-a661-a54328098c57` on immutable integrated fdc1d8f/backend776 (unchanged core). The actual new prop was viewed frontally and obliquely in the complete gameplay frame; physical ears/bolts/strike boss read clearly, without the old beige square/wire ring. First and final real Q registered pipe strikes. Before the final strike, high65 was confirmed in the actual settings UI; low74 was used for pair-carry/max-down/head180. Door, pickup, Sova grip, movement, release and held help also completed. Lesson result, return and zero console errors were observed. Audio remained muted with directional captions; this is not listening or a performance measurement.
