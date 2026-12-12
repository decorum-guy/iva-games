"""Publish an inspection card using the archived master and the re-imported game models."""
from argparse import ArgumentParser
from pathlib import Path
import json
import math
import numpy as np
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[3]
parser=ArgumentParser(description=__doc__)
parser.add_argument('game')
parser.add_argument('--views',type=Path,help='directory of photographs re-imported from the GLB')
args=parser.parse_args()
game=args.game
art=ROOT/'games/chess'/game/'art'
config=json.loads((art/'studies.json').read_text())
views=args.views or (ROOT/'.qa/paradox-workshop' if game=='paradox' else ROOT/'.qa/atelier'/game/'views')
names={'veil':'Завеса','synchro':'Синхрон','paradox':'Парадокс','umbra':'Изнанка','echo':'Эхо'}
try:font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',25)
except OSError:font=ImageFont.truetype('DejaVuSans.ttf',25)
def plate(renders,file):
    width=1440
    rows=[]
    for label,path in renders:
        im=Image.open(path).convert('RGB');im.thumbnail((width,650),Image.Resampling.LANCZOS)
        frame=Image.new('RGB',(width,im.height+48),'#20292b')
        frame.paste(im,((width-im.width)//2,48))
        ImageDraw.Draw(frame).text((22,8),label,font=font,fill='#eee6d4');rows.append(frame)
    full=Image.new('RGB',(width,sum(im.height for im in rows)),'#20292b')
    y=0
    for im in rows:full.paste(im,(0,y));y+=im.height
    full.save(art/file,quality=91,method=6)
def align_reference():
    # Keep one photographic scale for all six ranks, exactly the scale of the
    # imported GLB on the row underneath. Centre the foot, including on knights.
    if game=='paradox':
        return art/'references'/config['front']
    if config.get('workshop'):
        return art/'references'/config['workshop']['front']
    source=views.parent/'front'
    kinds=('pawn','knight','bishop','rook','queen','king')
    master=Image.open(source/'king.png').height
    unit=config['king_height']/master
    images=[Image.open(source/(k+'.png')).convert('RGBA') for k in kinds]
    widths=[im.width*unit for im in images]
    total=sum(widths)+.07*(len(kinds)-1)
    actual=Image.open(views/'front.webp')
    pixels=actual.width/(1.065*total)
    base=actual.height/2+.688*math.cos(math.radians(2))*pixels
    reference=Image.new('RGB',actual.size,config['backdrop'])
    edge=(actual.width-total*pixels)/2
    for im,w in zip(images,widths):
        alpha=np.asarray(im.getchannel('A'))>128
        xx=np.nonzero(alpha[round(.885*im.height):])[1]
        foot=(xx.min()+xx.max()+1)/2 if len(xx) else im.width/2
        scale=unit*pixels
        photo=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.LANCZOS)
        left=round(edge+w*pixels/2-foot*scale)
        reference.paste(photo,(left,round(base-photo.height)),photo)
        edge+=(w+.07)*pixels
    path=views/'aligned-reference.png'
    reference.save(path)
    return path

stages=[(names[game]+' · исходный рисунок в масштабе моделей',align_reference())]
if previous:=config.get('previousStudio'):
    stages.append(('Предыдущий игровой GLB',art/previous))
stages.append(('Обновлённый игровой GLB · тот же масштаб',views/'front.webp'))
plate(stages,'comparison.webp')
angles=[('Спереди',views/'front.webp'),
        ('Со стороны раструба' if game == 'echo' else 'Справа',views/'side.webp')]
if game == 'echo':
    angles.append(('Со стороны морды коня',views/'opposite.webp'))
angles.extend([('Сзади',views/'back.webp'),('В игровом ракурсе',views/'high.webp')])
plate(angles,'model-views.webp')
if game=='paradox':
    plate([('Пешка и конь · оригинал ImageGen, вид в морду',art/'references/03-pawn-knight-side.png'),
           ('Повторный импорт игрового GLB · тот же ракурс',views/'end-pair.webp')],'end-comparison.webp')
