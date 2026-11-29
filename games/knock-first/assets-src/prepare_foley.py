#!/usr/bin/env python3
"""Rebuild the licensed asset sound bank offline. Requires ffmpeg,
numpy and scipy. Original selected sources and their hashes are vendored.
PCM checks and machine classification do not constitute device listening.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import subprocess
import wave
import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent
VENDOR = ROOT / 'assets-src/vendor/audio'
OUT = ROOT / 'public/knock-first/audio'
RATE = 24000
PACKS = {
    'impact': {'directory': 'impact-sounds/Audio', 'author': 'Kenney', 'url': 'https://kenney.nl/assets/impact-sounds', 'archiveSha256': '029d734af1582474edf3a694d1b0cebc97c1c152f2f39fa34d4c2bafc5de77f8'},
    'rpg': {'directory': 'rpg-audio/Audio', 'author': 'Kenney', 'url': 'https://kenney.nl/assets/rpg-audio', 'archiveSha256': '6dbeaf8544da958d8f2adcb4a4a4b76c1ade34a05f8ab9edccd327da7375f38b'},
    'interface': {'directory': 'interface-sounds/Audio', 'author': 'Kenney', 'url': 'https://kenney.nl/assets/interface-sounds', 'archiveSha256': 'f2193d072726d6758a5f7871b2dcc54dcce0d5c35c6f0a62f92549b327c81232'},
    'industrial': {'directory': '100-cc0-sfx-2', 'author': 'rubberduck', 'url': 'https://opengameart.org/content/100-cc0-sfx-2', 'archiveSha256': '0fc61b4494e2e893c0c015ced4877b3f689c7d84a48cb61daecd7ddb52db797b'},
    'voice': {'directory': '.', 'author': 'mujtaba-io', 'url': 'https://opengameart.org/content/aggressive-npc-sounds-hey-i-will-kill-you', 'downloadUrl': 'https://opengameart.org/sites/default/files/hey_aggressive_mujtaba.wav'},
    'water': {'directory': '.', 'author': 'Peludo', 'url': 'https://opengameart.org/content/water-splash-and-sand-footsteps', 'downloadUrl': 'https://opengameart.org/sites/default/files/splash2_0.wav'},
}

def part(pack, file, gain=1., at=0., rate=1.):
    return {'pack': pack, 'file': file, 'gain': gain, 'at': at, 'rate': rate}

RECIPES = {}
def recipe(name, parts, **settings):
    RECIPES[name + '.wav'] = {'parts': parts, **settings}

for i in range(4):
    step = part('impact', f'footstep_concrete_{i:03}.ogg')
    recipe(f'foot-concrete-{i+1}', [step], purpose='Dry boot contact on concrete', maxSeconds=.45)
    recipe(f'foot-metal-{i+1}', [step, part('impact', f'impactPlate_light_{i:03}.ogg', .23, .015)], purpose='Boot contact with a light steel floor resonance', maxSeconds=.55)
    recipe(f'foot-water-{i+1}', [part('industrial', f'sfx100v2_footstep_wet_{i%3+1:02}.ogg', 1., rate=1. if i<3 else .91), part('water', 'splash2_0.wav', .24 if i!=2 else .12, .015)], purpose='Wet footfall in shallow water', maxSeconds=.65)
    recipe(f'listener-step-{i+1}', [part('impact', f'footstep_concrete_{i:03}.ogg', 1., rate=.76)], purpose='Heavy boot impact, not a musical threat sting', maxSeconds=.72, lowpass=3200)
for i in range(3):
    recipe(f'knock-{i+1}', [part('impact', f'impactGeneric_light_{i:03}.ogg'), part('impact', f'impactPlate_light_{i:03}.ogg', .16, .006)], purpose='Short tool contact on a hard surface', maxSeconds=.65)
    recipe(f'resonator-{i+1}', [part('impact', f'impactMetal_heavy_{i:03}.ogg'), part('impact', f'impactBell_heavy_{i:03}.ogg', .32, .015)], purpose='Metal strike with a ringing pipe tail', maxSeconds=1.85, lowpass=5800)
recipe('click', [part('rpg', 'metalClick.ogg')], purpose='Small pocket mechanism', maxSeconds=.22)
recipe('door', [part('industrial', 'sfx100v2_misc_22.ogg'), part('rpg', 'metalLatch.ogg', .24, .34)], purpose='Door mechanism and latch', maxSeconds=1.1)
recipe('door-push', [part('industrial', 'sfx100v2_misc_22.ogg', 1., rate=.82), part('industrial', 'sfx100v2_metal_hit_02.ogg', .3, .08)], purpose='Forced heavy door and rattling plate', maxSeconds=1.3)
recipe('drag', [part('industrial', 'sfx100v2_misc_24.ogg')], purpose='Battery body scraping the floor', maxSeconds=.95)
recipe('carry', [part('rpg', 'clothBelt.ogg'), part('rpg', 'metalLatch.ogg', .12, .06)], purpose='Quiet clothing and grip hardware under load', maxSeconds=.5)
recipe('stop', [part('industrial', 'sfx100v2_metal_02.ogg')], purpose='Small shift of the battery body', maxSeconds=.45)
recipe('drop', [part('industrial', 'sfx100v2_metal_01.ogg', 1., rate=.8), part('impact', 'footstep_concrete_002.ogg', .32, .005, .8)], purpose='Heavy battery landing and metal rattle', maxSeconds=1.1, lowpass=5200)
recipe('timer', [part('rpg', 'metalClick.ogg', 1., n*.26) for n in range(6)], purpose='Mechanical decoy chatter', maxSeconds=1.6)
recipe('timer-arm', [part('rpg', 'metalLatch.ogg'), part('rpg', 'metalClick.ogg', .6, .16)], purpose='Arming the physical noise timer', maxSeconds=.45)
recipe('chase', [part('impact', f'footstep_concrete_{n%4:03}.ogg', 1., n*.24, .76) for n in range(4)], purpose='Short burst of heavy pursuing steps', maxSeconds=1.2, lowpass=3200)
recipe('chase-end', [part('rpg', 'cloth1.ogg')], purpose='Low fabric movement after the running cue', maxSeconds=.65)
recipe('call', [part('voice', 'hey_aggressive_mujtaba.wav')], purpose='Human attention call: Hey; no unrelated English sentence', maxSeconds=1.1)
recipe('ui-start', [part('rpg', 'metalLatch.ogg'), part('interface', 'confirmation_001.ogg', .24, .17)], purpose='Descent confirmation', maxSeconds=1.1)
recipe('ui-warning', [part('impact', 'impactBell_heavy_001.ogg')], purpose='One restrained reserve warning bell', maxSeconds=1.1, lowpass=3400)
recipe('ui-battery', [part('rpg', 'metalLatch.ogg'), part('interface', 'confirmation_001.ogg', .3, .12)], purpose='Battery socket locking', maxSeconds=.85)
recipe('ui-battery-2', [part('rpg', 'metalLatch.ogg'), part('interface', 'confirmation_002.ogg', .3, .12)], purpose='Lift power restored', maxSeconds=1.1)
recipe('ui-revive', [part('rpg', 'cloth2.ogg'), part('interface', 'confirmation_001.ogg', .2, .15)], purpose='Partner helped up', maxSeconds=.85)
recipe('ui-down', [part('impact', 'impactSoft_heavy_001.ogg'), part('rpg', 'cloth3.ogg', .4, .08)], purpose='Fall with clothing movement', maxSeconds=.85)
recipe('ui-lift', [part('industrial', 'sfx100v2_misc_22.ogg'), part('interface', 'confirmation_002.ogg', .25, .38)], purpose='Successful lift departure', maxSeconds=1.8)
recipe('ui-defeat', [part('industrial', 'sfx100v2_metal_06.ogg'), part('rpg', 'metalLatch.ogg', .25, .35)], purpose='Mission interruption; distinct from the success cue', maxSeconds=1.4, lowpass=1800)
recipe('ui-grab', [part('rpg', 'clothBelt.ogg'), part('rpg', 'metalClick.ogg', .25, .05)], purpose='Own hands gripping the handle', maxSeconds=.32)
recipe('ui-ready', [part('interface', 'click_001.ogg')], purpose='Own ready confirmation', maxSeconds=.3)
recipe('ambience-archive', [part('industrial', 'sfx100v2_loop_machine_04.ogg', 1., rate=.85), part('industrial', 'sfx100v2_loop_water_01.ogg', .18)], purpose='Distant ventilation and water in the archive', loop=True, lowpass=1200)
recipe('ambience-pump', [part('industrial', 'sfx100v2_loop_machine_01.ogg'), part('industrial', 'sfx100v2_loop_water_02.ogg', .32)], purpose='Pump machinery and water bed', loop=True, lowpass=2600)
recipe('ambience-relay', [part('industrial', 'sfx100v2_loop_machine_04.ogg'), part('industrial', 'sfx100v2_air_01.ogg', .15)], purpose='Relay ventilation and machine hum', loop=True, lowpass=1900)

def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()

def decode(path, rate):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'])
    pcm = np.frombuffer(raw, dtype='<f4').astype(np.float64)
    audible = np.flatnonzero(np.abs(pcm) > max(.0001, np.abs(pcm).max() * .002))
    if audible.size:
        pcm = pcm[max(0, audible[0]-int(.004*RATE)):min(len(pcm), audible[-1]+int(.07*RATE))]
    if rate != 1: pcm = signal.resample_poly(pcm, 1000, round(1000 * rate))
    pcm -= pcm.mean()
    active = pcm[np.abs(pcm) > max(.0001, np.abs(pcm).max()*.04)]
    if active.size:
        pcm *= min(.72 / max(1e-9,np.abs(pcm).max()), .13 / max(1e-9,np.sqrt(np.mean(active**2))))
    return pcm

def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--import-from', type=Path); args = parser.parse_args()
    VENDOR.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    sources_path = VENDOR / 'sources.json'
    previous = json.loads(sources_path.read_text())['files'] if sources_path.exists() else {}
    sources = {} if args.import_from else previous
    for item in RECIPES.values():
        for component in item['parts']:
            key = component['pack'] + '/' + component['file']; target = VENDOR / key
            if args.import_from:
                original = args.import_from / PACKS[component['pack']]['directory'] / component['file']
                target.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(original, target)
                sources[key] = {'file': key, 'sha256': digest(target), 'bytes': target.stat().st_size, 'license': 'CC0-1.0', **{k:v for k,v in PACKS[component['pack']].items() if k!='directory'}}
            else: assert digest(target) == sources[key]['sha256'], key
    if args.import_from:
        for key in previous.keys()-sources.keys():
            old = VENDOR / key
            assert digest(old) == previous[key]['sha256'], 'Refusing to prune an edited source: '+key
            old.unlink()
    sources_path.write_text(json.dumps({'licenseUrl': 'https://creativecommons.org/publicdomain/zero/1.0/', 'files': sources}, indent=2)+'\n')
    manifest = json.loads((OUT / 'manifest.json').read_text())
    entries = []
    for name, item in RECIPES.items():
        layers = [(component, decode(VENDOR / component['pack'] / component['file'], component['rate'])) for component in item['parts']]
        size = max(round(component['at']*RATE)+len(pcm) for component,pcm in layers)
        mixed = np.zeros(size)
        for component, pcm in layers:
            offset = round(component['at']*RATE); mixed[offset:offset+len(pcm)] += pcm * component['gain']
        if item.get('lowpass'):
            mixed = signal.sosfiltfilt(signal.butter(3, item['lowpass'], fs=RATE, output='sos'), mixed)
        mixed -= mixed.mean()
        if item.get('loop'):
            n = min(round(.25*RATE), len(mixed)//4); weight = np.linspace(0,1,n)
            period = np.r_[mixed[n:-n], mixed[-n:]*(1-weight)+mixed[:n]*weight]
            mixed = np.tile(period, max(1, math.ceil(8*RATE/len(period))))
            mixed[-1] = mixed[0]
        else:
            mixed = mixed[:round(item['maxSeconds']*RATE)]
            n = min(round(.006*RATE), len(mixed)//8); tail = min(round(.045*RATE), len(mixed)//5)
            mixed[:n] *= np.linspace(0,1,n); mixed[-tail:] *= np.linspace(1,0,tail)
        # Keep genuine transient shape. Match broad loudness without crushing peaks.
        active = mixed[np.abs(mixed) > max(.0001, np.abs(mixed).max()*.06)]
        target_rms = .055 if item.get('loop') else .085
        scale = min(.36 / max(1e-9, np.abs(mixed).max()), target_rms / max(1e-9, np.sqrt(np.mean(active**2))))
        mixed *= scale; mixed -= mixed.mean()
        if not item.get('loop'): mixed[0] = mixed[-1] = 0
        else: mixed[-1] = mixed[0]
        pcm = np.clip(np.round(mixed*32767), -32768, 32767).astype('<i2')
        path = OUT / name
        with wave.open(str(path), 'wb') as wav:
            wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(RATE); wav.writeframes(pcm.tobytes())
        keys = list(dict.fromkeys(c['pack']+'/'+c['file'] for c in item['parts']))
        entries.append({'file': name, 'sha256': digest(path), 'bytes': path.stat().st_size, 'sampleRate': RATE, 'channels': 1, 'durationSeconds': round(len(pcm)/RATE,6), 'samplePeakDbfs': round(20*np.log10(max(1e-9,np.abs(mixed).max())),3), 'rmsDbfs': round(20*np.log10(max(1e-9,np.sqrt(np.mean(mixed**2)))),3), 'purpose': item['purpose'], 'sourceFiles': [sources[k] for k in keys], 'recipe': item})
    manifest.update({'version': 2, 'author': 'Kenney; rubberduck; mujtaba-io; Peludo. Audio edits and mix: Iva Games', 'source': 'games/knock-first/assets-src/prepare_foley.py', 'license': 'CC0-1.0', 'listeningStatus': 'PCM and source checks only. No device listening or owner timbre acceptance is claimed.', 'files': entries})
    (OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
    (OUT / 'credits.json').write_text(json.dumps({'license': 'CC0-1.0', 'licenseUrl': 'https://creativecommons.org/publicdomain/zero/1.0/', 'credits': [{k:v for k,v in pack.items() if k not in ('directory','archiveSha256')} for pack in PACKS.values()], 'modifications': 'Selected sources trimmed, resampled, gently filtered, levelled and layered for their documented game events.'}, indent=2)+'\n')
    print(json.dumps({'files': len(entries), 'sources': len(sources), 'bytes': sum(e['bytes'] for e in entries)}))

if __name__ == '__main__': main()
