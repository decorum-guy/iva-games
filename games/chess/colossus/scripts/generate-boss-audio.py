"""Prepare the new boss signatures from pinned Kenney CC0 recordings; preserve bank v3."""
from pathlib import Path
import hashlib, json, subprocess, wave, array
root = Path(__file__).resolve().parent
out = root.parent / 'public/assets/colossus/audio'
clips = {
    'leviathan': ('impactMetal_heavy_000.ogg', 'e07045693e4a2b3d165c424e3dab4c781d9ff8880a386880ac89a51315d7f831', 'asetrate=44100*0.66,aresample=32000,lowpass=f=2800,aecho=0.7:0.4:95:0.22'),
    'oracle': ('impactGlass_heavy_001.ogg', '58686e0e562612cc566791844a10e269f8d1921f4766c14ba43976fd0a429f4e', 'asetrate=44100*0.85,aresample=32000,highpass=f=380,lowpass=f=6500,aecho=0.7:0.4:125:0.18'),
    'furnace': ('impactMetal_heavy_004.ogg', '6d65b463c0555dd5be16b8db6d2cbe23a94e07a4637779b8ad17d0db3e500a87', 'asetrate=44100*0.58,aresample=32000,lowpass=f=1800,aecho=0.7:0.4:70:0.2'),
}
manifest = {'source': 'Kenney Impact Sounds 1.0', 'author': 'Kenney', 'license': 'CC0-1.0', 'sourceUrl': 'https://kenney.nl/assets/impact-sounds', 'mirrorRevision': '9662dc1bed3b06ae753045915f9accfac044c7ce', 'sounds': {}}
for boss, (source, digest, filters) in clips.items():
    original = root / 'audio-sources' / source
    if hashlib.sha256(original.read_bytes()).hexdigest() != digest:
        raise ValueError('Source hash mismatch: ' + source)
    target = out / (boss + '-signature.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(original), '-af', filters + ',apad=pad_dur=0.1,afade=t=out:st=0.8:d=0.25', '-t', '1.05', '-ac', '1', '-ar', '32000', '-c:a', 'pcm_s16le', str(target)], check=True)
    with wave.open(str(target), 'rb') as wav:
        rate = wav.getframerate(); samples = array.array('h', wav.readframes(wav.getnframes()))
    # Normalize short effects to a consistent restrained peak; the gameplay mixer adds its usual gain.
    peak = max(abs(x) for x in samples) or 1
    samples = array.array('h', [round(x * (32767 * .55 / peak)) for x in samples])
    with wave.open(str(target), 'wb') as wav:
        wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(rate); wav.writeframes(samples.tobytes())
    manifest['sounds'][boss] = {'file': target.name, 'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'source': source, 'sourceSha256': digest, 'filters': filters, 'seconds': len(samples) / rate, 'peak': max(abs(x) for x in samples) / 32768, 'rms': (sum((x / 32768)**2 for x in samples) / len(samples))**.5}
(out / 'boss-signatures.json').write_text(json.dumps(manifest, indent=2) + '\n')
print(json.dumps(manifest, indent=2))
