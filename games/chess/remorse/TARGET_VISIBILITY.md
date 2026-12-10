# Target visibility — 29 November 2026

The 2D tutorial now draws the same persistent dotted direction and arrow as the
existing 3D lesson guide. Quiet destinations use an opaque cream disk with a dark
edge. Captures use a coral perimeter with dark backing, distinct from the selected
piece's square frame; friendly mercy captures retain their dashed pink ring.
Models, lighting, effects, rules, audio and saved positions are unchanged.

Before/after real Chromium frames were personally inspected at 1440×900 and
390×844. The previous 2D guide showed only matching source/target borders; the
capture ring was dark red. The old 3D capture used selection-like corner brackets.
The existing 3D tutorial direction was already clear and is preserved.

`tests/e2e/visibility.spec.ts` decodes actual browser PNGs and measures opaque
marker pixels on both light and dark cells. Occupied-target side regions must
contain capture ink, so selection corners cannot masquerade as a capture ring.
It also holds and plays the real first tutorial action and capture. The 3D case
uses real WebGL at desktop and 390 px; mobile emulation is not a physical-device
playtest. The new capture-perimeter check fails the original `2789d123` renderer.

Run independently with:

```sh
npx playwright test --config games/chess/remorse/playwright.config.ts visibility.spec.ts --project chromium --project mobile-chromium --workers=1
```

The desktop WebGL case renders both sizes; the mobile project runs the 2D and
tutorial checks. No WebGL opt-in variable is needed. Local before/after screenshots
and expected baseline failures remain in the ignored `.qa/visibility/` directory.
