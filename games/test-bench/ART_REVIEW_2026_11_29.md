# Test Bench — model and scene review, 29 November 2026

This is an art integration milestone, not acceptance of the complete game. The
coordinator owns the final combined build and gameplay review. The initial art
checkout was `756c2b8`; the baseline browser used the original `8de8f28` candidate.
The physics-v2 correction is now merged into the art checkout (`d929210`);
combined native motion and responsive review continue below.

## Visual decision and references

The existing open carrier, distinct tyre families, enamel colours and warm
workshop form a coherent identity. They are retained. The problems found in
actual frames concern support, scale, attachment and presentation, rather than a
need to replace the car with an unrelated design.

Viewed complete race images from the official SuperTuxKart website repository:
[1.3 race](https://github.com/supertuxkart/stk-website/blob/3f010fc8282f9cd74c08eb2430f2b371cb8be33c/assets/gallery/STK1.3_3.jpg)
and [1.5 arena](https://github.com/supertuxkart/stk-website/blob/3f010fc8282f9cd74c08eb2430f2b371cb8be33c/assets/gallery/SuperTuxKart_1.5_1.jpg).
The useful comparison is the separation of tyre, body and carried/attached forms,
contact with the road, readable vehicle direction, and leaving the next action
visible. Test Bench keeps its higher orthographic workshop view and miniature
scale. These were static reference images, not a claim of playing those games or
viewing their movement. Steam reference access was denied by the environment
network policy; no proxy/mirror was used to bypass that restriction. No reference
artwork is included in the product.

## Observed defects and changes

- The tool panel floated without a wall or stand. Its generated GLB now has feet,
  uprights, a cross-member and rear braces, so the same prop works beside the
  lane and behind the bench. The worktop now has legs and rails reaching its
  floor, instanced in one batch.
- The builder spent most of its scene on peripheral props. A closer inspection
  camera makes the selected component and adjoining parts readable. The home
  tableau retains its wider composition. Race framing is modestly closer while
  preserving the fixed direction, track width and look-ahead.
- At-dock capsules floated over the driving ring while the side rack stood
  empty. They now sit in the actual rack cups. Floor arrows lead to the existing
  interaction ring. This is the presentation of static inventory only: no body,
  collider, loading threshold or driving coordinate changes. The functional
  owner confirmed that at-dock entries are not Rapier bodies.
- Secured cargo used raw snapshots while the car was smoothed. During movement,
  the capsules slid ahead of their cups. Cargo now derives its local attachment
  from the authoritative body pose and uses the same displayed body transform.
  Loose/broken bodies continue to use their own snapshots. The independent tray
  bob was removed because it separated the tray from its fixed cargo sockets.
  Initial creation and a confirmed reset snap the assembly together, instead of
  drawing a car travelling from its old position through the course.
- The selected-slot caption overlapped the builder's mass/charge badges. The
  redundant visual caption is removed; its polite live announcement remains,
  alongside the visible selected navigation item and inspector title.
- Road dashes and transfer arrows were individual draw calls. They are merged
  into two static paint batches, retaining geometry, colours, polygon offset and
  the separate dynamic gate indicators.
- Close front/side inspection found the rollbar’s forward braces intersecting
  both outer cargo cups. The coordinator rejected that geometry. The arch now
  stands behind the tray and its stays descend rearward to visible chassis feet.
  Every cargo module keeps its original sockets and collider. The car’s overall
  envelope, tyre positions and original open-carrier identity are preserved.

## Evidence and limits

Actual Chromium/Three.js frames were opened with `view_image`: home, builder,
rotated builder, race start, driving over ribs, stopping, and the corrected rack.
Baseline and follow-up full frames are in ignored `.qa/astra-art/baseline/` and
`.qa/astra-art/review1/`. One early follow-up race image was captured before the
asset-loading overlay disappeared and was rejected; `bench-race-ready.png` is
the fully loaded replacement.

The attachment diagnosis also replayed genuine Rapier physics snapshots at
15 Hz through the production scene, with a diagnostic page outside the product.
Ninety measured attachment positions during acceleration/turning/ribs had a
maximum body-local error of 0.09522 m before the correction and 2.61e-9 m after it.
Selected whole frames from the screenshot sequence were viewed; the numerical
check supplements that attachment diagnosis.
It is a controlled renderer/physics test, not a native completed match.

At the same fully loaded fragile-race start view (1366×768, high), static paint
batching reduced observed draw calls from 107 to 93; the post-batch full frame
was inspected. Frame timings varied with software-GL contention and do not
establish a comparative FPS result.

TypeScript and focused ESLint passed. The generated asset verifier checked the
updated GLBs and both manifests; the pegboard and rollbar are the only changed
model exports. The original generator and MIT permission remain the source/licence.
No audio file changed and no listening claim is made. Busy software-GL frame
timings are not physical-device performance acceptance. Native v2 motion and responsive evidence are recorded below; coordinator
acceptance of the final combined build remains separate.

## Rollbar correction review

Eighteen new production-renderer close-ups on physics v2 cover platform, cradle
and clamp, each empty and loaded, from front, side and top. Each was opened with
`view_image`; the rear stays clear the cups and loaded capsule bodies. These are
diagnostic inspection cameras, labelled as such, under
`.qa/astra-art/rollbar-v2/`; they do not replace native full-frame review. The
normal workshop was also viewed at 1366×768 and at 844×390 after selecting the
game’s 130% text option. The selected-part announcement remains accessible and
the mass/charge badges are unobstructed. Native loading/motion/reset evidence is recorded below. An initial keyboard
capture left focus on the pause button and was not accepted as loaded driving
evidence.

## Settled workshop rendering and gate signs

The static home/workshop previously rendered its full scene and shadow map every
frame. It now uses R3F demand scheduling: actual prop changes, asynchronous model
completion and resize invalidate the view, and ordinary camera rotations keep
rendering until their existing tween settles. The first camera pose snaps to its
intended position instead of moving from the world origin through the workbench.
Race rendering remains continuous. High-quality materials, antialiasing, buffer
size and shadows are unchanged.

A native high-quality builder check observed frame count 7 before and after two
idle seconds. Rotate/top/selected slot/new motor/resize subsequently advanced it
to 20/34/35/37/39, and each relevant full frame was inspected. It reported 90–91
high draw calls. The low-quality 844×390 check used the real 130% text preference
(root scale confirmed 1.3), rendered 50 calls into a 460×367 buffer, and was viewed.
A real WEBGL_lose_context event displayed the existing 2D fallback; clicking
Restore 3D rebuilt the scene and settled again. Both frames were inspected.
Artifacts and counts: ignored `.qa/astra-art/demand/`. Draw-call metadata is
published after a completed render even when fewer than 30 frames are needed;
frame/sample counts are explicit. Idle gaps are excluded from active-frame
interval samples, and no fictitious idle FPS or percentile is reported.

The gate number previously floated in the middle of its opening. It now mounts
on the near face of an existing upright sign, clear of the post, with larger
numerals within that same small sign. An initial mounting attempt hid the lower
text behind the post and was rejected during close-up review; the corrected
face and full numeral were inspected in `.qa/astra-art/motion-v2/gate-close.png`.
No gate collision, width, accepted path or ordered-gate logic changed.

## Parent-clock invalidation and native high-quality motion

The online builder can receive parent clock/snapshot renders even when its
workshop does not change. The initial demand implementation woke on every such
render. Invalidation now depends on the actual visual blueprint signature, paint
identity, selected slot, camera rotation/top view and reduced-motion setting.
Latest callbacks/state still synchronize on every render; resize and asynchronous
model completion still invalidate explicitly. Race remains continuous.

A controlled 100 ms parent ticker with a fresh but equivalent blueprint object
reproduced the issue. Before: parent ticks 16→31 caused scene frames 15→29 over
2.5 seconds. After: ticks 25→50 left the scene at frame 4. Changing the motor
advanced it to 6 and rotating to 18; all three resulting frames were viewed.
This is a renderer regression probe for the online-clock trigger, not a completed
online game. Evidence: ignored `.qa/astra-art/demand-parent/`.

A fresh native practice session at 1366×768, default high-quality 3D, selected the
gentle build through the ordinary UI. Native W/Space/E loaded all three capsules
at 100 integrity; subsequent W driving crossed the ribs and both fragile gates,
and held R produced the ordinary checkpoint reset with a visible +5 penalty.
The loaded frame, five movement frames and reset frame were personally opened.
The empty rack, supported rear stays, carried capsules and car body were coherent
in the unobstructed movement frames. Hard driving did cause the ordinary damage;
this was an attachment/motion inspection, not an optimized run or completed cup.
The visible-HUD driver required longer holds because some 150 ms taps fell between
software-rendered frames. Screenshot waits and this driving sequence are not a
real-time FPS benchmark.

Exact native evidence: `.qa/astra-art/native-load-pulsed/loaded.png`,
`moving-0.png` through `moving-4.png`, `reset.png`, and `final-ui.txt`. The final
text confirms 2/2 gates, all cargo in the vehicle and the reset penalty. Impact
and reset notifications obscure the car in some frames; that separate UI defect
(and square glyphs in pause/notification icons) was sent to the functional owner
with the actual screenshots. The unobstructed controlled v2 reset frame remains
`.qa/astra-art/motion-v2/fragile-reset.png`; final native presentation after the
UI correction belongs in the coordinator's review.
