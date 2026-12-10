"""Publish an inspection card using the archived master and the re-imported game models."""
from pathlib import Path
import sys
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[3]
game=sys.argv[1]
art=ROOT/'games/chess'/game/'art';views=ROOT/'.qa/atelier'/game/'views'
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
plate([(names[game]+' · исходный рисунок',art/'references/01-master-front.png'),('Экспортированные игровые фигуры · тот же порядок',views/'front.webp')],'comparison.webp')
plate([('Спереди',views/'front.webp'),('Справа',views/'side.webp'),('Сзади',views/'back.webp'),('В игровом ракурсе',views/'high.webp')],'model-views.webp')
