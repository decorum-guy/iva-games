# SIGNAL: command table and asset provenance

## Direction

A quiet naval command table, with ceramic ivory and deep-blue figures, brass inlays and a signal crown on the king. The chessboard is the central object, with a narrow command panel rather than a dashboard. Palette: ink `#19394c`, sea blue `#51778a`, ivory `#ede4cc`, brushed brass `#bb995e`, pale signal `#96dde5`, mist `#dce4e5`. Avenir Next / Trebuchet system typography keeps text readable without network font dependencies.

Each model has a turned body and recognizable crown; the knight is a beveled extruded profile with eyes and a brass mane, the bishop a slotted ceramic cap, the rook a six-merlon tower, the queen a seven-point crown. The king's cross sits inside an open antenna arc. Models are original project code in `games/chess/signal/src/ui/Board3D.tsx`; there are no externally downloaded model files. Ceramic, metal and recessed base materials belong to each actual figure. Connected bases have a complete blue ring; disconnected bases have a broken brass ring, so status does not rely solely on color.

After actual Chromium frames were inspected, the knight profile was rotated to show its silhouette, lighting was lowered to retain ivory detail, coordinate engravings were added, and initial 3D warmup gained a live 2D placeholder. A piece travels in a 330 ms arc when its square changes. Selection highlights the square and its links while the model stays planted. Board flips and reduced-motion moves set the new position immediately. The scene renders continuously with antialiasing at the display pixel ratio, capped at 2×. Selected links show local neighbors and a route to the king rather than all edges. Opponent figures can also be inspected. Board flip moves both player identities and counters with their armies.

## Sound

Real source: [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds), distributed by Kenney, version 1.0 dated 11 February 2020. Downloaded from [the OpenGameArt mirror](https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip). The archive's `License.txt` explicitly grants Creative Commons Zero and is included next to shipped WAVs. Eight original OGGs are decoded, high-pass filtered, gain-adjusted and shortened to at most 480 ms by `scripts/prepare-audio.py`.

| Event | Source file |
| --- | --- |
| Move | drop_001.ogg |
| Capture | glass_004.ogg |
| Connection | confirmation_001.ogg |
| Disconnection | glitch_001.ogg |
| Check | question_002.ogg |
| Result | confirmation_004.ogg |
| Promotion | glass_006.ogg |
| Selection | click_002.ogg |

Source and output SHA-256, duration, peak and clipping measurements are in the production manifest. All eight output WAVs have zero clipped samples. Cues were selected by descriptive title, as authorized by the owner. No actual listening or human timbre acceptance is claimed. No existing game's accepted audio files were changed or sampled.
