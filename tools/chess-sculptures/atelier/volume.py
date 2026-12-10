"""Reconstruct closed solids from calibrated profiles and depth, then fit their carved relief."""
import argparse
import itertools
import json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from prepare import CACHE,KINDS,ROOT

CORNERS=np.array(list(itertools.product((0,1), repeat=3)))
EDGES=[(i,j) for i in range(8) for j in range(i+1,8) if np.abs(CORNERS[i]-CORNERS[j]).sum()==1]

def surface_nets(field,axis):
    """Place a vertex at each cell's mean isosurface crossing and connect neighbouring cells."""
    shape=np.array(field.shape)-1
    corners=[field[tuple(slice(v,v+n) for v,n in zip(c,shape))] for c in CORNERS]
    low=np.minimum.reduce(corners);high=np.maximum.reduce(corners)
    grid=np.array(np.where((low<0)&(high>=0))).T
    address=tuple(grid.T)
    ids=np.full(shape,-1,dtype=np.int32);ids[address]=np.arange(len(grid))
    shift=np.zeros((len(grid),3));crossings=np.zeros(len(grid))
    for i,j in EDGES:
        a=corners[i][address];b=corners[j][address]
        mask=(a<0)!=(b<0)
        t=a[mask]/(a[mask]-b[mask])
        shift[mask]+=CORNERS[i]+t[:,None]*(CORNERS[j]-CORNERS[i]);crossings+=mask
    pos=grid+shift/crossings[:,None]
    verts=np.array([scale[0]+column*(scale[1]-scale[0]) for scale,column in zip(axis,pos.T)]).T
    faces=[]
    for d in range(3):
        other=[(d+1)%3,(d+2)%3]
        delta=np.eye(3,dtype=int)
        sl0=[slice(1,-1)]*3;sl1=sl0.copy();sl0[d]=slice(0,-1);sl1[d]=slice(1,None)
        a,b=field[tuple(sl0)],field[tuple(sl1)]
        where=np.array(np.where((a<0)!=(b<0))).T
        if not len(where):continue
        point=where.copy();point[:,other]+=1
        face=np.array([ids[tuple((point-q).T)] for q in (delta[other[0]]+delta[other[1]],delta[other[1]],np.zeros(3,int),delta[other[0]])]).T
        keep=(face>=0).all(1);flip=(a[tuple(where.T)]<0)
        face[flip]=face[flip,::-1]
        faces.append(face[keep])
    return verts.astype('f4'),np.concatenate(faces).astype('i4')

class View:
    def __init__(self,game,view,kind):
        loc=CACHE/game/view
        rgba=np.array(Image.open(loc/(kind+'.png')).convert('RGBA'))
        self.rgb=rgba[:,:,:3]
        self.mask=rgba[:,:,3]>115
        self.depth=np.array(Image.open(loc/(kind+'-depth.png')),dtype='f4')/65535.
        self.h,self.w=self.mask.shape
        self.sdf=ndi.distance_transform_edt(self.mask)-ndi.distance_transform_edt(~self.mask)
        near=ndi.distance_transform_edt(~self.mask,return_distances=False,return_indices=True)
        self.rgb=self.rgb[tuple(near)]
        self.depth=self.depth[tuple(near)]
    def sample(self,u,v):
        coords=np.array(np.broadcast_arrays(np.clip(v,0,1)*(self.h-1),np.clip(u,0,1)*(self.w-1)))
        dist=ndi.map_coordinates(self.sdf,coords,order=1,mode='nearest')
        depth=ndi.map_coordinates(self.depth,coords,order=1,mode='nearest')
        return dist,depth
    def profile(self,v):
        ok=self.mask.any(1)
        lo=self.mask.argmax(1);hi=self.w-1-self.mask[:,::-1].argmax(1)
        iy=np.clip(v,0,1)*(self.h-1)
        return tuple(np.interp(iy,np.flatnonzero(ok),t[ok])/(self.w-1) for t in (lo,hi))

def recolor(image,game,light_source):
    """Exchange the enamel/stone while keeping metal, glass and existing engraved light values."""
    colors={'veil':([25,63,72],[236,221,186]),'synchro':([92,37,35],[239,220,175]),
            'paradox':([77,35,92],[233,219,208]),'umbra':([33,73,71],[225,211,183]),'echo':([37,63,57],[228,207,166])}
    rgb=image.astype('f4')/255;r,g,b=rgb.transpose(2,0,1)
    lum=.24*r+.63*g+.13*b
    sat=(rgb.max(2)-rgb.min(2))/np.maximum(.025,rgb.max(2))
    def ramp(x,a,b):
        t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
    dark,light=np.array(colors[game],dtype='f4')/255
    if light_source:
        # Saturated yellow hardware and cool opal lenses keep their identity.
        weight=1-ramp(sat,.35,.64)
        if game=='paradox':weight*=1-ramp(r-g,.10,.26)
        if game=='veil':weight*=1-ramp(b-r+.043,.035,.15)
        value=.35+.95*lum**1.25
        replacement=dark*value[:,:,None]+np.maximum(lum-.79,0)[:,:,None]*.79
    else:
        if game=='paradox':hue=ramp(b-g,.015,.11)
        elif game=='synchro':hue=ramp(r-g,.016,.095)*(1-ramp(g-b,.09,.21))
        else:hue=1-ramp(r-b,.014,.17)
        weight=hue*(1-ramp(lum,.55,.86))
        value=np.clip(.15+.80*np.sqrt(np.clip(lum/.38,0,1.4)),0,1.05)
        replacement=light*value[:,:,None]
    mixed=rgb*(1-weight[:,:,None])+replacement*weight[:,:,None]
    return np.uint8(np.clip(mixed*255,0,255))

def high_relief(field,axis,drawing,w,h,elevation,lo,hi):
    """Fit the photographed relief in the third camera, including the forehead and muzzle."""
    x,y,z=np.meshgrid(*axis,indexing='ij',sparse=True)
    sine,cosine=np.sin(elevation),np.cos(elevation)
    screen=y*sine+z*cosine
    towards=z*sine-y*cosine
    n=len(axis[2])
    ix,iy,iz=np.where(field>0)
    row=np.clip(np.rint((screen[0,iy,iz]-lo)/(hi-lo)*(n-1)).astype(int),0,n-1)
    near=np.full((len(axis[0]),n),-np.inf)
    np.maximum.at(near,(ix,row),towards[0,iy,iz])
    qx=axis[0][:,None]/w+.5
    qy=np.linspace(0,1,n)[None,:]
    silhouette,raw=drawing.sample(qx,1-qy)
    used=np.isfinite(near)&(silhouette>3)
    lift=np.broadcast_to(qy,near.shape)
    coefficients=np.column_stack((np.ones(used.sum()),raw[used],lift[used]))
    distances=near[used]
    fit=np.linalg.lstsq(coefficients,distances,rcond=None)[0]
    for _ in range(2):
        residual=distances-coefficients@fit
        keep=np.abs(residual)<np.percentile(np.abs(residual),85)
        fit=np.linalg.lstsq(coefficients[keep],distances[keep],rcond=None)[0]
    projection=np.clip((screen-lo)/(hi-lo),0,1)
    edge,depth=drawing.sample(x/w+.5,1-projection)
    photographed=fit[0]+max(0,fit[1])*depth+fit[2]*projection
    limit=photographed+h*.046-towards
    return np.minimum(field,np.where((edge>2)&(z>h*.20),limit,field))

def build(game,kind,config):
    front=View(game,'front',kind);side=View(game,'side',kind);high=View(game,'high',kind)
    master_height=Image.open(CACHE/game/'front'/'king.png').height
    h=front.h/master_height*config.get('king_height',1.40)
    w=h*front.w/front.h;d=h*side.w/side.h
    loc=CACHE/game/'meshes';loc.mkdir(exist_ok=True,parents=True)
    spec=config['sculpts'].get(kind,{})
    d*=spec.get('depth',1)
    # Samples on all borders must be outside the solid.
    n=spec.get('resolution',config.get('resolution',184))
    scale=h/n
    axis=[np.arange(-rad/2-3*scale,rad/2+3.1*scale,scale,dtype='f4') for rad in (w,d)]
    axis.append(np.arange(-3*scale,h+3.1*scale,scale,dtype='f4'))
    x,y,z=np.meshgrid(*axis,indexing='ij',sparse=True)
    u,v=x/w+.5,1-z/h
    su=y/d+.5
    fm,fd=front.sample(u,v);sm,sd=side.sample(su,v)
    xmin,xmax=front.profile(v);ymin,ymax=side.profile(v)
    cx=((xmin+xmax)/2-.5)*w;rx=np.maximum((xmax-xmin)*w/2,scale*.6)
    cy=((ymin+ymax)/2-.5)*d;ry=np.maximum((ymax-ymin)*d/2,scale*.6)
    power=spec.get('power',2.55)
    relief=spec.get('relief',.28)
    yn=np.abs(y-cy)/(ry*(1-relief+relief*fd))
    xn=np.abs(x-cx)/(rx*(1-relief*.6+relief*.6*sd))
    # Fit the near surface to the measured relief instead of extruding every
    # tooth and rivet in the profile across the entire width of a figure.
    sx=ndi.gaussian_filter1d(rx,max(1.0,n*.023),axis=-1,mode='nearest')+scale*1.6
    sy=ndi.gaussian_filter1d(ry,max(1.0,n*.023),axis=-1,mode='nearest')+scale*1.6
    broad=(1-(np.abs(x-cx)/sx)**power-(np.abs(y-cy)/sy)**power)*np.minimum(sx,sy)/power
    relief_y=d*(.205+.325*fd)+scale
    relief_x=w*(.242+.31*sd)+scale
    envelope=np.minimum(relief_y-np.abs(y-cy),relief_x-np.abs(x-cx))
    rounded=(1.-xn**power-yn**power)*np.minimum(rx,ry)/power
    field=np.minimum.reduce(np.broadcast_arrays(fm*w/front.w,sm*d/side.w,broad+scale*1.7,envelope,rounded+scale*1.7))
    # Register the third silhouette to the current solid at the drawing's true
    # camera elevation, using an enclosing orthographic projection and pixel margin.
    ang=np.deg2rad(config['elevation'])
    occupied=np.where(field>0)
    cast=axis[2][occupied[2]]*np.cos(ang)+axis[1][occupied[1]]*np.sin(ang)
    lo,hi=np.percentile(cast,[.015,99.985])
    projected=z*np.cos(ang)+y*np.sin(ang)
    hm,hd=high.sample(u,1-(projected-lo)/(hi-lo))
    field=np.minimum(field,hm*w/high.w+scale*spec.get('high_margin',4.5))
    if kind=='knight':
        relief_face=cy-ry*(.29+.79*fd)
        relief_side=cx+rx*(.47+.61*sd)
        carved=np.minimum(field,np.minimum(y-relief_face,relief_side-x))
        field=np.where(z>h*.22,carved,field)
        field=high_relief(field,axis,high,w,h,ang,lo,hi)
    if game=='synchro' and kind=='knight':
        # The bronze flywheel stands out from the clockwork body on an axle.
        # Leave a recessed, shaded backplate behind its physical spokes.
        rim=np.sqrt((x-.133*w)**2+(z-.419*h)**2)
        recess=(rim<.181*h)&(y<.014*d)
        field=np.where(recess,np.minimum(field,-scale),field)
    if spec.get('preserve_profiles'):
        # The lyre has thin lateral arms; the portal has deep end pillars. Preserve
        # their visible contours with rounded ribs in the appropriate plane.
        # The elevated study cannot erase their front edges or the bottom plinth.
        sidewall=np.minimum(sm*d/side.w,rx*(.21+.32*sd)-np.abs(x-cx))
        frontwall=np.minimum(fm*w/front.w,ry*(.23+.32*fd)-np.abs(y-cy))
        ribs=np.minimum(np.maximum(sidewall,frontwall),np.minimum(fm*w/front.w,sm*d/side.w))
        field=np.maximum(field,ribs)
        plinth=(1-(np.abs(x-cx)/rx)**4-(np.abs(y-cy)/ry)**4)*np.minimum(rx,ry)/4
        field=np.maximum(field,np.minimum(np.minimum(plinth,h*.155-z),np.minimum(fm*w/front.w,sm*d/side.w)))
    field=np.minimum(field,np.minimum(z,h-z))
    if game=='veil' and kind=='rook':
        # The frontal drawing specifies a blind arch, interior stairs and continuous side walls.
        # Cut an internal stairwell from the front only, then restore the closed flank and rear wall.
        gate=(z/h>.195)&(z/h<.586)
        hallway=(np.abs(x)<.248*w)&gate
        recess=hallway&(y>-.55*d)&(y<.22*d)
        field=np.where(recess,np.minimum(field,-.6*scale),field)
        rear=np.minimum(np.minimum((.32*w-np.abs(x)),y-.22*d),np.minimum(.42*d-y,np.minimum(z-h*.19,h*.578-z)))
        # Keep the new rear wall strictly inside both reference outlines.
        rear=np.minimum(np.minimum(rear,sm*d/side.w),broad)
        field=np.maximum(field,rear)
    if game=='paradox' and kind=='rook':
        # The separated stone rails rest on two metal pins of different heights.
        for center,lo,hi in ((-.352,.390,.524),(.299,.634,.756)):
            pin=(np.abs(x/w-center)<.059)&(z/h>lo)&(z/h<hi)
            field=np.where(pin,np.minimum(field,-scale),field)
    if game=='echo' and kind=='rook':
        # Recess the cabinet in front of its backboard. Three individually bored
        # organ pipes sit inside this space, behind the cabinet's side cheeks.
        mouth=(np.abs(x)<.286*w)&(z/h>.399)&(z/h<.883)&(y<.143*d)
        field=np.where(mouth,np.minimum(field,-scale),field)
    if game=='umbra' and kind=='bishop':
        # The lancets are open passages with a central mullion. Reflections in
        # the reference shadow must not become stone in the two narrow windows.
        for center in (-.122,.122):
            gap=np.abs(x/w-center)/.062
            top=.554+.043*(1-np.minimum(gap,1))
            window=(gap<1)&(z/h>.229)&(z/h<top)
            field=np.where(window,np.minimum(field,-scale),field)
    if game=='echo' and kind=='queen':
        # The dark space between the four strings is air. The mask of a polished
        # wire can include the photographic backdrop; cut this narrow window in 3D.
        soundboard=h*(.521-.051*np.minimum(1,np.abs(x/w)/.18)**2)
        aperture=(np.abs(x)<.168*w)&(z>soundboard)&(z<.850*h)
        field=np.where(aperture,np.minimum(field,-scale),field)
    if game=='synchro' and kind=='king':
        field=np.minimum(field,h*.856-z)
    if game=='veil' and kind=='king':
        field=np.minimum(field,h*.831-z)
    # Light regularisation, under one voxel, removes mask sampling chatter along long brass edges.
    field=ndi.gaussian_filter(field.astype('f4'),.58)
    components,n=ndi.label(field>0)
    if n>1:
        counts=np.bincount(components.ravel())
        discard=counts<max(28,counts[1:].max()*.003)
        discard[0]=False
        field[discard[components]]=-scale
    verts,faces=surface_nets(field,axis)
    np.savez_compressed(loc/(kind+'.npz'),v=verts,f=faces,dims=[w,d,h])
    source_light=KINDS.index(kind)%2==0
    for viewname,view in [('front',front),('side',side),('high',high)]:
        for side_name in ('w','b'):
            data=view.rgb if (side_name=='w')==source_light else recolor(view.rgb,game,source_light)
            Image.fromarray(data).save(loc/(kind+'-'+viewname+'-'+side_name+'.png'))
    print(game,kind,len(verts),len(faces),np.round((w,d,h),3),flush=True)

if __name__=='__main__':
    arg=argparse.ArgumentParser();arg.add_argument('game');arg.add_argument('kinds',nargs='*')
    a=arg.parse_args();cfg=json.loads((ROOT/'games/chess'/a.game/'art/studies.json').read_text())
    for k in a.kinds or KINDS:build(a.game,k,cfg)
