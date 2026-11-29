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
