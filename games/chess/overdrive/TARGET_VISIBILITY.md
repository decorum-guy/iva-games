# Target visibility — 29 November 2026

Quiet destinations now use opaque cream/dark disks. Captures use coral perimeter
rings, and non-capturing abilities use cyan perimeter rings. These remain visible
around occupied models, including friendly Rotation targets. A selected piece has
a square frame. The quick tutorial keeps a bordered destination arrow visible
before the required mode is chosen. Scripted lessons show only their accepted
destination, so a rejected alternative such as e3 does not look actionable.

Marker meaning comes from the selected legal commands: Sweep/Ram displace,
Rotation/Cover exchange, and Raid/Battery capture. A shared destination retains a
capture option even when activation offers a displacement there too; the existing
choice dialog still chooses the command. Tutorial marks describe its exact expected
action. Core rules, models, lighting, move effects, audio and saves are unchanged.

Before/after real Chromium frames were personally inspected at 1440×900 and
390×844. The previous 3D renderer's small orange dot disappeared beneath occupied
models; the previous 2D capture dot painted over the victim. The original
`2789d123` renderer fails the new actual-PNG marker coverage check.

`tests/e2e/visibility.spec.ts` measures rendered marker pixels and occupied-target
side regions on both cell colours, with explicit cyan channel separation so white
friendly models cannot satisfy the ability-marker check. It plays real tutorial
actions and a Rotation. Real WebGL checks both viewport sizes with normal capture
and friendly ability fixtures. These are automated clients and emulated viewports.
`tests/unit/boardMarkers.test.ts` compares classification with real core events in
current/legacy teaching positions, en passant and mixed activation choices.

```sh
npx playwright test --config games/chess/overdrive/playwright.config.ts visibility.spec.ts --project desktop-chromium --project mobile-chromium --workers=1
```

The desktop WebGL case renders both sizes; the mobile project runs the 2D and
tutorial checks. No WebGL opt-in variable is needed. Local screenshots and expected
baseline failures remain in the ignored `.qa/visibility/` directory.
