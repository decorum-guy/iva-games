"""Deterministic original enamel wear. Run with the project asset Python environment."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT=Path(__file__).resolve().parent.parent/'public/knock-first/textures'
N=512
rng=np.random.default_rng(4192)
def field(size):
    a=Image.fromarray((rng.random((size,size))*255).astype('uint8'))
    return np.asarray(a.resize((N,N),Image.Resampling.BICUBIC),dtype=float)/255
noise=.5*field(12)+.3*field(48)+.2*field(256)
# Worn paint remains mostly intact; sparse scratches expose grey primer.
wear=Image.new('L',(N,N));draw=ImageDraw.Draw(wear)
for _ in range(110):
    x,y=rng.integers(0,N,2);length=int(rng.integers(2,26))
    draw.line((int(x),int(y),int(x+length),int(y+rng.integers(-3,4))),fill=int(rng.integers(70,180)),width=1)
wear=np.asarray(wear.filter(ImageFilter.GaussianBlur(.3)),dtype=float)/255
base=np.zeros((N,N,3))+[116,135,128]
base+=(noise[...,None]-.5)*25
base=base*(1-wear[...,None]*.6)+np.array([63,68,64])*wear[...,None]*.6
Image.fromarray(np.uint8(np.clip(base,0,255))).save(OUT/'battery-enamel-color.jpg',quality=94)
rough=np.clip(.68+(noise-.5)*.24+wear*.2,0,1)
Image.fromarray(np.uint8(rough*255)).save(OUT/'battery-enamel-roughness.png')
height=noise*.012-wear*.035
gy,gx=np.gradient(height);normal=np.stack((-gx*6,-gy*6,np.ones_like(gx)),axis=2)
normal/=np.linalg.norm(normal,axis=2,keepdims=True)
Image.fromarray(np.uint8((normal*.5+.5)*255)).save(OUT/'battery-enamel-normal.png')
