"""Build SIGNAL's short CC0 interface/relay cues from the Kenney source archive.
Usage: python3 scripts/prepare-audio.py /path/to/extracted/Audio
Source https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip
"""
import hashlib,json,pathlib,subprocess,sys,wave,array,math
root=pathlib.Path(__file__).resolve().parents[1]/'public/assets/signal/audio'
source=pathlib.Path(sys.argv[1]);root.mkdir(parents=True,exist_ok=True)
choices={'move':('drop_001',.55),'capture':('glass_004',.6),'connect':('confirmation_001',.45),'disconnect':('glitch_001',.35),'check':('question_002',.5),'finish':('confirmation_004',.45),'promotion':('glass_006',.55),'select':('click_002',.35)}
manifest={'author':'Kenney','pack':'Interface Sounds 1.0','license':'CC0-1.0','page':'https://kenney.nl/assets/interface-sounds','download':'https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip','selection':'Selected by descriptive source titles; waveforms decoded and measured. No claim of listening.','cues':{}}
for name,(original,gain) in choices.items():
 src=source/(original+'.ogg');dest=root/(name+'.wav')
 subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(src),'-af',f'highpass=f=80,volume={gain},afade=t=out:st=0.4:d=0.08','-t','0.48','-ar','32000','-ac','1',str(dest)],check=True)
 with wave.open(str(dest)) as wav:
  samples=array.array('h',wav.readframes(wav.getnframes()));duration=wav.getnframes()/wav.getframerate()
 peak=max(abs(v) for v in samples)
 manifest['cues'][name]={'source':original+'.ogg','sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'file':name+'.wav','sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'duration':duration,'peakDbFS':round(20*math.log10(peak/32768),2),'clippedSamples':sum(abs(x)>=32767 for x in samples)}
(root/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
