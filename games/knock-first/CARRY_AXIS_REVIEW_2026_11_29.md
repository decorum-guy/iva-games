# Carry reversal keeps the held side — 29 November 2026

Root's native Pump run exposed a core transform error: W and S at the same head
heading selected battery orientations 180° apart. After reversing uphill the
same handle moved to the opposite side of the load; the renderer consequently
placed the carrier's body facing behind the unchanged camera. This was not a
missing mesh, ramp shader error or a reason to hide the hands.

The desired translation now selects the closer of the two equivalent cargo
axis orientations. Reversing along that axis preserves the current held side;
lateral effort still turns through the existing 85°/s sweep. Head look remains
independent. Speeds, paired effort dot thresholds, collisions, floor snapping,
handle transforms and accepted operative appearance are unchanged. Existing
saves are not migrated: an already reversed load retains its current orientation.

Evidence:
- On original root `6c619bb`, eight cases failed on the first unwanted 2.83° yaw
  step: both handles, solo/paired, flat/Pump ramp. After correction all pass.
- Ten focused regressions include real carrier foot/floor alignment, free look,
  the 85°/s limit and opposed carriers remaining stationary without rotation.
- Full game suite 203 tests / 26 files PASS, one worker; platform TypeScript,
  scoped ESLint and diff whitespace PASS.
- Isolated actual renderer + real core fixture, synthetic initial layout:
  initial human (.2,0,35.978), head yaw0, 117 core ticks of W. Before: self
  z26.8597, body yaw−π, whole cut-neck torso ahead of camera. After: self
  z28.7197, body yaw0, cargo and both hands ahead. The 1.86 m difference is the
  removed handle-side swap, not a speed change. Both runs use the same inputs.
- Full 1512×761 low/FOV74 and high/FOV65 captures and world coordinates are in
  ignored `.qa/art/carry-axis-before-*`, `carry-axis-axial-*` and matching JSON.
  Renderer reports ANGLE Metal Apple M5; no page errors. These are diagnostic
  fixtures, not another native game acceptance.

A separate stationary 180° look exposed the own jacket's displaced open collar.
That renderer geometry issue is still open at this core checkpoint and must not
be claimed fixed by the axial change. Parent's services, saved practice and
browser were not touched. Root will repeat W/S in a fresh mission and inspect
the old saved pose separately after the remaining renderer work.

## Carry head and sewn body frame follow-up

The separate look-back defect came from incompatible anatomy: the old carry
collar was 38 cm behind the authoritative eye, while the shoulder origin was
also behind the chest. Unlimited head yaw exposed that open neck. The carry
jacket now joins a neck under the eye; its shoulders move forward to that chest
frame. A carry-only eye orbit is bounded to 10 cm inside the 28 cm actor capsule,
and follows the existing uphill carrier lowering. Entry and release damp this
offset; the settled free camera remains exactly unchanged. Body yaw still follows
the rendered cargo, not head yaw, and palms still solve to the real handle.
The own-arm pole bends down/back rather than expanding the elbows sideways.
External operative geometry, rig policy, GLBs, free gloves and striker are intact.

The sleeve cross-section uses parallel transport instead of a fixed-axis
projection that degenerates at side-on shoulders. Its wrap is periodic and has
welded seam normals. The last two apparent shoulder spikes were independently
isolated to the open trouser waistband: removing sleeves in a diagnostic did not
remove them, removing trousers did. The waistband now tapers inside the jacket
in width and depth; lower trousers and boots retain their shape. No patch mesh,
body mask or restricted look/FOV was added.

Validation is diagnostic renderer evidence, not native player acceptance:
- 207 tests / 27 files PASS with one worker. New regressions cover actual collar
  projection at FOV52/65/74 and six head headings, bounded continuous eye offset,
  sleeve cross-sections aligned with X/Y, periodic position/normal seam, and the
  trouser waistband fitting inside the jacket. Existing real-GLB PalmGrip tests
  use the actual new own-arm pole.
- Full-frame matrix uses real core takeHandle and public views from synthetic
  initial layouts: both handles, flat/lower/upper Pump ramp, low74/high65,
  relative yaw 0/±.6/±π/2/π, pitch−.66/−1.34. Raw frames and world-contact measures
  are under ignored `.qa/art/head-matrix/` and `head-matrix.json`.
- Actual core W117/S117 movement and continuous head orbit were recorded in
  `.qa/art/carry-head-motion-video/`; entry/release/retake and staged down control
  are separately recorded in `carry-head-transition-video/`. The down control
  drops the handle before staging downed status. It is not a claimed attack.
- Final representative images: `head-final-ordinary.png` (high65, pitch−.66),
  `head-final-side90.png` and `head-final-back180.png` (low74, maximum down;
  back view uses the upper ramp carrier). They show the whole 1512×761 viewport.
- Side-wall/ramp controls at x1.2 and four look headings remain in
  `carry-head-corner-*.png`. The maximum horizontal eye displacement is .1 m;
  collision, permitted visibility and server action origin are unchanged.
- Reference comparison used the actual Metro sleeve gameplay still already
  retained under ignored QA and the primary DICE first-person calibration article
  https://www.ea.com/amp/news/the-world-from-faiths-perspective . The comparison
  concerns continuous cloth and camera/body anatomy, not copying game assets.

All browser fixture entries are removed from the product tree before packaging.
Manifest provenance records runtime cloth/body/head/rig source hashes; no GLB
or texture was re-exported. Parent's paused room and 5294/5295 were untouched.
Root must independently repeat the old saved look-back pose and a fresh mission
for W/S, since the earlier axial fix deliberately does not migrate cargo yaw.

Final matrix: 144 samples, zero page errors, maximum measured palm-to-rendered
handle distance 8.64e−8 m, maximum eye orbit .1000000001 m. A separate front-face
normal pass (`head-side-front-normals.png`) confirms the dark near-shoulder oval
is outer sleeve surface, not an exposed end. The magenta jacket mesh-ID control
is `head-side-mesh-id.png`. Final drop/retake/down recording is
`carry-head-transition-video/page@1cbf039dcd42d2d496803baa92218d6c.webm`;
its sampled states are active+carrying, active+free, downed+free, with no page errors.

Limited moving-renderer timing, ANGLE Metal Apple M5, 1512×761 DPR1, FOV74:
5 seconds per quality with rotating cargo/head in an isolated fixture. High:
rAF p50/p95 8.1/10.5 ms (629 intervals), cloth update p95 .8 ms, final renderer
90 calls /774092 triangles. Low: 8.3/10.1 ms (618 intervals), cloth update p95
.9 ms, 61 calls /439828 triangles. Raw `carry-head-perf.json`. These are rAF and
CPU update measurements, not GPU timers or a claim about all routes/game FPS.

Final cuff check found the sleeve's 38 mm terminal radius intersecting the
unchanged authored cuff. The final third now tapers continuously to 24 mm;
no cover ring was added. FrontSide normal pass and ordinary side90/±.05 rad
full frames show no cloth triangles protruding through the cuffs. Sixteen
focused head/cloth/real-GLB rig tests passed again, including terminal diameter.
The 144-view matrix and timing above preceded only this final radius adjustment;
its addressed repeat is `head-final-cuff-minus/plus.png`, updated
`head-final-side90.png` and `head-side-front-normals.png`.

Final portal build (including portal TypeScript), platform TypeScript, scoped
ESLint, diff whitespace and asset validator35/23/47/4/32 PASS. Final manifest
SHA256: `7f637ea19b238b32bd187d9bd5c6fc74c43b5b19343d0aa3f1d154343c493139`.

## Entry and slope transient correction

The settled matrix did not cover a real transient defect in 5e92758. A fresh
active/free upper carrier taking the handle while looking 180° back/down exposed
the collar during the first frames: jacket/shoulders used raw lowering .30225 m,
while the eye first damped lowering at 14 and then eyeHeight at 10. At 16.7 ms the
eye had lowered only .00966 m and its orbit was .02081 m. The same mismatch
appeared when an already-held load entered the ramp. Baseline was reproduced
again from exact 5e source and retained under `.qa/art/head-transition-red-5e/`.

Eye, jacket, trousers and shoulder root now share one rendered lowering value.
The independent standing/downed eye-height transition remains, but carry lowering
is subtracted once. Entry orbit and neck translation are complementary: the eye
moves smoothly toward its 10 cm offset while the upper neck/shoulder frame settles
from the opposite side, maintaining the anatomical eye-to-neck offset throughout.
Only the upper jacket deforms; its waistband/pelvis stays fixed. Prone transition
fades the shared lowering with the same prone blend. No collar cap, hidden body,
camera snap, core change or new asset was added.

Targeted proof:
- Two actual-renderer sequences with legal core takeHandle/stepMission and a
  controlled 16.667 ms render clock: 30 frames after take and 30 after entering the
  slope. Synthetic initial layout, not native browser play. Green full frames:
  `.qa/art/head-transition-green/take-00.png`, `take-03.png`, `slope-20.png` and
  the other frames in that directory. The previously exposed collar is closed.
- Exact first 30-frame PalmGrip errors: take max 8.63e−8 m; slope max 8.73e−8 m.
  Both hands retain contact throughout; no separate reach phase is claimed.
  Maximum consecutive camera step: take .06625 m at the first 16.667 ms step;
  slope .04581 m including ordinary world movement, with relative pose step
  .01148 m. These are sampled displacement, not FPS. Full measurements are in
  `.qa/art/head-entry-metrics.json`.
- New regression projects the actual morphed collar through all 60 entry/ramp
  transition frames at yaw 0/90/180 and FOV 65/74, verifies the constant eye/neck
  offset, and complements the existing settled/framing tests.
- 208 tests / 27 files PASS, platform TypeScript and scoped ESLint PASS.
  Addressed steady 0/90/180 low74/high65 repeats are `head-steady-*.png`;
  ordinary high65 is `head-final-ordinary.png`. Release/retake/down were also
  re-recorded in `carry-head-transition-video/` with corresponding full frames.

Root's independent native acceptance is still required. Its services, paused
room and database were untouched. This follow-up changes only renderer pose,
its regression, runtime-source provenance and this report.

Follow-up portal build/TypeScript, platform TypeScript, scoped ESLint, diff and
asset validator35/23/47/4/32 PASS. Manifest SHA256:
`87cdb2cde8867d6c4561de2055df4b17fe545987c42f494137e30ccbc8f957ad`.
