"""blender --background --factory-startup --threads 2 --python-exit-code 1 --python workshop.py -- --source"""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
base=Path(__file__).resolve().parent
sys.path.insert(0,str(base))
from enamel import Cast
from copper import diver
from puffers import fish
from opera import piano

src=base.parent/'src'
save_blend='--source' in sys.argv
cast=Cast()
diver(cast)
for i in range(4):
    fish(cast,i)
piano(cast)
cast.save('company',src,{
    'Grand':(0,-.63,0),'Copper':(-1.98,.12,0),
    'Fish0':(-1.12,1.05,0),'Fish1':(-.03,1.08,0),
    'Fish2':(1.12,1.05,0),'Fish3':(2.07,.08,0)
},save_blend)
