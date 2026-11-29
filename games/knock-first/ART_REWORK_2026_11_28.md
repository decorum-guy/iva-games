# 3D rework — work in progress, 28 November 2026

The owner rejected the earlier hands and empty, poorly readable industrial scene.
This candidate is not visually accepted and is not authorized for production.
The external operative design was separately liked by the owner and is retained.

The current priority is real-client clipping and animation continuity. The owner
also rejected synchronized up/down viewmodel walking and floating pipe badges.
Every visual audit must compare full frames with real game references, with
quality taking precedence over speed. Clay anatomy, grasp, and first-person
composition require review before calling the gloves finished.

## Return bodies and grounded downed pose — 29 November

Renderer-only follow-up to root's native Pump observation: during emergency
return the low camera was inside a still-rendered yellow/blue operative.
`returnPresentation.ts` hides only the returning body (including self footprint),
retaining the rescue beacon and public crew status. Active and downed bodies stay
visible. An observed returning→active transition is retained across successive
snapshots until consumed; the destination is placed without interpolation,
including short returns and paused/recovery snapshots. Initial reload does not
invent a return. The existing self reset for displacement above 4 m remains;
no previously observed self-camera flight is claimed.

The downed control exposed a separate foot-pivot mismatch: the previous actual
GLB down head joint was (0, .310, -1.527) relative to actor root, whereas the
public low eye is (0, .48, 0). The same model now faces forward near the floor:
only its down spine/head rotations change. `downedPresentation.ts` anchors the
actual visor centre through the animation crossfade, leaving torso and feet
behind the public eye. Rounded boot-sole support prevents intermediate sinking;
at zero down weight the original active placement is restored. Core positions,
collision radii, timers, camera eye height and other character designs are intact.
The validator checks final anchored skin bounds (helmet crown below .64 m,
visor at .48 m), rather than the obsolete exported foot-pivot bound.

Checks executed on this working stage:
- 16 targeted return/actual-GLB rig tests pass, including 81 fall/rescue blend
  samples, sole support, continuous eye movement, repeated snapshots, initial
  reload, short return, ordinary movement and downed→active rescue controls.
- Asset validator PASS: 35 models / 23 clips / 47 WAV / 4 fonts / 32 textures;
  platform TypeScript, scoped ESLint, portal build and diff whitespace pass.
- Isolated headed Chromium renderer fixtures, 1512×761 low/FOV74: returning,
  downed and active controls; first rendered post-return frame at Lift; opposite
  facing downed pairs at 1.86 m and .54 m. No page errors. These are synthetic
  public-view renderer fixtures, not new native gameplay acceptance.
- Full-frame captures directly after the final WebGL pass sample actual normal
  speed fall weights .246/.476/.716/1 and rescue .693/.462/.235/0. Source and
  raw evidence are ignored under `.qa/art/return-fixture-source`,
  `down-crossfade*.png/json`, `down-pair*.png/json`, `return-fixture.json` and
  `down-crossfade-video/page@d1b2222db14dafbaa2a6d87f3057f2c8.webm`.
  Root independently viewed the intermediate frames; native return/lesson/ramp
  repetition remains root's next acceptance step.

Export compatibility against the preceding operative: same vertex counts and
triangle vertex sets; position maximum delta 1.20e-7 m, UV 9.32e-9, normal
1.27e-4 from Blender export ordering/numerics. Joint indices/weights, skins,
materials and embedded images match; all seven non-down clips match exactly.
The whole GLB hash intentionally changes; no byte-identical mesh claim is made.
Generator remains editable; existing licensed provenance is retained.

Operative SHA-256:
`7bb4b49ad1623327e349b3bdf319d384755b979e2b9ebc693e804ecb57eef831`.
Manifest SHA-256:
`a40555ec55655df30a44c212eefa1d93d56265ef398248187d577b6d08193c3b`.
No core/UI/network/CI/requirements changes; parent stand 5294/5295 and its
saved Pump room were not operated. This checkpoint is for independent review,
not authorization for production.

## Integrated echo correction from root

Applied only the `src/client/materials.ts` diff of root commit
`c50c834b77cf07c4f8144adcf2956a7bd945cfa4`. Root owns its non-periodic wash,
wall-cell ownership clipping and strict timing checks; root's GPU/native Relay
observations are independent evidence, not a new native pass by this executor.
Platform TypeScript, shader-file ESLint and portal build passed after applying
that exact diff. No new GLB or material-map export accompanies this integration.
The4193 backend remains the existing43b97ce build; its core/platform source is
unchanged by these later art commits. Frontend4192 and product assets are frozen
at the published integration head for root's next independent repeat.

## 29 November carry shoulder frame and continuous cloth

Root's native low/FOV74/max-down carry exposed the open proximal sleeve end.
A first extension still failed: the jacket followed the cargo while shoulders
followed the head, stretching the seam into a bright projecting arc. That
intermediate attempt is rejected, not an accepted before/after result.

The carry jacket, shoulder origins and palm orientation now share the rendered
cargo heading. Cargo yaw follows the shortest arc with the same damping rate
as its rendered position, and updates before both body and hands. Camera yaw,
server yaw, collision, handle anchors and limb lengths remain unchanged.
The hero-only elbow pole is narrower and points down; the operative keeps its
existing solver/design. On an uphill ramp the jacket and upper trousers lower
with the same shoulder stance; boots remain on their own floor.

The two exported jacket-seam joints drive `src/client/carryCloth.ts`: a continuous
pose-space sleeve from the jacket through actual shoulder/elbow/wrist frames.
It replaces only the GLB sleeve surface during carry, preserving the real GLB
hand anatomy, finger pose, PalmGrip orientation and original non-carry cloth.
This avoids linear skin blending collapsing the short raglan bend. Geometry,
index/UV/position buffers and materials are reused; local geometric folds occur
at elbow and cuff. There are no added caps, hiding panels or deleted hands.
The carry-only hand fill is attached to the body frame so head rotation cannot
move the point source inside a shoulder. World/Listener lighting is unchanged.
The manifest explicitly records the runtime cloth source/hash. MakeHuman data
provenance remains CC0 and the external operative bytes are unchanged.

Executed checks/evidence (all images/video under ignored `.qa/art/`):

- Fixture before: `shoulder-before-74-right.png`; intermediate FOV52/65/74
  left/right turns: `shoulder-cloth3-*`. Large head turns include the former
  +0.6 camera turn after a -0.445 cargo turn, about 60 degrees relative to torso.
- Real unchanged client code: `carry-shoulder-motion-{right,left,look}.png`,
  `carry-shoulder-motion-release-{down,idle,walk}.png`; ordinary E/G pair,
  S400/D300/A600, drag-look, E release and return to the original tool pose.
  Raw video `jamb-client/page@ef71e8b9caacac5091fa31279b759c39.webm` (15.88s),
  personally reviewed at 2fps in `shoulder-motion-sequence.jpg` plus full PNGs.
  Own tutorial room `aed6416f-b773-438e-b307-51429843a1aa` is paused on action08.
  This is an addressable automated actual-client pass, not root's native acceptance.
- Pump D–S **renderer fixture**, both real floor directions, +/-0.6 relative
  body look: `shoulder-ramp-{0,1}-{look}.png`. Actual floor sample is 0.99775m
  or 1.60225m around a cargo floor at1.3m. This is not a human ramp playthrough.
- Reopened the full Amnesia Bunker gameplay reference (source below): retained
  continuous fabric and cuff volume as the comparison; did not copy its raised
  camera composition. The new shoulder still needs root's independent judgement.
- 12 rig/projection tests passed using actual exported joints, including both
  palms/orientations, unchanged segment lengths, ramp offsets and release reset.
  Platform TypeScript, scoped ESLint, portal build and asset validator passed
  (35 models /23 clips /47 WAV /4 fonts /32 textures).

Measured separately without video capture, builds or Blender: headed Chromium,
ANGLE Metal Apple M5,1512x761 DPR1,FOV74, moving renderer fixture with20Hz cargo
snapshots and continuous head turns,10s per quality. High rAF p50/p95/max:
8.2/10.1/17.5ms (1263 samples); low8.3/9.9/25.8ms (1222). Cloth CPU update p95
0.9ms both; max1.0ms high/1.6ms low. Final sampled draws/triangles79/229120 high,
54/138300 low. Raw `shoulder-perf.json`. These are rAF/CPU timings for this
fixture, not GPU timer measurements or a frame-rate promise for the whole game.

Current arms SHA256 `500ea500a3e2d12df803b1de4200ae330554fe28943917171dfb8e7510773895`;
public manifest `402ded9a360b11092536001fb9e923607579f505182c3c26ee0edf08afd839cf`.
Root native shoulder repeat and final artistic acceptance remain pending.
No main merge or production deployment is authorized by this checkpoint.

## 29 November material-only follow-up: painted pump metal

The brighter side-wall pass exposed the previous medium-noise threshold rust
mask as large repeated orange camouflage islands. `painted_metal.py` replaces
only the three shared metal maps with original deterministic 1024px enamel:
a quiet broad colour field, fine paint texture, narrow chipped edges, a darker
lower damp band and sparse vertical runoff. Roughness changes locally around
wear; normal amplitude is restrained. There are no painted fake bolt heads.
The actual mesh seams, frames and fasteners remain unchanged. Because these
maps serve the shared architectural metal material, other routes' metal
surfaces receive the same correction; GLB character/hero maps are separate.

`generate_surfaces.py` calls this independent recipe after its legacy bulk
pass, preserving the other deterministic maps and preventing future overwrite.
The manifest records the dedicated editable source and current byte hashes.
`pump-side-enamel-{high,low}.png` matches the former
`pump-side-after-{high,low}.png` camera; `pump-near-enamel-{high,low}.png`
inspects the real close-range shader. These are labelled renderer fixtures.
The Alien Isolation reference criterion was applied to the location and scale
of wear, without copying its textures. No lighting, geometry, rig, operative,
controls, visibility or rules changed in this follow-up. Asset validation,
portal build and diff check PASS; no code behavior changed or new FPS claimed.

## 29 November follow-up: folded silhouette and local hall light

After the coordinator rejected the still-smooth mannequin-like shell in c5f5f3a,
the mantle gained broad geometric tension folds under its binding, individually
curled edges and variable paper thickness. Arms now have a bowed centreline,
elbow compression folds and tapered wrists. Fingers have unequal curved,
tapered profiles with enlarged knuckle sections. Shin bindings separate the
lower silhouette from the floor without emissive material. The original cloth
albedo is modestly lighter; it remains rough cloth with the same local maps.
The new GLB has 45,178 triangles / 4 material primitives / one skin, SHA-256
`41bbe2f70a8faa144838da49a4379617fe3cbdae9c146cee0d85c2c4eaf5d5ef`.

The motion audit caught two additional fit errors and corrected them before
publication: forearm bindings now follow the actual bent elliptical surface;
torso cords use the corresponding mantle skin blend instead of rigid spine
weights, so they remain on the shell during the strike. Full/near/down frames
are `listener-fold-{full,near,down}.png`. The last cord correction is visible in
`listener-motion-0..9.png` and the inspected fixture recording
`listener-motion-video/page@dfe8764feaa966700f5621fc33be3958.webm`.
These staged views use the real renderer, light and GLB, not a new native attack
claim. The previous ordinary side-attack recording remains evidence only for
its earlier geometry. The coordinator will repeat an ordinary encounter.

The side of Pump D was reproduced as nearly black at its centre looking west.
Small caged wall fittings now give that wall, corner and adjacent floor a local
physical source. They reuse the same instanced fitting and existing high4/low2
light slots; ambient, personal entity visibility and all core rules are unchanged.
`pump-side-before-{high,low}.png` and `pump-side-after-{high,low}.png` share the
same 1280×800/FOV65 fixture camera. `side-light-{archive,pump,relay}-{high,low}.png`
checks the other route/quality cases. These are labelled synthetic cameras,
not completed routes. Existing light-slot transitions remain damped.

The full Alien Isolation engineering reference and Amnesia Bunker frame were
opened again during this iteration: the useful criterion is local wall/edge
readability and material folds, not equal scene brightness. Remaining shadows
and limited reach are intentional; this is not an all-room ambient fill.
Final asset byte/rig/PBR validation (35 models, 23 clips, 32 textures),
platform TypeScript, scoped ESLint, portal build and diff check PASS.
No new general FPS result is claimed. Cover and accepted operative/hero assets
remain byte-identical to the preceding published checkpoint.

## 29 November: Listener shell, observed attack and current-client cover

The Listener now uses a continuous weighted archive mantle with overlapping
thick folios, bound cloth limbs, unequal fingers, a hollow ear bell and recessed
face opening. Original editable sources are `assets-src/listener_model.py` and
`listener_materials.py`, invoked by `generate_models.py` with Blender 4.3.2.
The six local 1024px textures supply separate folio/binding colour, normal and
roughness; no external creature mesh or reference photograph is shipped.
Listener GLB SHA-256: `b2af66eb9f5475b442de968d368232148fe6035ad68c55eb3ec75c809ce2e612`.
The external operative, anatomical hands, striker and their rig are unchanged.

A concrete motion defect was fixed: the former one-second lunge was interrupted
when the observed 0.4-second warning flag ended, before its late strike. Contact
now peaks at 0.4 seconds; a presentation clock completes the 0.85-second action.
An absent permitted Listener immediately removes that presentation, and pause
stops the clip clock. Three regressions cover warning/recovery, unchanged
snapshots and visibility/pause. The asset validator samples the actual 0.4s
contact peak and still requires both hands to reach forward beyond 0.70m.
Close permitted Listener bodies also receive the existing torch exposure limit.
No core targeting, damage, collision radius or visibility interval was changed.

Evidence, all under ignored `.qa/art/`:
- Actual ordinary full-body movement: `carry-listener-actual-0.png` and
  `listener-actual-views.json`; minimum sampled distance 5.74m, no lunge there.
- Actual later near attack/fall at the X/W doorway: recording
  `jamb-client/page@d9da24194adce31652ca37685cc0ea0a.webm`, inspected at 5fps
  over 24–29s in `listener-attack-sequence.jpg`. The attack came from the side
  while looking at the door: this is not a staged frontal attack acceptance.
  Player hands remain whole through the low camera and subsequent return.
- Explicitly labelled renderer fixtures: `listener-after-full.png`, `-near.png`,
  `-down.png`; `listener-motion-0..9.png` and `listener-motion-video/` inspect
  the warning/contact/recovery with the real GLB and renderer. These are not
  ordinary gameplay or independent native acceptance.
- Compared the silhouette/material separation with the previously viewed
  Amnesia Bunker gameplay frame and Alien Isolation engineering-corridor frame
  linked below. No reference pixels or geometry are included. The new shell
  avoids the old rigid overlapping triangles and isolated joint cylinders;
  final creature art judgement remains with the coordinator/owner.

`cover.webp` is now an unretouched 1600×900 actual ordinary Archive canvas at
FOV65/high: current hands/tool, visible companion, lift and corridor entrance.
Only DOM HUD was hidden for capture; the world name tag remains in the image.
`assets-src/cover-source.json` records source hashes, camera, raw PNG hash and
MakeHuman CC0 hand provenance. WebP encoding is quality92 without grading or
compositing. The manifest tool requires explicit `--cover-source` to replace it,
so normal asset regeneration cannot silently restore an old QA image.
Both 1280×800 RU/EN hero and catalogue-card crops were visually inspected in
`cover-hero-{ru,en}.png` and `cover-card-{ru,en}.png`; existing portal gradients,
copy and layout are unchanged and legible.

Validation: three motion tests, platform TypeScript, scoped ESLint, portal
build and complete asset byte/rig/PBR validator PASS (35 models, 32 textures).
QA fixtures were removed from the portal source before build.

The coordinator's complete unchanged c24a33f ten-action course accepted the
previous technical carry/body fixes (including low74/high65), not this new
Listener or cover. All-route native art and moving-door echo judgement remains
his independent pass; this checkpoint does not claim general FPS or release.

## 29 November: near architecture, own clothing and strict echo interval

This is an intermediate renderer checkpoint, **not final art acceptance**. The
coordinator separately completed an ordinary Archive/Calm expedition on
`ac9046f`: full/allEvacuated, 2/2 batteries and 2/2 people, including his own
second delivery. That historical functional pass used the earlier b50 light.
The present branch imports his battery collision, tutorial Listener removal,
waypoint effort, stale-feedback and idle-carry corrections through `7ad9e49`.

- Added instanced caged lamps on public corridor architecture. Four high / two
  low local sources are selected by distance and facing, with stable assignments
  and fading. A low-quality comparison caught both slots being spent behind the
  camera; the corrected selection keeps the nearby visible fitting effective.
  No hidden entity position, view distance or server rule is changed.
- The near torch source stays ahead of the body when looking down, while its
  aim follows pitch. A weak short-range reflected source preserves own cloth
  readability near an actor. High shadows use PCF soft filtering and a 1024 map.
  This addresses the previous body-shaped floor shadow; it does not disable
  actor contact or remove the first-person body.
- Replaced the smooth rotational torso with an open-neck flattened sewn jacket,
  then reduced its forward extent after reviewing the extreme downward view.
  Replaced rectangular soles and capped leg cylinders with rounded boot lasts,
  toe seams/laces and continuous ankle-to-hip cloth. Separate foot/leg morphs
  follow measured movement and settle on stopping; the camera does not ride on
  this gait. External operative, hero hands, striker and their GLBs are intact.
- Overhead signs are smaller physical double-sided labels; their back no longer
  presents a large blank green rectangle.
- Echo meshes and the fragment shader both enforce exact supplied arrival and
  expiry. Softness remains inside that interval. A real GPU pixel probe tested
  before/inside/after the interval on stationary and translated surfaces: zero
  non-black pixels outside in all four boundary cases, nonzero inside. This is
  an isolated shader test, **not a successful live moving-door test**.

Actual-client evidence in ignored `.qa/art`, 1280×800, ANGLE Metal Apple M5:
`carry-new-core-pair.png`, `carry-new-core-carry.png`,
`carry-new-core-fall-0.png` through `-7.png`, `carry-new-core-rescue.png` and
`jamb-client/page@f7ff3f812217305915b78907fc69c418.webm`. A fresh real lesson
reached 09/10 through paired carry, movement, release, fall and E2700 rescue;
this was an addressed contact repeat, not another full lesson. Full frames and
an extracted motion contact sheet were inspected; hands/tool stayed whole.
The later `carry-body-final-{idle,walk,stop,side,down}.png` and its recording
repeat downward view, backward movement, stop and turn after the own-body edits.
A door/echo navigation attempt hit the side geometry and produced wall Q;
it is explicitly not counted as moving-door acceptance.

`route-light-{archive,pump,relay}-{high,low}.png` are labelled renderer fixtures
with public geometry, a synthetic camera and no actors. They exercise all three
route ramps/passages, not three completed live expeditions. Prone helper and
Listener fixtures separately inspect the new own clothing at low camera height.
The earlier large black cap did not recur in the inspected floor/side views.

Addressed validation: 26 rig/projection/acoustics tests passed; TypeScript,
scoped ESLint, portal/platform builds and diff checks passed. A first test invocation used the platform
config (which excludes Knock) and found no files; the reported 26 uses the proper
Knock config. Temporary fixture entrypoints are removed from the product tree.

Limited performance probe: Chromium, **ANGLE Metal Apple M5**, 1280×800;
2.3-second warm-up then eight seconds per static fixture, no concurrent Blender
or other game browser. Values below are maximum observed draw/triangle counts
(including passes) and maximum rolling rAF frame-p95, not GPU timer queries or
an all-game FPS guarantee. No page errors were observed. Raw samples:
`.qa/art/light-perf.json`.

| Fixture | Quality | Draw calls | Triangles | rAF p95 ms |
| --- | --- | ---: | ---: | ---: |
| Archive passage | high | 228 | 664724 | 16.8 |
| Archive passage | low | 202 | 383100 | 16.8 |
| Pump ramp | high | 188 | 837134 | 16.8 |
| Pump ramp | low | 142 | 441550 | 16.8 |
| Relay ramp | high | 85 | 637192 | 16.8 |
| Relay ramp | low | 75 | 382108 | 16.8 |
| Prone, close helper | high | 38 | 616612 | 16.8 |
| Prone, permitted Listener | high | 38 | 606236 | 16.8 |

Final own-body motion recording:
`.qa/art/jamb-client/page@25341a361f80d7ddc3041b0e7fa1c718.webm`.
The full down/stop frame and extracted sequence were inspected after the boot
and continuous-leg edits. This short backward step is not all locomotion modes.

Reference audit: re-opened the full Engineering Corridor gameplay image from
[Paul David Abbott's Alien Isolation portfolio](https://www.pauldavidabbott.co.uk/alien-isolation)
and the existing Amnesia/Metro references. Our nearby doorway and wall now have
physical light and readable edges, but distant composition, surface variety and
room lighting still do not meet that reference quality. No reference assets were
copied. **Open:** independent review of this checkpoint, full actual route/low
passes, moving-door echo, Listener art/motion review, honest new landing cover,
and the remaining environment finish. Do not describe this checkpoint as a
finished game or authorize main/production from it.

## 29 November: battery materials and surface echo — first follow-up

Historical acceptance evidence: the coordinator personally completed all ten
lesson actions on fixed `ba08114`, including paired carry, release, rescue,
wall/pipe knocks, high/low, FOV 52/65/74 and RU→EN. He reported intact hands and
no earlier t18 z-fighting. This does not accept the following new art or the full
game. His ordinary expedition ended in defeat at 1/2, without his own delivery.

This follow-up replaces the cyan `EdgesGeometry` wireframe with a soft travelling
wash on actual floor/wall surfaces and the moving door GLB geometry. It retains
server-provided cluster IDs, arrival/expiry gating, depth testing and the existing
0.6-second local fade; no hidden actor or mission data is consulted. Collision
proxy boxes are excluded. Floor tile boundaries soften instead of drawing bright
straight lines. Lift decorative surfaces and the broader echo composition still
need further visual work; the effect is intentionally not marked accepted.

The battery now has separate enamel, charcoal elastomer and brushed hardware,
original enamel colour/normal/roughness maps (`battery_materials.py`), pressed lid
ribs, captive catches and a physical inventory plate. Handle anchors, body size
and collision contract are unchanged. GLB: 5,744 triangles / seven primitives /
331,356 bytes; SHA-256 `d16af05371cc0ad55a5ac68d32593502b517d444d5b7c848d15723b7b5e78567`.
The small diffuse near-torch spill is restricted to 2.1m (inside the existing
2.6m beam), with the same near-contact and visible-actor exposure attenuation.
It does not change which actors/batteries the server supplies.

Actual-client evidence under ignored `.qa/art`, 1280×800, measured ANGLE Metal
Apple M5: `carry-battery-near-new.png`, `carry-battery-handle-new.png`,
`carry-battery-release-new.png`; low-quality counterparts begin `low-battery-`.
The actual low recording is `jamb-client/page@4d021617e4c86fd7a883d537199402f6.webm`.
The bot joined the second handle automatically during that low run; this is not
a fixed paired-collision/fall acceptance. All runs still use the old ba08114
physics; the coordinator owns the pending portable-battery collision fix.
`low-surface-wall-0.png` and the following sequence record a real wall knock.
No asset/page errors were observed in these runs. Early failed route automation
started during recovery and is excluded from the evidence.

`material-before.png` versus `material-textured.png` is a separate, explicitly
labelled renderer fixture using the same previously recorded carry PlayerView.
`echo-surface-*` is recorded-view replay, not new live gameplay. Temporary fixture
entrypoints were removed from the product tree; their source remains ignored QA.
The full Amnesia reference was opened again for comparison: the new item is more
readable, but H/T still lack its coherent local illumination and material depth.
The dark surroundings and close-wall brightness remain part of the next lighting
pass, not a finished result. The accepted external operative and hero hands were
not regenerated.

Validation: 26/26 targeted rig/acoustic/viewmodel-projection tests, portal build
and TypeScript, scoped ESLint, diff check and asset validator PASS. Asset validator
used the existing Python venv (system Python lacks numpy): 35 models, 23 clips,
26 textures, 132 assets, 17,763,706 public bytes. No new FPS claim is made. All
three route lighting passes, Listener, honest replacement cover, post-core-fix
fall/rescue and final performance remain open.

## 29 November: near-body contact and continuous sleeve checkpoint

Executed for this checkpoint: 157/157 Knock First tests (19 files, one worker,
7.12 s), platform TypeScript, scoped ESLint, portal build, diff check and asset
validation PASS (35 models / 23 clips / 129 delivered assets). The new arms GLB
SHA-256 is `dcf3216853031486f0c1a1e3486d8358c1710c3ca9fe0d5c65cfa0bcae7ebd6d`.

This is another review candidate, not artistic acceptance. The coordinator rejected
8a98ace after seeing hands/tool cut through a nearby operative. The first attempted
fix was also rejected: raw `carry-fixed/page@b7474682d686625f5c3fc8498d8df993.webm`
at 18 seconds shows severe surface flicker. I missed this while inspecting stills;
the coordinator identified it in the actual recording. A per-vertex minimum depth
clamp flattened many triangles onto the same near plane. This failure is retained
in ignored QA evidence and must not be described as a successful motion pass.

The replacement is a strictly monotone affine depth projection around the camera
near plane, shared by the complete hands and striker. Its positive depth span is
bounded by clearance and a conservative two-metre viewmodel envelope. It preserves
internal surface order instead of clamping vertices. This remains explicit
first-person compositing, not physical retraction or a server collision change.
Carrying still uses ordinary world depth and real PalmGrip contacts.

Clearance now covers permitted, visible operative meshes and the separately
provided visible Listener, plus floors/ramps for low downward views. It never
queries a hidden actor. Bone-local conservative hulls are cached once, then their
boxes are transformed each frame; the renderer no longer reskins every vertex
merely to measure bounds. A mixed-weight bent/prone mesh regression checks that
these hulls contain the actual deformed vertices. Projection tests cover strict
surface ordering at 4.5–80 cm clearance.

The hero sleeve is now one continuous cloth mesh across the elbow, with graduated
weights, a cylindrical UV layout, modeled folds and a dyed woven material. The
separate elbow ball and closed segment boundaries are removed. The sewn glove
panel is smaller. The accepted external operative asset is unchanged. Close
operative exposure is additionally metered, and world names are compact transparent
captions with a correct camera-facing quaternion and shared RU/EN `crewName`.

A real continuous five-person practice reached a downed player state. The first
low inspection exposed another rejected image: `carry-prone-down-side.png` had a
large dark edge cutting off the hands. Simply rotating the standing torso was
insufficient. The torso now morphs into a low recumbent shape behind the eye,
with corresponding trouser/boot poses; returning also retains the low eye until
return. Subsequent isolated renderer cases use a recorded downed PlayerView and
clearly label their synthetic companion placement. These fixtures are not a
completed new multiplayer rescue or independent gameplay acceptance.

Evidence under ignored `.qa/art/`:
- `carry-fixed/page@9be3902ca38ff8531c6cc2aaf5ef8f59.webm`: actual paired carry,
  turn, release, walk/run/quiet, stop and Q after affine projection. The companion
  left permitted visibility after release, so this alone is not close-body proof.
- `jamb-client/page@16430e441962230ff52f4da6c3bffbdc.webm`: separate actual approach,
  Q, quiet stance, low look and strafing beside the operative; full intermediate
  frames were personally inspected, including hand/tool overlap with the shoulder.
- `jamb-client/page@c62e575dfc171f7d0a798b3169f3e83f.webm`: final repeated
  live contact after close-operative exposure metering. Full frames at 6, 12 and
  18 seconds were personally opened; hands/tool retain intact surfaces.
- `fixture-prone-floor.png`, `fixture-prone-helper.png`,
  `fixture-prone-helper-low.png`, `fixture-prone-revive.png`,
  `fixture-prone-listener.png`, `fixture-prone-listener-low.png`: explicitly labeled
  renderer cases after the torso/floor correction. Their source is retained in QA.

One actual high-quality 1280×800 practice sample reported 322 draw calls,
754,580 rendered triangles including passes, and 16.80 ms frame p95 on measured
`ANGLE Metal Renderer: Apple M5`. Its recorded view at 2.03 seconds contains four
visible companions 1.75, 1.75, 2.25 and 2.25 m from the player. This is a bounded
observation, not a 60 FPS guarantee, low-quality survey, or physical-phone result.

I personally compared the full frames with the Amnesia reference listed below and the
new Metro sleeve reference:
https://cdn.mos.cms.futurecdn.net/MbT5VVt48XVfAkzCmLtXVK.jpg
(source: https://www.gamesradar.com/metro-exodus-map-location-guide/).
The reference informs continuous cloth volume/seams, not copied assets, oversized
hands or wrist gadgets. Full artistic acceptance, the independent ordinary match,
all three routes/high-low performance, environment/Listener refinement, echo art
and replacement of the obsolete landing cover remain open. Main/production are
not released by this checkpoint.

## Reproducible tools and provenance

Blender 4.3.2 ARM64: `/Users/aartemida/Applications/Blender.app/Contents/MacOS/Blender`.
Official distribution: https://download.blender.org/release/Blender4.3/blender-4.3.2-macos-arm64.dmg
DMG SHA-256: `32297d20fae74683052267b9171945712c0aeb8a499d8e677e44740d3e30a034`.
Coordinator independently matched the official checksum, verified strict deep
codesigning, and ran a background bpy smoke test successfully.

The imported hand foundation is MakeHuman graphical data, pinned at
`a8bc2d54ff0ac92e78ff71431b1023eda42bf482`: `base.obj` and
`default_weights.mhw`. Both contain explicit CC0 notices. Local originals,
license files and source paths are in `assets-src/vendor/makehuman/`. This is
not a claim that the application code is CC0, nor that the resulting glove
contains no imported mesh. `anatomical_glove.py` retains continuous anatomical
geometry, maps the weighted fingers, and adds a glove surface and sewn panel.
`generate_models.py` supplies editable Blender construction, rig and clips;
`generate_surfaces.py` supplies original local textures. Sound is unchanged.

## Technical findings and current checks

- The previous knock clip reset the equipped wrist twist and opened the fingers.
  Its authored motion now begins and ends in the equipped grasp.
- The earlier CPU test only put the wrist joint on the handle. That could pass
  while the palm missed the bar. New PalmGrip frames test contact position and
  world orientation while preserving both arm segment lengths. The old
  operative solver remains available. Actual exported GLB tests pass across
  eight yaws, both battery sides and three floor offsets. These are CPU joint
  checks, not evidence that skin contact looks correct in the client.
- The camera stayed outside the authoritative wall (about 0.30 m clearance),
  while the viewmodel extended through it. Initial physical retraction poses were rejected because they hid the hands
  or enlarged them near the lens. The current free-hands renderer retains the
  authored screen projection and remaps only viewmodel depth near permitted
  walls/doors, with a restrained wrist response. This is explicit first-person
  compositing, not a claim of physical hand-to-wall IK. World projection/depth
  and gameplay visibility are retained; carrying uses ordinary world depth.
- A following bot can block direct retreat from the wall. A sideways escape
  succeeded in the live tutorial. No server collision changes were made here.
- Glove and panel UV names previously differed from the joined sleeve mesh.
  Their materials sampled an empty shared TEXCOORD_0, appearing flat despite
  authored textures. Unified UVMap fixes actual delivered material sampling.
- Mobile gameplay was cancelled by the owner during this review; desktop
  mouse/keyboard is the current target.
- Real local Chromium reports `ANGLE (Apple, ANGLE Metal Renderer: Apple M5,
  Unspecified Version)`. The measurement is queried from WebGL; a launch flag
  alone is not GPU proof. Physical phone performance is untested.
- Latest motion, carry, doorway, all-route, narrow-screen and low-quality
  visual acceptance remain open. No 60/30 FPS claim is made.

## Visual comparison sources

These are references for anatomy, composition, material response and grounded
architecture, not sources of copied product assets:

- Resident Evil Village, official guard pose:
  https://game.capcom.com/manual/village/en/ps5/page/14/6
  https://game.capcom.com/manual/village/locale/ps5/page/146_16_1.jpg
- Metro Exodus work glove and wrist equipment:
  https://www.gamesradar.com/metro-is-back-with-metro-exodus-and-the-wasteland-looks-more-horrifying-than-ever/
  https://cdn.mos.cms.futurecdn.net/zDzFWFxXENKkUEgkL2AA5A-1920-80.jpg
- Alien Isolation, physically supported signage and readable dark architecture:
  https://images.cgames.de/images/gsgp/287/alien-isolation-pc-screenshots-aus-der-test-version_2560691.jpg
- Amnesia: The Bunker, closed grasp and asymmetric hand work:
  https://www.hobbyconsolas.com/reviews/analisis-amnesia-bunker-nuevo-juego-terror-ps4-ps5-xbox-one-xbox-series-xs-pc-1255736
  https://imagenes.hobbyconsolas.com/files/image_1920_1080/uploads/imagenes/2023/06/05/6903a1c363a18.jpeg

Full QA images, videos, databases and editable inspection scenes stay in ignored
`.qa/art` and `.qa/knock-first/assets`. A fixture render is explicitly distinct
from the real authenticated room and its authoritative permitted PlayerView.

## First technical checkpoint (not final art acceptance)

Executed: portal TypeScript and scoped ESLint, portal production build, six
actual-GLB/prediction tests, and structural asset validation (35 models,
23 animation clips, 23 textures). The latter does not accept appearance.
The predictor now shares the static capsule sweep and respects only already
visible crew members, preventing repeated extrapolation into a stopped bot.

Real 1280×800/FOV65 Metal tutorial pass: idle, walk, stop, run, quiet walk,
wall approach, Q and turn. Evidence in ignored `.qa/art`:
`candidate-idle.png`, `candidate-wall.png`, `candidate-wall-q.png`,
`candidate-turn.png`, and `motion-candidate/page@f247c465747ee003f13f70424e99945e.webm`.
Before evidence is `motion-before-wall.png` and `motion-before-q0.png`.
The new pass uses a new real room and the same wall scenario; it is not a
pixel-aligned replay of the old room. The old UI banner is still visible;
Terra's separate UI changes are not yet integrated at this checkpoint.

The wall no longer cuts away both hands or enlarges them near the lens, and
Q retains its closed grasp. Remaining self-rejection: fingers wrapping the
right handle are less readable than the Amnesia reference; glove material and
sleeve construction still need art review. Carry/door contact and the full
route package remain unfinished. The source and evidence are published for
review and continued work, not as completed or accepted graphics.


## Hero contact revision after coordinator play

Owner corrections: remove all nonfunctional wrist boxes/needles and separate
black tabs; keep the continuous glove/sleeve base; avoid both a claw and a limp
left wrist; narrow the striker grip and show a real closed grasp; face the
working tool end forward and actually touch the pipe plate during Q.

The new striker grip is approximately 30–32 mm across instead of 48–56 mm
including the earlier large rings. Rings across the fingers are removed.
Each finger has separate MCP/PIP/DIP flex and slight spread fitted against the
actual skinned GLB surface. The CPU regression now checks weighted mesh
vertices around the handle, not just wrist/PalmGrip coordinates. It prevents
deep penetration and a detached grasp. Visual approval remains separate.

StrikeTip is on the working face and StrikeRear defines its normal. The actual
GLB face points forward throughout the authored knock. A permitted own
knock/resonator event starts an arm-chain contact gesture to the rendered
KnockPoint or an allowed wall. The solver preserves arm segment lengths and
retains the finger grasp. Its contact test covers surfaces at 0.3/0.6/0.9 m.
The resonator marker is on the plate face, not 9 mm in front of it. This is
client presentation of an event already received, not a new rules command.

Real-client evidence: `.qa/art/strike-contact.mp4`, `strike-contact-full.png`,
`strike-contact-sequence.png`, source video
`strike-client/page@cb6fb6d99151040394b1abb2d878b194.webm`. This was a real Q
advancing tutorial 03→04, with the integrated Terra interface. The sequence
shows the tool arriving at the plate and returning with its grasp maintained.
The later 8 mm anchor correction uses the model's actual named anchor.

Live door opening and taking the T battery were also exercised. The initial
`carry-paired.png` filename is misleading: its snapshot has only one holder,
so it is not evidence of paired carry. Old battery grip diameter/usable length
and two-hand target spacing still require correction and actual review. No
claim of completed carry/route acceptance is made at this checkpoint.


## Carry/contact follow-up — 29 November, review checkpoint

The coordinator reproduced a large upper-sleeve cap crossing the near plane when the paired battery turned while looking down. The first attempted world-facing shoulder pole change did not solve it and was rejected from actual full-frame captures.

The next implementation anchors the shoulder origin behind the eye plane and follows the player's horizontal view, while PalmGrip orientation and position remain independently attached to the world-space battery bar. It does not toggle visibility or shorten limb segments. A bounded 12 cm shoulder-girdle protraction handles reach at oblique views/ramp height differences. Tests now include ±1.2 rad look angles, eight battery yaws, both handles and three floor offsets. Extreme rearward views still need coverage.

The battery's crossbar is now 38 mm in diameter and 270 mm long; hand centres are 130 mm apart. Authoritative handle centres ±0.62 m, collider and gameplay are unchanged. Separate carry finger poses are fitted to the actual skinned surface. Both hands are checked for deep penetration/detached contact, separately from visual acceptance. Operative mesh/design unchanged.

Real paired carry: carry-fixed/page@d3db4209c54449f8ea8513e339b2fcd9.webm; carry-fixed-turn.png, carry-fixed-grip.png, carry-fixed-side.png, carry-fixed-other-side.png. PlayerView confirms both holders and tutorial hadPair. Sequence includes W500 ms, S700 ms and two oblique camera views. Metal renderer confirmed. No FPS conclusion: device was under substantial unrelated load.

Door ray-contact now includes the moving rendered panel. The Q sign becomes a small R-04 inventory plate; keyboard instruction remains in HUD. Existing allowed-cluster echo edges use a dimmer cyan/shorter luminous tail. Near-door illumination is local, gated to a permitted door within the pre-existing 2.6 m near-light envelope; nearby visible crew reduce flashlight exposure. Those latest door/lighting changes still need a successful actual-client pass.

Scoped rig tests 8/8, portal TypeScript and scoped ESLint passed. Full 134-test run under severe contention returned 129 passes and five timeouts (rig transform loop, two network, bot concurrency and full playthrough), not a clean verification. Repeat sequentially after the coordinator's exclusive browser pass. The failed browser door retry reached graphics/network recovery. After pausing idle QA rooms and ending concurrent tests, the real Metal door pass succeeded; this is still not owner art acceptance.

Five own practice rooms were paused through ordinary authenticated live pause commands, all receipts OK. Coordinator room was excluded. UI/network fixes dcc982c and6296f967 are integrated as75e39a3 andf813780.


Final follow-up: the sequential full suite passed 134/134 in 5.91 s; portal
TypeScript, scoped ESLint and the 129-asset validator passed. The earlier five
timeouts remain recorded above as a failed run, not hidden or called passing.
The NumPy validator uses the existing `.qa/tools/venv` Python environment.

A real three-angle door/Q pass found a cuff/forearm intersection and an overly
high close-wall pose. The cuff, sleeve edge and continuous glove now share the
same wrist blend; a nearby wall strike uses a restrained lower point on that
same face and an oblique grip with the working face still normal to the wall.
Pipe strikes retain their authored KnockPoint. Final evidence:
`.qa/art/carry-jamb-diagonal-q.png`, `carry-jamb-low-q.png`,
`carry-jamb-edge-q.png`, and
`jamb-client/page@4a6246f8e0a10d040dbe0df0d0134035.webm`.
The self-rejected pre-correction frames are in `.qa/art/cuff-before/`.
All are actual 1280×800 client frames, FOV65, measured Metal renderer.

The Amnesia reference was opened again during this audit: the new glove and
contact are more coherent, but material/fold quality and complete scene
composition are not declared equal to the reference or finished. The three
ordinary routes, low-quality motion/performance, extreme rearward carry look,
new cover, remaining environment and Listener art still need their own passes.
No production release or completed graphic acceptance is claimed.


## Own-body obstruction found during independent carry review

The coordinator rejected the bright rusty rectangle across the lower camera
in `carry-fixed-grip.png`. Its source was `buildFootprint()`'s old
0.38 × 0.42 × 0.22 m metallic torso box, not the battery or hand mesh.
Its top face became visible when looking down. It is replaced by a tapered
cloth body profile behind the eye plane; trouser tops meet that profile.
The hands remain rendered. Carry fill reaches the lower grips without using
world ambient illumination, and downward near-light exposure includes the
player's own body. Real follow-up frames are `.qa/art/carry-body-grip.png`
and `carry-body-grip-side.png`. These show the actual held bar and own body,
not a composited or retouched asset render. Independent visual acceptance
and the final merged-build repeat remain pending.


The final idle follow-up keeps the continuous anatomical mesh and neutral wrist,
opens the four-finger resting arc unevenly and rests the left thumb against
the palm instead of leaving the prominent C-shaped pre-grasp. Carry and right
tool grips retain their independent poses. Actual full-frame evidence is
`.qa/art/carry-left-idle.png` at the H–T door. The merged UI's relocated carry
card is visible in `carry-body-grip.png`, clear of both hands. Neither image
is an owner acceptance record. The main integration preserves the coordinator's
normal merge of accepted main; no main release or deployment was performed.
