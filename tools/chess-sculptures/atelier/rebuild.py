"""Reproduce the geometry from the full-size references stored beside the game."""
import argparse
import json
from pathlib import Path
import subprocess
import os
import sys
ROOT=Path(__file__).resolve().parents[3]
CACHE=ROOT/'.qa'/'atelier'

p=argparse.ArgumentParser()
p.add_argument('game')
p.add_argument('--depth-model',type=Path)
p.add_argument('--blender',default='blender')
p.add_argument('--stage',choices=['prepare','volume','finish','all'],default='all')
args=p.parse_args()
studio=Path(__file__).parent
if args.game in ("synchro","paradox") and args.stage in ("all","finish"):
    subprocess.run([args.blender,"-b","-t","4","--python-exit-code","1","-P",
                    str(studio.parent/"build.py"),"--",args.game],check=True)
    sys.exit(0)
art=ROOT/'games/chess'/args.game/'art'
cfg=json.loads((art/'studies.json').read_text())
if cfg.get('workshop'):
    master=art/'references'/cfg['workshop']['front']
    if not master.is_file():
        raise FileNotFoundError(master)
    if args.stage!='prepare':
        only='models' if args.stage=='volume' else 'all'
        subprocess.run([args.blender,'-b','-t','5','--python-exit-code','1','-P',str(studio.parent/'build.py'),'--',args.game,'--only',only],check=True)
    raise SystemExit(0)
from prepare import prepare, KINDS
from volume import build
if args.stage in ('prepare','all'):
    CACHE.mkdir(parents=True,exist_ok=True)
    subprocess.run(['xcrun','swiftc','-O',str(studio/'Mask.swift'),'-o',str(CACHE/'mask')],check=True)
    for view in ('front','side','high'):
        overrides={}
        for kind,entry in cfg.get(view+'_overrides',{}).items():
            file,region=(entry,None) if isinstance(entry,str) else (entry['file'],entry['region'])
            overrides[kind]=(art/'references'/file,region)
        prepare(args.game,view,art/'references'/cfg[view],cfg.get(view+'_baseline',1),args.depth_model or CACHE/'depth',cfg.get(view+'_band'),overrides,cfg.get(view+'_columns'))
if args.stage in ('volume','all'):
    for kind in KINDS:build(args.game,kind,cfg)
if args.stage in ('finish','all'):
    subprocess.run([args.blender,'-b','-t','5','--python-exit-code','1','-P',str(studio.parent/'build.py'),'--',args.game],check=True,env={**os.environ,'ATELIER_PYTHON':sys.executable})
