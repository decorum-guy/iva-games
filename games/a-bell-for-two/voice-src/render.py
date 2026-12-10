"""Render optional offline readings from the edited story. See README.md."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
import onnxruntime as ort
from piper.config import PiperConfig, SynthesisConfig
from piper.voice import PiperVoice

ROOT = Path(__file__).resolve().parents[1]
AUDIO = ROOT / "assets" / "voice"
REV = "670c4b326e8dfbdbbe6c14a9c5f56d4bb93dcd05"
MODELS = {
    "ru_RU-denis-medium": ("879bc365cb14d1380e3f5ed6044162ccf54c99f6161871569b7f830aec3ce841", "5891b94580ae739a8cdc5d17591db6800333f85164d13599aca893883d99b9eb"),
    "en_GB-alba-medium": ("1f9da809b6da1ef4190bb5dd6cce4f4af803274539e9cf9e0693085150bac3d7", "ed4b1f015a8aae5eb26d4bdeed7b712c660f5698a0dd954aa6df9c8be60b900b"),
    "en_US-joe-medium": ("abf4b998e34045cbd00eaf050de2de620f81ded6eb8b85a24b022a1c2b3f08d2", "9b91a652090ffa8a49e36569afa9acc8ead2b3a22a950e8e6ca11914f3e85d56"),
}
# Subtle changes in pace suit one reader telling a story. They never gate a page turn.
PACE = {"lida": 0.99, "narrator": 1.02, "dora": 0.97, "ilya": 1.01}
SILENCE = {"lida": 0.145, "narrator": 0.175, "dora": 0.135, "ilya": 0.16}


def resources(cache, name):
    locale, speaker, quality = name.split("-")
    lang = locale.split("_")[0]
    prefix = f"https://huggingface.co/rhasspy/piper-voices/resolve/{REV}/{lang}/{locale}/{speaker}/{quality}/{name}"
    cache.mkdir(parents=True, exist_ok=True)
    for ext, digest in zip((".onnx", ".onnx.json"), MODELS[name], strict=True):
        path = cache / (name + ext)
        if not path.exists():
            with tempfile.NamedTemporaryFile(dir=cache, delete=False) as dest:
                tmp = Path(dest.name)
                try:
                    with urllib.request.urlopen(prefix + ext, timeout=90) as src:
                        shutil.copyfileobj(src, dest)
                except BaseException:
                    tmp.unlink(missing_ok=True)
                    raise
            tmp.replace(path)
        with path.open("rb") as file:
            if hashlib.file_digest(file, "sha256").hexdigest() != digest:
                raise ValueError(f"{path} failed the pinned SHA-256 check")
    return cache / (name + ".onnx")


def load_voice(cache, name, threads):
    model = resources(cache, name)
    conf = PiperConfig.from_dict(json.loads(Path(str(model) + ".json").read_text()))
    options = ort.SessionOptions()
    options.intra_op_num_threads = threads
    options.inter_op_num_threads = 1
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    session = ort.InferenceSession(str(model), sess_options=options, providers=["CPUExecutionProvider"])
    return PiperVoice(session, conf)


# eSpeak's standalone dictionary needs context for these homographs.
# All instances below were checked against this edition of the manuscript.
RU_STRESS = {
    word.replace("́", ""): word for word in (
        "ко́локола уже́ паро́м бе́рега то́рмоза полотна́ голоса́ и́здали ма́стера стои́т"
    ).split()
}
RU_PATTERN = re.compile(r"\b(" + "|".join(RU_STRESS) + r")\b", re.IGNORECASE)


def accent(match):
    word = match.group()
    accented = RU_STRESS[word.lower()]
    return accented.capitalize() if word[0].isupper() else accented


def spoken_text(line):
    text = line["text"]
    if line["lang"] == "ru":
        # Read the name of the lone stamped letter, instead of a stray consonant.
        return RU_PATTERN.sub(accent, text.replace("«Л»", "«эль»"))
    # Spell Ilya in IPA, including the possessive so the final “s” stays voiced.
    text = re.sub(r"\bIlya[’']s\b", "[[ɪljˈɑːz]]", text)
    return re.sub(r"\bIlya\b", "[[ɪljˈɑː]]", text)


def opus_tags(line):
    if line["lang"] == "ru":
        artist = "OHF-Voice Piper / Denis"
        credit = "OHF-Voice voice-datasets (CC0), https://github.com/OHF-Voice/voice-datasets"
    elif line["speaker"] == "ilya":
        artist = "OHF-Voice Piper / Joe"
        credit = "OHF-Voice voice-datasets (CC0), https://github.com/OHF-Voice/voice-datasets"
    else:
        artist = "OHF-Voice Piper / Alba"
        credit = (
            "Alba speech corpus, Cassia Valentini-Botinhao and Junichi Yamagishi (2019), "
            "University of Edinburgh. https://hdl.handle.net/10283/3270 ; "
            "https://creativecommons.org/licenses/by/4.0/"
        )
    return [
        "-metadata", "artist=" + artist,
        "-metadata", "album=A Bell for Two - optional reading",
        "-metadata", "comment=Original game prose synthesized with Piper. " + credit,
    ]


def record(voice, line, dest):
    speaker = line["speaker"]
    cfg = SynthesisConfig(length_scale=PACE[speaker], noise_scale=0.46, noise_w_scale=0.31)
    rate = voice.config.sample_rate
    silence = np.zeros(round(rate * SILENCE[speaker]), dtype=np.int16).tobytes()
    chunks = [chunk.audio_int16_bytes for chunk in voice.synthesize(spoken_text(line), syn_config=cfg)]
    if not chunks:
        raise ValueError(f"No speech generated for {line['key']}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".partial.ogg")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0",
         "-af", "highpass=f=65,loudnorm=I=-18.5:TP=-2.5:LRA=7", "-ar", "24000", "-ac", "1",
         "-c:a", "libopus", "-application", "audio", "-b:a", "30k", "-vbr", "on", "-compression_level", "9",
         "-map_metadata", "-1", *opus_tags(line), str(tmp)],
        input=silence.join(chunks), check=True)
    tmp.replace(dest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path.home() / ".cache/a-bell-for-two/voices")
    parser.add_argument("--limit", type=int, help="Record a prefix for auditioning.")
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--lang", choices=["ru", "en"])
    parser.add_argument("--force", action="store_true", help="Refresh existing clips after a delivery change.")
    args = parser.parse_args()
    lines = json.loads(subprocess.check_output(["node", str(ROOT / "voice-src/lines.mjs")]))
    selected = [line for line in lines if args.lang in (None, line["lang"])]
    voices = {}
    for i, line in enumerate(selected[:args.limit]):
        dest = AUDIO / (line["key"] + ".ogg")
        if dest.exists() and not args.force:
            continue
        model = "ru_RU-denis-medium" if line["lang"] == "ru" else (
            "en_US-joe-medium" if line["speaker"] == "ilya" else "en_GB-alba-medium")
        if model not in voices:
            voices[model] = load_voice(args.models, model, args.threads)
        record(voices[model], line, dest)
        print(f"{i + 1}/{len(selected[:args.limit])}  {line['key']}  {dest.stat().st_size} B", flush=True)
    keys = sorted(line["key"] for line in lines if (AUDIO / (line["key"] + ".ogg")).is_file())
    content = "// Generated by render.py from exported recordings.\nexport const available = new Set([\n"
    content += "".join('  "' + key + '",\n' for key in keys) + "]);\n"
    index = ROOT / "voice-src/available.js"
    index.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    main()
