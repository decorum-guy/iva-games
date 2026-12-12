"""Run with blender -b --factory-startup --python packages/chess-match/art/build.py."""
import argparse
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
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('game', nargs='?', choices=('market', 'seam', 'impostor'))
source = parser.add_mutually_exclusive_group()
source.add_argument('--resculpt', action='store_true', help='Regenerate the editable source from its modelling recipe')
source.add_argument('--from-blend', type=Path, help='Export a saved workshop')
parser.add_argument('--output', type=Path)
options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
if not options.game and (options.output or options.from_blend or options.resculpt):
    parser.error('Choose one game when overriding its source or output')
for game, workshop in [('market',exchange), ('seam',loom), ('impostor',theatre)]:
    if options.game and options.game != game:
        continue
    art = root / 'games' / 'chess' / game / 'art'
    cabinet = {'market': cabinets.exchange, 'seam': cabinets.loom, 'impostor': cabinets.theatre}[game]
    if (art / 'workshop.json').is_file():
        import cabinet_workshop
        cabinet_workshop.build(game, art, workshop, cabinet, options)
        continue
    if options.from_blend or options.resculpt:
        parser.error('This game has no editable workshop yet')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    start_materials()
    for kind in ['pawn','knight','bishop','rook','queen','king']:
        workshop.plinth(kind)
        getattr(workshop,kind)()
        finish(kind)
    cabinet()
    finish('cabinet')
    output = options.output or art / (game + '-set.glb')
    output.parent.mkdir(exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True,
        export_texcoords=False, export_tangents=False, export_animations=False, export_extras=False)
    print('Authored set',game,output.stat().st_size)
