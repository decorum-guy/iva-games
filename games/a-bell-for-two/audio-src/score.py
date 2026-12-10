"""A Bell for Two. Original score, instrument models, effects and editable MIDI.

Run python3 audio-src/score.py [--only intro|choice|boss|finale|effects|sketches].
Requires NumPy, SciPy and FFmpeg with libmp3lame. No samples or SoundFont used.
All times in the score are quarter-note beats. MIDI contains the performance before
room simulation. The same note events drive the instrument models below.
"""

import argparse
import math
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "assets" / "audio"
RATE = 32000
# The pitches below are in scientific pitch notation. Flats use b.
PITCH = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def pitch(name):
    n = 12 * (int(name[-1]) + 1) + PITCH[name[0]]
    return n + name.count("#") - name.count("b")


# Three small calls carry through every piece: D-A-F, one pickup, one long reply.
# Each cell is a four-beat bar. A dash is a rest. Zero means use the parallel major/minor spelling.
# fmt: off
M = {
    'call': 'D4:1.5 A4:.5 F4:2', 'lift': 'F4:.75 G4:.25 A4:2 -:1',
    'reed': 'C5:.75 Bb4:.25 A4:1 G4:1.5 E4:.5', 'land': 'F4:2.5 E4:.5 D4:1',
    'lower': 'A3:1.5 E4:.5 C4:2', 'rope': 'D4:.75 E4:.25 F4:1 A4:.5 G4:1.5',
    'open': 'A4:2 D5:1.5 C5:.5', 'fall': 'Bb4:1 A4:1 F4:1 E4:1',
    'hold': 'D4:3 -:1', 'none': '-:4', 'single': '-:2 A3:1.5 -:.5',
    'breath': 'F4:1 -:1.5 A4:.5 G4:1', 'ebb': 'G4:1.5 D4:.5 E4:2',
    'mother': 'C4:1.5 G4:.5 E4:2', 'lean': 'Bb3:1.5 F4:.5 D4:2',
    'dark': 'D4:.75 Eb4:.25 A3:1.5 C4:.5 D4:1', 'turn': 'F4:.75 Eb4:.25 D4:.5 A3:1.5 C4:1',
    'neck': 'A4:.5 Bb4:.5 A4:1 Eb4:.75 D4:1.25', 'break': 'D5:.75 A4:.25 F4:1 -:.5 Eb4:.5 D4:1',
    'wide': 'D4:1.5 A4:.5 F#4:2', 'sun': 'G4:1 A4:1 B4:1.5 A4:.5',
    'high': 'F#4:.5 G4:.5 A4:1 D5:2', 'hand': 'B4:1.5 A4:.5 G4:1 F#4:1',
    'end': 'A3:.5 -:.5 D4:3', 'near': 'D4:1 E4:1 F#4:2', 'far': 'D5:1.5 A4:.5 F#4:2'
}
CHORD = {
    'd': (38, 50, 53, 57, 64), 'dm9': (38, 48, 53, 57, 64), 'a': (33, 48, 52, 57, 62),
    'Bb': (34, 50, 53, 57, 60), 'g': (31, 46, 53, 55, 62), 'F': (41, 48, 53, 57, 64),
    'C': (36, 48, 52, 55, 62), 'As': (33, 49, 52, 55, 58), 'Eb': (39, 46, 51, 55, 60),
    'D': (38, 50, 54, 57, 64), 'G': (31, 50, 55, 59, 62), 'bm': (35, 50, 54, 59, 61),
    'A': (33, 49, 52, 57, 62), 'e': (40, 50, 55, 59, 64), 'ped': (38, 45, 50, 51, 57)
}
# Harmony / melody / ensemble direction. Eight bars to each line except codas.
PIECES = {
    'intro': (77, [
        ('d d Bb F g a Bb As', 'none single call lift lean breath ebb single', 'lantern'),
        ('dm9 F Bb a g C Bb As', 'call rope open fall lean mother rope lift', 'walk'),
        ('Bb F g d Eb Bb a As', 'lean reed ebb land breath lift lower none', 'mist'),
        ('d F Bb g a As d d', 'call lift lean ebb lower rope land hold', 'shore')]),
    'choice': (65, [
        ('g g Bb F g Eb a As', 'none ebb lean single breath none lower single', 'mist'),
        ('d Bb F C g Bb a As', 'call lean lift mother ebb lean lower none', 'ask'),
        ('Bb g F a Eb g Bb As', 'open ebb rope lower breath ebb fall single', 'answer'),
        ('d Bb g a F As d d', 'call lean rope lower lift single land hold', 'shore')]),
    'boss': (90, [
        ('ped ped Eb ped g Eb a As', 'none dark none turn lean dark lower neck', 'frost'),
        ('d Eb g As Bb Eb a As', 'call dark ebb turn lean break lower single', 'ratchet'),
        ('ped ped Eb As g Eb a As', 'dark turn neck break dark turn lower none', 'bridge'),
        ('d Eb g As Bb Eb a As', 'break neck dark turn open break neck turn', 'cleave'),
        ('d g Eb As Bb g a As', 'call turn neck break lean ebb dark neck', 'surge'),
        ('d Eb g As d d', 'call turn breath none land hold', 'splinter')]),
    'finale': (75, [
        ('d d Bb a g a Bb As', 'single none call lower lean none ebb single', 'bank'),
        ('D G bm A G e A A', 'wide sun high hand near sun high single', 'across'),
        ('bm G D A G bm e A', 'far hand wide near sun high hand none', 'answer'),
        ('D G bm A G A D D', 'wide sun near single far hand near end', 'home')]),
}
# fmt: on
TITLE = {
    "intro": "The last window",
    "choice": "The weight of a name",
    "boss": "Under the ice",
    "finale": "The other shore",
}
INSTR = ["gut", "bow", "reed", "metal", "bass", "wood", "rim"]
GM = [24, 42, 71, 10, 43, 115, 117]
PAN = [-0.34, 0.08, 0.28, -0.38, -0.06, 0.40, 0.34]


def phrase(title):
    return [
        (None if note == "-" else pitch(note), float(length))
        for token in M[title].split()
        for note, length in [token.split(":")]
    ]


def score(name):
    bpm, sections = PIECES[name]
    rng = np.random.default_rng(815 + sum(map(ord, name)))
    events = []

    def add(voice, bar, beat, note, length, velocity):
        when = max(
            0, 4 * bar + beat + (0 if voice in ("wood", "rim") else rng.uniform(-0.017, 0.017))
        )
        events.append((when, voice, note, length, min(1.0, velocity * rng.uniform(0.91, 1.05))))

    bar = 0
    for chords, cells, style in sections:
        for local, (chord, cell) in enumerate(zip(chords.split(), cells.split(), strict=True)):
            h = CHORD[chord]
            notes = phrase(cell)
            assert math.isclose(sum(t for _, t in notes), 4)
            quiet = style in ("mist", "bank", "shore", "home", "lantern", "ask")
            last = local == len(cells.split()) - 1 and (chords, cells, style) == sections[-1]
            # Bass viol breathes between bows; absence on odd bars opens the mist.
            if not (style in ("mist", "bank") and local % 2):
                add("bass", bar, 0.01, h[0], 3.65 if quiet else 2.45, 0.48 if quiet else 0.59)
            if style in ("walk", "across", "answer", "cleave", "surge") and local % 2 == 0:
                add("bass", bar, 2.95, h[0] + 7, 0.76, 0.33)
            # Broken inner voices on gut strings; suspensions carry through the rests.
            pulses = {
                "mist": [(0.07, 1), (2.35, 3)],
                "bank": [(0.09, 2)],
                "lantern": [(0.1, 1), (2.05, 2), (3.1, 3)],
                "ask": [(0.08, 1), (1.6, 3), (3.07, 2)],
                "shore": [(0.08, 1), (1.53, 2), (3.04, 3)],
                "home": [(0.10, 1), (2.10, 3)],
                "frost": [(0.1, 1), (2.58, 2)],
                "splinter": [(0.12, 1), (2.52, 2)],
            }.get(style, [(0.06, 1), (0.78, 2), (1.59, 3), (2.1, 2), (3.06, 4)])
            if not last:
                for j, (at, idx) in enumerate(pulses):
                    if (style == "bank" and local == 1) or (style == "bridge" and local > 5):
                        continue
                    add(
                        "gut",
                        bar,
                        at,
                        h[idx] + (12 if style == "across" and j == 2 else 0),
                        1.2,
                        0.35 if quiet else 0.42,
                    )
            # Shared answer changes hands on opposite banks; in the tower it is a single reed.
            voice = {
                "mist": "bow",
                "bank": "gut",
                "shore": "reed",
                "lantern": "gut",
                "ask": "bow",
                "frost": "bow",
                "ratchet": "bow",
                "bridge": "reed",
                "cleave": "reed",
                "splinter": "bow",
                "home": "gut",
            }.get(style, "reed")
            if style in ("across", "answer"):
                voice = "reed" if local % 2 == 0 else "bow"
            beat = 0
            for note, length in notes:
                if note is not None:
                    add(
                        voice,
                        bar,
                        beat,
                        note,
                        length * (0.88 if length < 1 else 0.95),
                        0.89 if voice == "gut" else 0.71,
                    )
                    if style in ("cleave", "surge") and beat == 0 and local % 2 == 0:
                        add("bow", bar, beat + 0.035, note - 12, length * 0.91, 0.42)
                beat += length
            if style in ("walk", "across", "answer", "surge") and local % 2 == 1:
                add(
                    "bow" if voice != "bow" else "reed",
                    bar,
                    1.75,
                    h[2] + (12 if style == "across" else 0),
                    1.84,
                    0.32,
                )
            # The diegetic signal always has three differently spaced metallic strikes.
            # Its silhouette appears rarely in the score to leave space for the actual command.
            if (local in (0, 4) and style in ("lantern", "bank", "frost")) or (
                local == 0 and style in ("ask", "across", "home")
            ):
                for beat, interval, vel in [
                    (0, 0, 0.26),
                    (1.48, 7, 0.21),
                    (2.02, 3 if name != "finale" else 4, 0.24),
                ]:
                    add("metal", bar, beat, h[1] + interval + 12, 1.8, vel)
            # The boss breaks the 4/4 bar into a 3+3+2 tread; the last section sheds its pulse.
            if style in ("frost", "ratchet", "bridge", "cleave", "surge"):
                hits = (
                    [(0, 0.5), (2.5, 0.32)]
                    if style == "frost"
                    else [(0, 0.75), (1.5, 0.49), (3, 0.58)]
                )
                if style == "bridge" and local > 5:
                    hits = [(0, 0.55)] if local == 6 else []
                for beat, vel in hits:
                    add("wood", bar, beat, h[0], 0.36, vel)
                if style in ("cleave", "surge"):
                    for beat in (0.8, 2.35, 3.54):
                        add("rim", bar, beat, 62 + (local % 3), 0.19, 0.33)
            if last:
                add("gut", bar, 0.02, h[1], 3.2, 0.5)
                add("gut", bar, 0.1, h[3], 3, 0.33)
            bar += 1
    return bpm, bar * 4, sorted(events)


def make_voice(voice, note, dur, rng):
    f = 440 * 2 ** ((note - 69) / 12)
    tail = {"gut": 0.36, "metal": 1.48, "wood": 0.12, "rim": 0.1}.get(voice, 0.19)
    t = np.arange(int((dur + tail) * RATE), dtype=float) / RATE
    release = np.exp(-np.maximum(t - dur, 0) / (tail / 5.5))
    phase0 = rng.random() * 2 * np.pi
    if voice in ("bow", "bass", "reed"):
        bass = voice == "bass"
        reed = voice == "reed"
        attack = 0.07 if reed else (0.13 if bass else 0.105)
        air = signal.sosfilt(
            signal.butter(2, [900, 4400], btype="bandpass", fs=RATE, output="sos"),
            rng.normal(0, 1, len(t)),
        )
        # Slow bow-pressure and vibrato ramps. A small off-pitch attack catches the string.
        cents = (1.9 if reed else 4.7) * np.sin(
            2 * np.pi * (4.6 + rng.uniform(-0.26, 0.26)) * t + phase0
        ) * (1 - np.exp(-t / 0.23)) - 4.5 * np.exp(-t / 0.045)
        phi = 2 * np.pi * np.cumsum(f * 2 ** (cents / 1200)) / RATE
        out = np.zeros(t.shape)
        opening = 1 - np.exp(-t / attack)
        for k in range(1, min(24, int(8800 / f)) + 1):
            hz = f * k
            if reed:
                strength = (
                    (1 if k % 2 else 0.25)
                    * (1 + 0.45 * np.exp(-(((hz - 1700) / 550) ** 2)))
                    / k**1.25
                )
            else:
                body = (
                    0.54
                    + 0.76 * np.exp(-(((hz - 530) / 270) ** 2))
                    + 0.32 * np.exp(-(((hz - 1280) / 440) ** 2))
                )
                strength = body * (0.74 + 0.26 * np.sin(0.81 * k) ** 2) / k**1.22
            out += (
                strength
                * np.sin(k * phi + phase0 * 0.19 * k)
                * (0.75 + 0.25 * opening if k > 2 else 1.0)
            )
        vibr = 0.94 + 0.055 * np.sin(t * 2 * np.pi * 1.35 + phase0)
        return (0.36 * out + (0.012 if reed else 0.017) * air) * opening * release * vibr
    if voice == "gut":
        # Dispersive, double-course pluck with a bridge position and warm soundboard.
        out = np.zeros(t.shape)
        for k in range(1, min(19, int(8800 / f)) + 1):
            a = np.sin(np.pi * k * 0.223) / k**1.24
            phi = 2 * np.pi * f * k * (1 + 0.000018 * k * k) * t
            out += (
                a
                * np.exp(-t * (1 + 0.32 * k))
                * (np.sin(phi) + 0.36 * np.sin(phi * 1.00086 + 0.07 * k))
            )
        return 0.44 * out * (1 - np.exp(-t / 0.0033)) * release
    if voice == "metal":
        out = np.zeros(t.shape)
        for ratio, a, decay in [
            (1, 0.56, 1.3),
            (2.01, 0.26, 0.88),
            (2.41, 0.2, 0.65),
            (3, 0.16, 0.54),
            (4.17, 0.085, 0.29),
            (5.43, 0.05, 0.17),
        ]:
            out += a * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t / decay)
        return 0.52 * out * (1 - np.exp(-t / 0.003)) * release
    if voice in ("wood", "rim"):
        base = f * 1.4 if voice == "wood" else f * 2.9
        body = (
            0.7
            * np.sin(2 * np.pi * (base * t + base * 0.032 * (1 - np.exp(-t / 0.025))))
            * np.exp(-t / (0.115 if voice == "wood" else 0.053))
        )
        knock = 0.24 * np.sin(2 * np.pi * base * 2.73 * t) * np.exp(-t / 0.032)
        grit = rng.normal(0, 0.12, t.shape) * np.exp(-t / 0.014)
        return (body + knock + grit) * (1 - np.exp(-t / 0.0013)) * release


def room(dry):
    # Early wall returns, then a short, dark late field, independent between channels.
    wet = dry.copy()
    for delay, gain, cross in [
        (0.028, 0.12, False),
        (0.049, 0.095, True),
        (0.088, 0.064, False),
        (0.131, 0.045, True),
        (0.21, 0.024, True),
    ]:
        d = round(delay * RATE)
        wet[d:] += gain * (dry[:-d, ::-1] if cross else dry[:-d])
    rng = np.random.default_rng(662)
    n = int(0.88 * RATE)
    t = np.arange(n) / RATE
    for ch in range(2):
        ir = signal.sosfilt(
            signal.butter(2, 3400, fs=RATE, output="sos"), rng.normal(0, 0.009, n)
        ) * np.exp(-t / 0.15)
        ir[: round(0.029 * RATE)] = 0
        wet[:, ch] += 0.39 * signal.oaconvolve(dry[:, ch], ir, mode="full")[: len(dry)]
    return wet


def save_audio(path, mix, peak=0.74):
    path.parent.mkdir(parents=True, exist_ok=True)
    amp = np.max(np.abs(mix))
    mix = mix * (peak / max(0.001, amp))
    mix[: round(0.004 * RATE)] *= np.linspace(0, 1, round(0.004 * RATE)).reshape(
        (-1,) + (1,) * (mix.ndim - 1)
    )
    mix[-round(0.03 * RATE) :] *= np.linspace(1, 0, round(0.03 * RATE)).reshape(
        (-1,) + (1,) * (mix.ndim - 1)
    )
    pcm = np.around(np.clip(mix, -0.999, 0.999) * 32767).astype("<i2")
    if path.suffix == ".wav":
        wavfile.write(path, RATE, pcm)
        return
    with tempfile.TemporaryDirectory() as temp:
        wav = Path(temp) / "performance.wav"
        wavfile.write(wav, RATE, pcm)
        subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(wav),
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "112k",
                "-metadata",
                "artist=Iva Games",
                "-metadata",
                "album=A Bell for Two",
                "-metadata",
                "title=" + TITLE.get(path.stem, path.stem),
                str(path),
            ],
            check=True,
        )


def render(name, bpm, beats, events, path):
    rng = np.random.default_rng(904)
    spb = 60 / bpm
    mix = np.zeros((round((beats * spb + 2.6) * RATE), 2), dtype=np.float32)
    for at, v, note, length, volume in events:
        if note < 0:
            continue
        voice = make_voice(v, note, length * spb, rng)
        pan = PAN[INSTR.index(v)] + rng.uniform(-0.035, 0.035)
        i = round(at * spb * RATE)
        end = min(len(mix), i + len(voice))
        channel = np.array([np.sqrt(0.5 - 0.5 * pan), np.sqrt(0.5 + 0.5 * pan)])
        mix[i:end] += volume * voice[: end - i, None] * channel
    mix = room(mix)
    mix = signal.sosfilt(signal.butter(2, 38, fs=RATE, btype="high", output="sos"), mix, axis=0)
    # Same listening distance across the album; the choice leaves room for cloth and breath.
    peak = {"choice": 0.55, "boss": 0.68, "finale": 0.71}.get(name, 0.78)
    save_audio(path, mix, peak)
    print(name, f"{len(mix) / RATE:.2f} seconds", len(events), "notes", flush=True)


def variable(value):
    data = [value & 127]
    value >>= 7
    while value:
        data.insert(0, (value & 127) | 128)
        value >>= 7
    return bytes(data)


def midi(name, bpm, events):
    # Standard MIDI format 1, each instrument on its own track, 480 PPQ.
    tempo = round(60_000_000 / bpm).to_bytes(3, "big")
    conductor = b"\x00\xff\x51\x03" + tempo + b"\x00\xff\x58\x04\x04\x02\x18\x08\x00\xff\x2f\x00"
    tracks = [conductor]
    for ch, voice in enumerate(INSTR):
        ev = []
        for when, v, note, length, vel in events:
            if v != voice:
                continue
            start = round(when * 480)
            end = start + round(length * 480)
            ev.extend(
                [
                    (start, bytes([0x90 | ch, note, max(1, round(vel * 114))])),
                    (end, bytes([0x80 | ch, note, 0])),
                ]
            )
        track = bytearray(
            b"\x00\xff\x03" + bytes([len(voice)]) + voice.encode() + bytes([0, 0xC0 | ch, GM[ch]])
        )
        prev = 0
        for time, msg in sorted(ev):
            track += variable(time - prev) + msg
            prev = time
        tracks.append(track + b"\x00\xff\x2f\x00")
    data = (
        b"MThd"
        + struct.pack(">IHHH", 6, 1, len(tracks), 480)
        + b"".join(b"MTrk" + struct.pack(">I", len(t)) + t for t in tracks)
    )
    (ROOT / f"{name}.mid").write_bytes(data)


def sketches():
    for label, mel in [("A-toll", "call lift lean hold"), ("B-ratchet", "dark turn dark hold")]:
        events = []
        for bar, key in enumerate(mel.split()):
            beat = 0
            for note, duration in phrase(key):
                if note is not None:
                    events.append((4 * bar + beat, "gut", note, duration * 0.91, 0.68))
                beat += duration
            events.append((4 * bar, "bass", 38 if bar in (0, 3) else 34, 2.8, 0.4))
        render(label, 80, 16, events, ROOT / "sketches" / f"{label}.mp3")


def effects():
    for variant in range(3):
        rng = np.random.default_rng(193 + variant)
        for name in ["wood", "cloth", "metal", "step", "command", "hit", "signal"]:
            length = {
                "wood": 0.32,
                "cloth": 0.49,
                "metal": 0.61,
                "step": 0.37,
                "command": 0.24,
                "hit": 0.48,
                "signal": 1.30,
            }[name]
            t = np.arange(round(RATE * length)) / RATE
            noise = rng.normal(0, 1, t.shape)

            def tap(at, f, tau, amount, timeline=t):
                x = np.maximum(timeline - at, 0)
                return (
                    amount
                    * (1 - np.exp(-x / 0.0018))
                    * np.sin(2 * np.pi * f * x)
                    * np.exp(-x / tau)
                )

            if name == "wood":
                x = (
                    tap(0, 323 + variant * 9, 0.081, 0.51)
                    + tap(0.004, 699, 0.044, 0.33)
                    + tap(0.079, 274, 0.061, 0.14)
                    + noise * 0.16 * np.exp(-t / 0.015)
                )
            if name == "cloth":
                grain = signal.sosfilt(
                    signal.butter(2, [580, 4900], fs=RATE, btype="bandpass", output="sos"), noise
                )
                x = (
                    grain
                    * (
                        np.exp(-(((t - 0.098) / 0.051) ** 2))
                        + 0.64 * np.exp(-(((t - 0.279) / 0.087) ** 2))
                    )
                    * (0.32 + 0.045 * np.cos(t * 2 * np.pi * 51))
                )
            if name == "metal":
                x = sum(
                    tap(0, (496 + variant * 5) * r, d, a)
                    for r, d, a in [
                        (1, 0.23, 0.43),
                        (2.4, 0.15, 0.25),
                        (3.8, 0.065, 0.17),
                        (5.1, 0.044, 0.1),
                    ]
                )
            if name == "step":
                sole = signal.sosfilt(signal.butter(2, 910, fs=RATE, output="sos"), noise)
                x = (
                    tap(0.012, 92 + variant * 5, 0.046, 0.53)
                    + sole
                    * (
                        0.5 * np.exp(-(((t - 0.04) / 0.029) ** 2))
                        + 0.31 * np.exp(-(((t - 0.162) / 0.038) ** 2))
                    )
                    + tap(0.145, 151, 0.028, 0.19)
                )
            if name == "command":
                x = (
                    tap(0, 519, 0.068, 0.34)
                    + tap(0.059, 698 + variant * 3, 0.087, 0.36)
                    + tap(0.008, 1052, 0.026, 0.13)
                )
            if name == "hit":
                x = (
                    tap(0.006, 124, 0.12, 0.48)
                    + tap(0.012, 284, 0.082, 0.32)
                    + signal.sosfilt(
                        signal.butter(2, [330, 2800], btype="bandpass", fs=RATE, output="sos"),
                        noise,
                    )
                    * (0.79 * np.exp(-t / 0.047) + 0.19 * np.exp(-(((t - 0.115) / 0.03) ** 2)))
                )
            if name == "signal":
                # A spoon hits the rail three times. The wrist releases before the
                # next contact; the third hit gets the longest bronze after-ring.
                x = np.zeros_like(t)
                for onset, frequency, duration in [
                    (0, 587.33, 0.115),
                    (0.50, 880, 0.095),
                    (0.80, 698.46, 0.16),
                ]:
                    x += tap(onset, frequency, duration, 0.48)
                    x += tap(onset, frequency * 2.37, 0.045, 0.18)
                    x += tap(onset, 278 + 11 * variant, 0.023, 0.26)
                    age = np.maximum(0, t - onset)
                    x += 0.11 * noise * (1 - np.exp(-age / 0.0011)) * np.exp(-age / 0.005)

            save_audio(OUT / f"{name}-{variant + 1}.wav", x, 0.53 if name != "signal" else 0.62)
    # Loopable river air (two decorrelated brown surge bands), low beneath the ensemble.
    rng = np.random.default_rng(612)
    sec = 14
    n = RATE * (sec + 2)
    tt = np.arange(n) / RATE
    channels = []
    for ch in range(2):
        white = rng.normal(0, 1, n)
        moving = (
            0.85 + 0.16 * np.sin(2 * np.pi * tt / 3.8 + ch) + 0.1 * np.sin(2 * np.pi * tt / 7.9)
        )
        bed = (
            signal.sosfilt(
                signal.butter(2, [64, 570], btype="bandpass", fs=RATE, output="sos"), white
            )
            * moving
        )
        end = 2 * RATE
        phase = np.linspace(0, np.pi / 2, end)
        bed[:end] = bed[:end] * np.sin(phase) + bed[-end:] * np.cos(phase)
        channels.append(bed[: RATE * sec])
    save_audio(OUT / "river.mp3", np.array(channels).T, 0.26)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=[*PIECES, "effects", "sketches"])
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True, parents=True)
    if args.only in (None, "effects"):
        effects()
    if args.only in (None, "sketches"):
        sketches()
    for name in PIECES:
        if args.only in (None, name):
            bpm, beats, events = score(name)
            midi(name, bpm, events)
            render(name, bpm, beats, events, OUT / f"{name}.mp3")
