"""Send PCM to a local audio-input model without revealing filenames or score metadata.
    python3 listen.py --seconds 240 intro.mp3 choice.mp3
Saves verbatim responses, PCM hashes and time ranges for repeat inspection.
"""

import argparse
import base64
import hashlib
import io
import json
import subprocess
import time
import urllib.request
import wave
from pathlib import Path

ENDPOINT = "http://127.0.0.1:4892/v1/chat/completions"
PROMPT = (
    "You are listening blind to a clip from a wordless game's score or an in-game recording. "
    "Describe the most audible elementary sound or musical gesture and whether it changes as the clip runs. "
    "Are there any moments of tiring repetition, masking of a distinct short game cue, or loss of character? "
    "Name a concrete audible moment in elapsed seconds if there is one. Differentiate your uncertainty about timbre or event type. "
    "If no problem is apparent in this excerpt, say so. Reply in 50 words or fewer."
)


def answer(data, prompt, endpoint, model):
    request = {
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "input_audio",
                        "input_audio": {"data": base64.b64encode(data).decode(), "format": "wav"},
                    },
                    {"type": "text", "text": prompt},
                ],
            }
        ],
        "cache_prompt": False,
        "temperature": 0.32,
        "seed": 6283,
        "max_tokens": 200,
        "chat_template_kwargs": {"enable_thinking": False},
    }
    req = urllib.request.Request(
        endpoint, data=json.dumps(request).encode(), headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=1000) as response:
            return json.load(response)["choices"][0]["message"]["content"]
    except urllib.error.HTTPError as ex:
        print("HTTP", ex.code, ex.read()[:512], flush=True)
        raise


def mono(path):
    return subprocess.check_output(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(path),
            "-vn",
            "-ar",
            "16000",
            "-ac",
            "1",
            "-f",
            "s16le",
            "-",
        ]
    )


def wav(pcm):
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setparams((1, 2, 16000, 0, "NONE", ""))
        w.writeframes(pcm)
    return b.getvalue()


def inspect(path, options):
    pcm = mono(path)
    whole = hashlib.sha256(pcm).hexdigest()
    options.out.mkdir(parents=True, exist_ok=True)
    step = options.seconds * 32_000
    review_key = hashlib.sha256((options.reviewer + options.prompt).encode()).hexdigest()[:8]
    for start in range(0, len(pcm), step):
        seg = pcm[start : start + step]
        h = hashlib.sha256(seg).hexdigest()
        json_path = options.out / f"{path.stem}-{start // 32000}-{h[:8]}-{review_key}.json"
        if json_path.exists():
            continue
        tic = time.monotonic()
        response = answer(wav(seg), options.prompt, options.endpoint, options.model)
        row = {
            "source": path.name,
            "source_pcm_sha256": whole,
            "start": start / 32000,
            "end": (start + len(seg)) / 32000,
            "segment_pcm_sha256": h,
            "prompt": options.prompt,
            "reviewer": options.reviewer,
            "response": response,
            "runtime_seconds": round(time.monotonic() - tic, 2),
        }
        json_path.write_text(json.dumps(row, ensure_ascii=False, indent=2))
        print(json.dumps(row, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("paths", nargs="+", type=Path)
    p.add_argument("--prompt", default=PROMPT)
    p.add_argument(
        "--seconds",
        type=int,
        default=28,
        help="PCM segment duration. Use 240 for a complete album track.",
    )
    p.add_argument("--endpoint", default=ENDPOINT)
    p.add_argument("--model", default="ear", help="Alias served by the local llama.cpp process.")
    p.add_argument("--reviewer", default="Qwen2.5-Omni-7B-Q4_K_M / mmproj-Q8_0 / llama.cpp b12924")
    p.add_argument("--out", type=Path, default=Path(".qa/listening"))
    o = p.parse_args()
    if o.seconds <= 0:
        p.error("Segment duration must be positive.")
    for path in o.paths:
        inspect(path, o)
