"""Create anonymous controls + genuine browser excerpts, all temporary on the hosted runner."""
import json
import os
import random
import subprocess
from pathlib import Path

import mido
import numpy as np
import soundfile as sf

out = Path(os.environ['REVIEW_DIR'])
clips = out/'clips'
clips.mkdir()
sfont = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
sr = 16000

def call(*args):
    subprocess.run(list(map(str, args)), check=True, stdout=subprocess.DEVNULL)

def control(tag, lead, extra=False):
    midi = mido.MidiFile(ticks_per_beat=480)
    events = [(0, mido.Message('program_change', channel=0, program=lead)),
              (0, mido.Message('program_change', channel=1, program=0))]
    for time, note in [(0.35, 62), (1.65, 65), (2.95, 67), (4.2, 64)]:
        events += [(time, mido.Message('note_on',channel=0,note=note,velocity=80)),
                   (time+.72, mido.Message('note_off',channel=0,note=note,velocity=0))]
    if extra:
        for time in [1.25, 2.55, 3.85]:
            events += [(time, mido.Message('note_on',channel=1,note=76,velocity=79)),
                       (time+.13,mido.Message('note_off',channel=1,note=76,velocity=0))]
    track = midi.add_track(); prev = 0
    for time,msg in sorted(events,key=lambda e:e[0]):
        tick = round(time*960); track.append(msg.copy(time=tick-prev)); prev=tick
    mf=out/(tag+'.mid'); wav=out/(tag+'.wav'); midi.save(mf)
    call('fluidsynth','-ni','-g','0.85','-r',sr,'-F',wav,sfont,mf)
    return wav

def excerpt(src,start,seconds,dest):
    call('ffmpeg','-nostdin','-loglevel','error','-y','-ss',max(0,start),'-i',src,
         '-t',seconds,'-vn','-ac','1','-ar',sr,'-c:a','pcm_s16le',dest)

sources = {}
zero=out/'z.wav'; sf.write(zero,np.zeros(6*sr),sr)
for name,src in [('zero',zero),('solo piano',control('a',0)),('solo clarinet',control('b',71)),
                 ('clarinet with three short piano notes in its gaps',control('c',71,True))]:
    sources[name]=(src,0,6)
times=json.loads((out/'times.json').read_text())
for name,start,length in [('opening dialogue', times['dialogue']+.4,4),
                          ('motionless board, chapter two',times['secondBoard']+1.0,8),
                          ('player move causing confirmed one-sheet ink strike',times['ink']-.65,3.6),
                          ('motionless final board',times['climax']+1,8),
                          ('treadle pressed and printing resolved',times['press']-.6,3.6),
                          ('finale',times['ending']+3,8),
                          ('finale last phrase and settling',times['ending']+31,9)]:
    sources[name]=(out/'game.webm',start,length)
sources['isolated second chapter score']=(Path('games/proof/src/sound/forme.mp3'),5,8)
entries=list(sources.items()); random.SystemRandom().shuffle(entries)
key={}
for i,(name,(source,start,seconds)) in enumerate(entries):
    basename=f'clip-{i:02d}.wav'
    excerpt(source,start,seconds,clips/basename)
    data,_=sf.read(clips/basename)
    if len(data) < sr * (seconds-.16):
        raise RuntimeError(f'Truncated signal {name} ({len(data)/sr:.2f}s, expected {seconds}s)')
    peak=float(np.max(np.abs(data))); rms=float(np.mean(data**2)**.5)
    if name=='zero': assert peak==0
    elif 'last phrase' not in name: assert rms>1e-5, name
    key[basename]={'source':name,'duration':round(len(data)/sr,2),'start_seconds':round(start,2),
                   'rms_dbfs':round(20*np.log10(max(rms,1e-12)),2),'peak':round(peak,5)}
(out/'key.json').write_text(json.dumps(key,indent=2))
print(f'Rendered {len(key)} anonymously ordered test clips. Answer key withheld from inference.')
