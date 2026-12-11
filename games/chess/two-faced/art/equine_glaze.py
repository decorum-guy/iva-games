"""Bisque underglaze registered to the two horse profiles in the original plate."""
from functools import lru_cache
from pathlib import Path
import bpy
import numpy as np

@lru_cache(maxsize=1)
def source():
    image=bpy.data.images.load(str(Path(__file__).with_name('concept.png')),check_existing=True)
    pixels=np.empty(len(image.pixels),dtype=np.float32);image.pixels.foreach_get(pixels)
    width,height=image.size
    colors=pixels.reshape(height,width,4)[::-1,:,:3]
    lin=np.where(colors<.04045,colors/12.92,((colors+.055)/1.055)**2.4)
    luma=.2126*lin[:,:,0]+.7152*lin[:,:,1]+.0722*lin[:,:,2]
    reach=9; n=2*reach+1
    integral=np.pad(np.pad(luma,reach,mode='edge'),((1,0),(1,0))).cumsum(0).cumsum(1)
    local=(integral[n:,n:]-integral[:-n,n:]-integral[n:,:-n]+integral[:-n,:-n])/(n*n)
    return luma,local

def slip(bust,material,small,dark,connect=True):
    # Lighting is calculated by Blender/Three on real geometry. The photograph
    # supplies the slip accents below the cheekbone, on the nasal bone and lids.
    lum,local=source()
    color=bust.data.color_attributes.new(name='Equine underglaze',type='BYTE_COLOR',domain='POINT')
    if connect:
        node=material.node_tree.nodes.new('ShaderNodeVertexColor');node.layer_name=color.name
        bsdf=material.node_tree.nodes.get('Principled BSDF')
        material.node_tree.links.new(node.outputs['Color'],bsdf.inputs['Base Color'])
    if dark:
        base=(.240,.099,.113) if small else (.064,.019,.035)
    else:
        base=(.55,.29,.32) if small else (.73,.56,.45)
    for vertex in bust.data.vertices:
        x,_,z=vertex.co
        u=316+x/.00148;v=445-(z-.40)/.00148
        cx=round(304+u/1.6);cy=round(149+v/1.6)
        mean=max(.004,float(local[cy,cx])); ink=float(lum[cy,cx])
        # Do not fire reflections or the studio floor into the porcelain.
        high=min(1.38,max(.48,(ink/mean)**.44))
        luminance=min(1.29,max(.58,(mean/(.104 if small else .023))**.35))
        wash=high*luminance
        strength=min(1.,max(0.,(398-v)/35))
        if not dark:strength*=.78
        wash=1+(wash-1)*strength
        color.data[vertex.index].color=(*[min(1,c*wash) for c in base],1)
