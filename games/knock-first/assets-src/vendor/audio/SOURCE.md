# Licensed sound sources, selected 29 November 2026

The owner's gameplay review rejected the original synthesized sound bank. This directory preserves the selected original source files, their exact hashes and their upstream pack notices. Whole downloaded archives, model weights and machine-analysis logs remain in ignored QA storage.

- Kenney: [Impact Sounds](https://kenney.nl/assets/impact-sounds), [RPG Audio](https://kenney.nl/assets/rpg-audio), [Interface Sounds](https://kenney.nl/assets/interface-sounds). The supplied `License.txt` files identify Creative Commons Zero and explicitly permit personal, educational and commercial use. Their texts are preserved alongside selected files.
- rubberduck: [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2), author page identifies CC0. The original archive SHA is in `sources.json`.
- Peludo: [Water Splash and sand footsteps](https://opengameart.org/content/water-splash-and-sand-footsteps), author page identifies CC0; the selected splash supplements the shallow-water footfalls.
- mujtaba-io: [Aggressive NPC sounds](https://opengameart.org/content/aggressive-npc-sounds-hey-i-will-kill-you), author's own recording and explicit CC0 dedication. Only the short attention call `hey_aggressive_mujtaba.wav` is used. The threatening sentence is not imported.

`sources.json` is the exact selected-file inventory. `prepare_foley.py` validates these bytes before rebuilding 47 mono PCM WAVs offline. It retains source metadata and per-event purpose in the public audio manifest and ships a small `credits.json`.

Upstream license notices retain their wording; line endings and trailing whitespace are normalized for the repository.

The bank contains prepared licensed effects, including natural foley and mechanical ambience. It is not described as wholly original Iva Games synthesis. Measurements, successful decoding and classifier scores do not establish pleasant timbre or substitute for playback assessment in the game. The coordinator's current tool explicitly omits audio input. An attempted local Qwen2-Audio conversion misidentified unrelated short foley as speech; those descriptions were rejected and are not acceptance evidence.
