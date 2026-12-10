"""Run with blender -b --factory-startup --python packages/chess-match/art/build.py."""
from pathlib import Path
import sys
import bpy

sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
from workshop import finish, start_materials
import exchange
import loom
import theatre
import cabinets

root = here.parents[2]
for game, workshop in [('market',exchange), ('seam',loom), ('impostor',theatre)]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    start_materials()
    for kind in ['pawn','knight','bishop','rook','queen','king']:
        workshop.plinth(kind)
        getattr(workshop,kind)()
        finish(kind)
    {'market':cabinets.exchange,'seam':cabinets.loom,'impostor':cabinets.theatre}[game]()
    finish('cabinet')
    output = root / 'games' / 'chess' / game / 'art' / (game + '-set.glb')
    output.parent.mkdir(exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True,
        export_texcoords=False, export_tangents=False, export_animations=False, export_extras=False)
    print('Authored set',game,output.stat().st_size)
