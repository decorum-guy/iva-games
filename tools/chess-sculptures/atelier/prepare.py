"""Segment each archived plate and recover six calibrated, signed relief maps."""
import argparse
from pathlib import Path
import subprocess
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

KINDS = ('pawn','knight','bishop','rook','queen','king')
ROOT=Path(__file__).resolve().parents[3]
CACHE=ROOT/'.qa/atelier'

def prepare(game,view,source,baseline,model_path,band=None,overrides=None,columns=None):
    import torch
    from transformers import AutoImageProcessor,AutoModelForDepthEstimation
    out=CACHE/game/view
    out.mkdir(parents=True,exist_ok=True)
    if band:
        whole=Image.open(source)
        source=out/'uncropped-row.png'
        whole.crop((0,round(band[0]*whole.height),whole.width,round(band[1]*whole.height))).save(source)
    mask=out/'selection.png'
    subprocess.run([str(CACHE/'mask'),str(source),str(mask)],check=True)
    image=Image.open(source).convert('RGB')
    values=np.asarray(Image.open(mask).convert('L')).copy()
    h,w=values.shape
    values[int(baseline*h):]=0
    # The five dividers are the thinnest vertical gaps between neighbouring plinths.
    counts=np.minimum((values>155).sum(0),1000)
    occupied=counts>max(3,h*.013)
    active=ndi.binary_closing(occupied,structure=np.ones(max(2,round(w*.006)),bool))
    labels,groups=ndi.label(active)
    spans=[np.flatnonzero(labels==n) for n in range(1,groups+1)]
    spans=[a for a in spans if len(a)>w*.019]
    if columns:
        # Fixed gutters belong to the archived photograph. A missing Vision mask
        # must never shift all following ranks or split a wide rook in half.
        cuts=[0,*[round(x*w) for x in columns],w]
        if len(cuts)!=7 or sorted(cuts)!=cuts:
            raise ValueError(f'Expected five ordered dividers on {game} {view}')
    elif len(spans)==6:
        cuts=[0]+[(a[-1]+b[0]+1)//2 for a,b in zip(spans,spans[1:])]+[w]
    else:
        left,right=np.flatnonzero(occupied)[[0,-1]]
        span=right-left
        cuts=[0]
        for i in range(1,6):
            middle=left+span*i/6
            window=range(int(middle-span*.058),int(middle+span*.064))
            cuts.append(min(window,key=lambda j: counts[j]+.0015*abs(j-middle)))
        cuts.append(w)
    processor=AutoImageProcessor.from_pretrained(model_path,local_files_only=True,use_fast=False)
    depth_model=AutoModelForDepthEstimation.from_pretrained(model_path,local_files_only=True)
    device='mps' if torch.backends.mps.is_available() else 'cpu'
    depth_model.eval().to(device)
    for i,name in enumerate(KINDS):
        tile=image.crop((cuts[i],0,cuts[i+1],h))
        part=values[:,cuts[i]:cuts[i+1]].copy()
        override=(overrides or {}).get(name)
        if override or (part>170).sum()<h*w*.003:
            # A single-object study can correct a turntable that repeated its front.
            if override:
                file,region=override
                single=file
                tile=Image.open(file).convert('RGB')
                if region:
                    box=tuple(round(f*n) for f,n in zip(region,(*tile.size,*tile.size)))
                    tile=tile.crop(box)
                    single=out/(name+'-alternate.png')
                    tile.save(single)
            else:
                tile=tile.crop((0,0,tile.width,int(baseline*h)))
                single=out/(name+'-input.png')
                tile.save(single)
            local=out/(name+'-selection.png')
            subprocess.run([str(CACHE/'mask'),str(single),str(local)],check=True)
            part=np.asarray(Image.open(local).convert('L')).copy()
        comps,n=ndi.label(part>110)
        areas=np.bincount(comps.ravel(),minlength=n+1)
        if n==0:raise ValueError(f'No visible {game} {view} {name}')
        keep=areas>max(25,areas[1:].max()*.0015)
        # A tiny rivet from a neighbouring object can distort the measured width.
        # Preserve detached crystals, pendulums and other large design elements.
        nearest=ndi.distance_transform_edt(comps!=areas[1:].argmax()+1)
        for label in np.flatnonzero(keep):
            if label and areas[label]<areas[1:].max()*.029 and nearest[comps==label].min()>tile.width*.027:
                keep[label]=False
        keep[0]=False
        part[~keep[comps]]=0
        yy,xx=np.nonzero(part>128)
        if not len(xx):raise ValueError(f'No visible {game} {view} {name}')
        # A two-pixel border keeps UV clamps clear of the background.
        x0,x1=max(0,xx.min()-2),min(part.shape[1],xx.max()+3)
        y0,y1=max(0,yy.min()-2),min(part.shape[0],yy.max()+3)
        rgba=tile.crop((x0,y0,x1,y1)).convert('RGBA')
        rgba.putalpha(Image.fromarray(part[y0:y1,x0:x1]))
        rgba.save(out/(name+'.png'))
        rgb=Image.new('RGB',rgba.size,(145,145,145));rgb.paste(rgba,mask=rgba.getchannel('A'))
        # A square input avoids stretching a tall narrow sculpture at model inference.
        edge=max(rgb.size);pad=max(16,int(edge*.10))
        square=Image.new('RGB',(edge+2*pad,edge+2*pad),(145,145,145))
        offset=((square.width-rgb.width)//2,(square.height-rgb.height)//2)
        square.paste(rgb,offset)
        with torch.inference_mode():
            inputs=processor(images=square,return_tensors='pt').to(device)
            depth=depth_model(**inputs).predicted_depth
            d=torch.nn.functional.interpolate(depth.unsqueeze(1),size=(square.height,square.width),mode='bicubic',align_corners=False)[0,0].cpu().numpy()
        d=d[offset[1]:offset[1]+rgb.height,offset[0]:offset[0]+rgb.width]
        surface=d[np.asarray(rgba)[:,:,3]>190]
        low,high=np.percentile(surface,[3,97])
        normalized=np.clip((d-low)/max(.001,high-low),0,1)
        Image.fromarray((normalized*65535).astype(np.uint16)).save(out/(name+'-depth.png'))
        print(game,view,name,rgba.size,flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('game');p.add_argument('view');p.add_argument('source',type=Path)
    p.add_argument('--baseline',type=float,default=1);p.add_argument('--depth-model',type=Path,default=CACHE/'depth')
    p.add_argument('--band',nargs=2,type=float)
    args=p.parse_args()
    prepare(args.game,args.view,args.source,args.baseline,args.depth_model,args.band)
