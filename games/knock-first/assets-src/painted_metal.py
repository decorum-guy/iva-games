"""Original painted pump-panel PBR: quiet enamel, edge chips and runoff.
No downloaded image or scan. Independent seed preserves every other surface.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def generate():
    out=Path(__file__).resolve().parents[1]/'public/knock-first/textures'
    n=1024;rng=np.random.default_rng(291129);y,x=np.mgrid[:n,:n]
    def noise(size):
        return np.asarray(Image.fromarray(rng.integers(0,255,(size,size),dtype=np.uint8)).resize((n,n),Image.Resampling.BICUBIC),dtype=float)/255-.5
    broad=noise(8);grain=noise(512);fine=noise(1024)
    rgb=np.zeros((n,n,3))+[65,83,84]
    rgb+=broad[...,None]*16+grain[...,None]*5+fine[...,None]*3
    height=.5+grain*.012+fine*.003
    # Slightly mottled lower damp band, not bright repeated rust islands.
    damp=np.clip((y/n-.76)/.24,0,1)*( .5+broad*.3)
    rgb-=damp[...,None]*[13,12,10]
    chips=Image.new('L',(n,n));d=ImageDraw.Draw(chips)
    for _ in range(740):
        side=int(rng.integers(0,4));t=int(rng.integers(0,n));inset=int(rng.exponential(14))
        px,py=((inset,t),(n-1-inset,t),(t,inset),(t,n-1-inset))[side]
        length=int(rng.integers(3,18));width=int(rng.integers(1,5))
        d.line((px,py,px+(length if side>1 else 0),py+(length if side<2 else 0)),fill=int(rng.integers(100,230)),width=width)
    rust=np.asarray(chips,dtype=float)/255
    halo=np.asarray(chips.filter(ImageFilter.GaussianBlur(3.5)),dtype=float)/255
    rgb=rgb*(1-rust[...,None])+(np.array([91,70,51])+grain[...,None]*9)*rust[...,None]
    rgb-=halo[...,None]*[3,8,10];height-=rust*.025
    runoff=Image.new('L',(n,n));d=ImageDraw.Draw(runoff)
    for _ in range(28):
        px=int(rng.integers(5,n-5));py=int(rng.choice([0, rng.integers(n-160,n)]));length=int(rng.integers(45,270))
        d.line((px,py,px+int(rng.integers(-3,4)),min(n,py+length)),fill=int(rng.integers(35,100)),width=int(rng.integers(1,4)))
    streak=np.asarray(runoff.filter(ImageFilter.GaussianBlur(1.2)),dtype=float)/255
    rgb-=streak[...,None]*[45,53,48]
    # Sparse hairline damage in the broad paint field stays low contrast.
    scratches=Image.new('L',(n,n));d=ImageDraw.Draw(scratches)
    for _ in range(18):
        px,py=rng.integers(60,n-60,2);d.line((int(px),int(py),int(px+rng.integers(-18,19)),int(py+rng.integers(8,35))),fill=55,width=1)
    sc=np.asarray(scratches,dtype=float)/255;rgb-=sc[...,None]*18;height-=sc*.008
    dx=np.roll(height,-1,1)-np.roll(height,1,1);dy=np.roll(height,-1,0)-np.roll(height,1,0)
    normal=np.stack((-dx*2,-dy*2,np.ones_like(dx)),axis=-1);normal/=np.linalg.norm(normal,axis=-1)[...,None]
    rough=np.clip(.59+broad*.045+grain*.025+rust*.25+streak*.18+damp*.1,.4,.95)
    Image.fromarray(np.uint8(np.clip(rgb,0,255))).save(out/'metal-color.jpg',quality=94)
    Image.fromarray(np.uint8((normal*.5+.5)*255)).save(out/'metal-normal.png',optimize=True)
    Image.fromarray(np.uint8(rough*255)).save(out/'metal-roughness.png',optimize=True)
if __name__=='__main__':generate()
