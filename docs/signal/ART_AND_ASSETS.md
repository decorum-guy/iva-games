# SIGNAL: command table and asset provenance

## Direction

A quiet naval command table, with ceramic ivory and deep-blue figures, brass inlays and a signal crown on the king. The chessboard is the central object, with a narrow command panel rather than a dashboard. Palette: ink `#19394c`, sea blue `#51778a`, ivory `#ede4cc`, brushed brass `#bb995e`, pale signal `#96dde5`, mist `#dce4e5`. Avenir Next / Trebuchet system typography keeps text readable without network font dependencies.

The six original roles follow a saved ImageGen composition. Both armies are modelled in Blender. The knight has an arched neck, an enamel eye and a folded brass mane. The rook has a riveted porthole and six ceramic merlons. Two glazed shutters surround the bishop's recessed lamp shade. A seven-point brass compass rose crowns the queen. The king's ivory cross sits inside an open signal arc. A complete cyan ring in each heel marks connection to the king. Two separated arcs mark a disconnected unit. Both states remain visible on the 2D board. [Source plate, editable models and comparison](../../games/chess/signal/README.md).

The playing surface is 0.085 cells above the world origin. Every figure is seated directly on it in the dimensions exported from Blender, and travels in a 330 ms arc when its square changes. Selection leaves the sculpture planted. The camera, movement and player actions request renders on demand. Aware of GPU dimensions and pixel budget, the canvas retains its density after a selection or move. For the tested screens, 1×/2×/3× displays use 2×/3×/4.5× drawing buffers. While loading, a square interactive 2D board fills the available height or width. The screen reader labels, command links, room protocol and legal moves use the shared rules engine.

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
