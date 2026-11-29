"""Original aged archive fibre / waxed binding maps; no downloaded imagery."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT=Path(__file__).resolve().parent.parent/'public/knock-first/textures'
N=1024;rng=np.random.default_rng(1704192)
def noise(size):
    return np.asarray(Image.fromarray(np.uint8(rng.random((size,size))*255)).resize((N,N),Image.Resampling.BICUBIC),dtype=float)/255
broad=noise(9);grain=noise(128);fine=noise(512)
y,x=np.mgrid[:N,:N]/N
fibres=Image.new('L',(N,N));d=ImageDraw.Draw(fibres)
for _ in range(4200):
    a,b=rng.integers(0,N,2);d.line((int(a),int(b),int(a+rng.integers(-3,4)),int(b+rng.integers(3,24))),fill=int(rng.integers(15,90)),width=1)
f=np.asarray(fibres,dtype=float)/255
water=np.clip((broad-.48)*1.5,0,.7);crease=(np.sin(x*65+y*8)**24)*.13
base=np.zeros((N,N,3))+[113,108,88]
base+=(grain[...,None]-.5)*12+(fine[...,None]-.5)*9
base-=water[...,None]*np.array([8,8,6])+crease[...,None]*18+f[...,None]*13
im=Image.fromarray(np.uint8(np.clip(base,0,255)));d=ImageDraw.Draw(im)
# Faded ruled folio lines and short catalogue entries, authored rather than scans.
for line in range(38,990,39):
    d.line((65,line,940,line),fill=(87,87,70),width=1)
    if line%3:
        for start in range(92,880,83):
            length=int(rng.integers(20,65));d.line((start,line-10,start+length,line-10),fill=(78,78,62),width=1)
d.rectangle((71,57,231,133),outline=(91,75,59),width=3);d.text((85,83),'ARCHIVE / 017',fill=(88,73,57))
im.save(OUT/'listener-folio-color.jpg',quality=94)
height=(grain-.5)*.004+f*.012+crease*.025
for kind in ['folio','binding']:
    if kind=='binding':
        weave=(np.sin(x*N*np.pi/2)*np.sin(y*N*np.pi/2))*.009
        h=height*.45+weave
        col=np.zeros((N,N,3))+[72,79,70];col+=(grain[...,None]-.5)*25+(broad[...,None]-.5)*20
        Image.fromarray(np.uint8(np.clip(col,0,255))).save(OUT/'listener-binding-color.jpg',quality=93)
    else:h=height
    gy,gx=np.gradient(h);normal=np.stack((-gx*5,-gy*5,np.ones_like(gx)),axis=2);normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    Image.fromarray(np.uint8((normal*.5+.5)*255)).save(OUT/f'listener-{kind}-normal.png')
    rough=np.clip(.83+(grain-.5)*.17+water*.10,0,1)
    Image.fromarray(np.uint8(rough*255)).save(OUT/f'listener-{kind}-roughness.png')
