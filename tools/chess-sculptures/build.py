"""Generate the actual game GLB, studio photograph, and transparent 2D portraits in Blender."""
import argparse
import importlib
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from workshop import Bench, KINDS, palette, rgb

parser=argparse.ArgumentParser()
parser.add_argument("game",choices=("veil","synchro","paradox","umbra","echo"))
parser.add_argument("--only",choices=("models","studio","icons","all"),default="all")
args=parser.parse_args(sys.argv[sys.argv.index("--")+1:])
import json
game=HERE.parents[1]/"games"/"chess"/args.game
art=game/"art"
icons=game/"public"/"assets"/args.game/"sculpted-v1"
# Hand-sculpted clockwork has its own measured source and photograph setup.
if args.game=="synchro":
    import shutil
    import subprocess
    studio=HERE.parents[1]/".qa"/"clockwork"/"studio"
    def clock_job(script, *arguments):
        subprocess.run([bpy.app.binary_path,"-b","-t","4","--python-exit-code","1","-P",
                        str(art/script),"--",*map(str,arguments)],check=True)
    if args.only in ("models","all"):
        clock_job("sculpt-clockwork.py","--output",art/"pieces.glb")
    if args.only in ("studio","all"):
        clock_job("photograph-clockwork.py","--output",studio)
        shutil.copyfile(studio/"front.webp",art/"studio.webp")
    if args.only in ("icons","all"):
        clock_job("photograph-clockwork.py","--portraits","--output",icons)
    sys.exit(0)
if args.game == 'paradox':
    # This set was recut from the archived elevations. Keep the existing
    # build entry points tied to the same solids and material as the game.
    import runpy
    from shutil import copyfile
    studio=HERE.parents[1]/'.qa'/'paradox-workshop'
    if args.only in ('models','all'):
        sys.argv=['blender','--','--blend',str(art/'paradox.blend')]
        runpy.run_path(str(art/'sculpt.py'),run_name='__main__')
    if args.only in ('studio','all'):
        sys.argv=['blender','--','--output',str(studio)]
        runpy.run_path(str(art/'photograph.py'),run_name='__main__')
        copyfile(studio/'front.webp',art/'studio.webp')
    if args.only in ('icons','all'):
        sys.argv=['blender','--','--portraits','--output',str(icons)]
        runpy.run_path(str(art/'photograph.py'),run_name='__main__')
    sys.exit(0)

art.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
profile=art/"studies.json"
sculpted=profile.is_file()
if sculpted:
    config=json.loads(profile.read_text())
    if config.get("workshop"):
        import runpy
        import shutil
        def run(path, arguments):
            sys.argv=[str(path), "--", *map(str,arguments)]
            runpy.run_path(str(path),run_name="__main__")
        if args.only in ("models","all"):
            run(art/config["workshop"]["builder"],[])
        if args.only in ("studio","all"):
            views=HERE.parents[1]/".qa"/"atelier"/args.game/"views"
            run(art/"photograph.py",["--output",views])
            shutil.copyfile(views/"front.webp",art/"studio.webp")
        if args.only in ("icons","all"):
            run(art/"photograph.py",["--output",icons,"--portraits"])
        raise SystemExit(0)
    from atelier.finish import make_models
    pieces=make_models(args.game,config,HERE.parents[1])
    backdrop=config["backdrop"]
else:
    design=importlib.import_module(args.game)
    backdrop=design.BACKDROP
    mats={side:palette(side,paint) for side,paint in design.PAINT.items()}
    pieces={}
    for index,kind in enumerate(KINDS,1):
        b=Bench(mats["w"])
        design.foot(b,index)
        getattr(design,kind)(b)
        white=b.join("w_"+kind)
        pieces["w",kind]=white
        dark=white.copy()
        dark.name="b_"+kind
        bpy.context.collection.objects.link(dark)
        for slot in dark.material_slots:
            role=slot.material.name.split("_",1)[1]
            slot.link="OBJECT"
            slot.material=mats["b"][role]
        pieces["b",kind]=dark

if args.only in ("models","all"):
    bpy.ops.export_scene.gltf(filepath=str(art/"pieces.glb"),export_format="GLB",
                              export_texcoords=sculpted,export_tangents=False,export_normals=True,
                              export_animations=False,export_cameras=False,export_lights=False,
                              export_extras=False,export_yup=True)
    if args.only=="models":sys.exit(0)

s=bpy.context.scene
s.render.engine="CYCLES"
s.cycles.samples=24
s.cycles.use_denoising=True
s.cycles.max_bounces=4
s.render.resolution_percentage=100
s.render.threads_mode="FIXED"
s.render.threads=5
s.world=bpy.data.worlds.new("Studio ambience")
s.world.use_nodes=True
s.world.node_tree.nodes["Background"].inputs[0].default_value=(.78,.82,.86,1)
s.world.node_tree.nodes["Background"].inputs[1].default_value=.40
s.view_settings.view_transform="AgX"
s.view_settings.look="AgX - Medium High Contrast"
s.render.image_settings.file_format="WEBP"
s.render.image_settings.quality=95

def point(ob,target):ob.rotation_euler=(Vector(target)-ob.location).to_track_quat("-Z","Y").to_euler()
def softbox(name,xyz,power,size,color):
    bpy.ops.object.light_add(type="AREA",location=xyz)
    o=bpy.context.object;o.name=name;o.data.energy=power;o.data.shape="DISK";o.data.size=size
    o.data.color=color;point(o,(0,0,.54))

softbox("Large warm window",(-3.2,-4.1,5.4),440,5,(1,.91,.80))
softbox("Cool fill",(3.1,-3.0,2.9),255,4.0,(.78,.89,1))
softbox("Edge light",(1.2,2.8,4.1),410,3.8,(1,.95,.87))
bpy.ops.object.camera_add()
cam=bpy.context.object;s.camera=cam;cam.data.type="ORTHO";cam.data.clip_start=.01

if args.only in ("studio","all"):
    widths=[pieces["w",kind].dimensions.x for kind in KINDS]
    spacing=.070 if sculpted else .91
    total=sum(widths)+spacing*(len(widths)-1) if sculpted else 5.52
    edge=-total/2
    for i,kind in enumerate(KINDS):
        show="w" if i%2==0 else "b"
        for side in ("w","b"):
            o=pieces[side,kind];o.hide_render=side!=show
            o.location=((edge+widths[i]/2) if sculpted else spacing*(i-2.5),0,0)
            for child in o.children:child.hide_render=o.hide_render
            o.rotation_euler.z=0
        edge+=widths[i]+spacing
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.003))
    floor=bpy.context.object
    paint=bpy.data.materials.new("Seamless backdrop")
    paint.use_nodes=True
    shader=paint.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value=rgb(backdrop)
    shader.inputs["Roughness"].default_value=.79
    floor.data.materials.append(paint)
    cam.location=(0,-8.8,.96) if sculpted else (.55,-8.4,2.38)
    point(cam,(0,0,.69));cam.data.ortho_scale=total*1.065 if sculpted else 5.52
    s.render.resolution_x=1560;s.render.resolution_y=round(1560*1.68/cam.data.ortho_scale) if sculpted else 664
    s.render.film_transparent=False;s.render.image_settings.color_mode="RGB"
    s.render.filepath=str(art/"studio.webp")
    bpy.ops.render.render(write_still=True)
    floor.hide_render=True

if args.only in ("icons","all"):
    icons.mkdir(parents=True,exist_ok=True)
    s.render.resolution_x=s.render.resolution_y=704
    s.cycles.samples=12
    s.render.film_transparent=True
    s.render.image_settings.color_mode="RGBA"
    # Frame the actual projected mesh, including the knight's muzzle and open crowns.
    target=Vector((0,0,0))
    direction=Vector((0,-7.3,3.85)).normalized()
    cam.location=direction*8;point(cam,target)
    bpy.context.view_layer.update()
    inv=cam.rotation_euler.to_matrix().transposed()
    for obj in pieces.values():
        obj.hide_render=True;obj.location=(0,0,0);obj.rotation_euler.z=0
        for child in obj.children:child.hide_render=True
    for (side,kind),obj in pieces.items():
        obj.hide_render=False
        for child in obj.children:child.hide_render=False
        bpy.context.view_layer.update()
        points=[inv @ (part.matrix_world @ v.co) for part in (obj,*obj.children_recursive) if part.type=="MESH" for v in part.data.vertices]
        x=[v.x for v in points];y=[v.y for v in points]
        center=cam.rotation_euler.to_matrix() @ Vector(((max(x)+min(x))/2,(max(y)+min(y))/2,0))
        cam.location=center+direction*8
        coverage={"pawn":.78,"knight":.88,"bishop":.90,"rook":.83,"queen":.91,"king":.94}
        cam.data.ortho_scale=max(max(x)-min(x),max(y)-min(y))/coverage[kind]
        s.render.filepath=str(icons/(side+"-"+kind+".webp"))
        bpy.ops.render.render(write_still=True)
        obj.hide_render=True
        for child in obj.children:child.hide_render=True
