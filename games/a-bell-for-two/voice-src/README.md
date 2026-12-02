# A Bell for Two · optional reading

The player can listen to the localized text of the page on screen. Every shipped file is a local, mono Opus recording synthesized from the game's original manuscript. The game makes no runtime speech-service requests, downloads no voice weights and asks for no microphone. The cast is deliberately styled as an audiobook. The Russian edition has one reader. In the English edition a second reader takes Ilya's lines. The Russian pronunciation pass marks context-sensitive stresses, and the English text supplies Ilya's name phonetically.

## Credits and licensing

| Reader | Speech source |
| --- | --- |
| Russian · Denis | OHF-Voice recording corpus, CC0. The model was fine-tuned from the CC0 Flemish RDH base. [Dataset](https://github.com/OHF-Voice/voice-datasets) · [model card](https://huggingface.co/rhasspy/piper-voices/blob/670c4b326e8dfbdbbe6c14a9c5f56d4bb93dcd05/ru/ru_RU/denis/medium/MODEL_CARD) |
| English narration, Lida and Dora · Alba | *Alba speech corpus*, Cassia Valentini-Botinhao and Junichi Yamagishi, University of Edinburgh, 2019. CC BY 4.0. Piper's card identifies the Hi-Fi TTS reader 92 base. [Alba corpus](https://hdl.handle.net/10283/3270) · [license](https://creativecommons.org/licenses/by/4.0/) · [base corpus](https://www.openslr.org/109/) · [model card](https://huggingface.co/rhasspy/piper-voices/blob/670c4b326e8dfbdbbe6c14a9c5f56d4bb93dcd05/en/en_GB/alba/medium/MODEL_CARD) |
| English · Ilya · Joe | OHF-Voice recording corpus, CC0. The model was fine-tuned from the CC0 Flemish RDH base. [Dataset](https://github.com/OHF-Voice/voice-datasets) · [model card](https://huggingface.co/rhasspy/piper-voices/blob/670c4b326e8dfbdbbe6c14a9c5f56d4bb93dcd05/en/en_US/joe/medium/MODEL_CARD) |

The [model collection](https://huggingface.co/rhasspy/piper-voices/blob/670c4b326e8dfbdbbe6c14a9c5f56d4bb93dcd05/README.md) declares MIT. The render script pins this revision and verifies the SHA-256 of each ONNX model and its companion configuration. Only performances of the original game text are distributed. Individual files carry their source attribution in Opus comments, including in the portable edition. No contributor endorsement is implied.

## Export

Use Node.js, Python 3.12 and FFmpeg with libopus. The offline render tool is [OHF-Voice Piper](https://github.com/OHF-Voice/piper1-gpl), GPL-3.0. The browser build contains only the audio. From the game directory:

```sh
python3 -m venv .venv-voice
.venv-voice/bin/pip install piper-tts==1.8.0 onnxruntime==1.32.0
.venv-voice/bin/python voice-src/render.py --limit 2
.venv-voice/bin/python voice-src/render.py
```

The first command to the renderer fetches missing models into the user's cache. Use `--models DIRECTORY` to select another cache, `--lang ru` or `--lang en` for one locale and `--force` when changing the performance settings. The command enumerates the real journal entry, crossing and ending combinations through `manuscript.js` and deduplicates identical pages within each language. An edited line receives a new asset key. Re-render after editing the manuscript. Identify retired files by comparing their basename against the generated `available.js` before deleting them.

Source audio is synthesized at 22,050 Hz. Exports high-pass at 65 Hz, target −18.5 LUFS and limit true peaks to −2.5 dBTP before encoding as 24 kHz mono, variable-bitrate Opus at a nominal 30 kbit/s. Different voices and pages retain their natural pace. There are no timers on manual page turns.

## Browser verification

Run `node voice-src/verify.mjs` after installing the repository’s Playwright Chromium, or set `CHROMIUM_PATH` to a system Chromium executable. It resolves every actual page through the game’s lookup, decodes the Opus data through the browser, checks the channel count, peak and RMS, checks embedded attribution and reports the decoded duration of each branch.

For the playtest export Chromium 156.0.8078.79 decoded all 136 recordings. Every new campaign includes 50 pages. The timings are sums of the decoded story audio, excluding the player’s tactical moves, choices and page turns.

| Ledger · crossing · ending | Russian reading | English reading |
| --- | ---: | ---: |
| Count · cloth · relay | 22:54.535 | 21:32.778 |
| Count · cloth · strike | 22:50.148 | 21:27.975 |
| Count · pole · relay | 23:09.681 | 21:45.288 |
| Count · pole · strike | 23:02.541 | 21:42.054 |
| Depth · cloth · relay | 23:02.170 | 21:30.978 |
| Depth · cloth · strike | 22:57.783 | 21:26.175 |
| Depth · pole · relay | 23:17.316 | 21:43.488 |
| Depth · pole · strike | 23:10.176 | 21:40.254 |

A second agent compared the opening page in Russian with the original Denis delivery, a slower Denis export and a Dmitri export. Whisper small transcribed the current cut most faithfully, including Ilya’s name and the final words about the rope. Its transcript still stumbled over the cluster in “с днища”. A spoken-audio Gemma reviewer correctly repeated the passage from “sound the all-clear” through the clapper in English, but its Russian reply did not correspond to the clip. This evidence covers synthetic speech and machine listening. Human assessment of diction, accents, and fatigue over the full route remains open.
