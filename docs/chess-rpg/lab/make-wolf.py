"""Build the patrol wolf and a matching 2D counter.
Run Blender 4.3+ in background with -P docs/chess-rpg/lab/make-wolf.py.
"""
import math
import runpy
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'assets'
crew = runpy.run_path(str(ROOT / 'make-crew.py'))
joint, lacquer, loft, stone, link, shell, wedge, cut, edged_base, key_rot, pack_meshes = (
    crew[name] for name in ('joint', 'lacquer', 'loft', 'stone', 'link', 'shell',
                            'wedge', 'cut', 'edged_base', 'key_rot', 'pack_meshes')
)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start, scene.frame_end = 1, 25

slate = lacquer('Split ash | wolf back', '4a504f')
silver = lacquer('Storm grey | wolf guard fur', '7e8279')
cream = lacquer('Pale jaw', 'b7b2a0')
dark = lacquer('Soot on paws and snout', '262d2e')
gold = lacquer('Pale amber stare', 'e2a94f')
wood = lacquer('Smoke-black carved ash', '453f3c')
copper = lacquer('Oxidised iron band', '9a674d', .4)

root = joint('Ash wolf')
outline = [(1.06*math.cos(i*math.tau/32), .46*math.sin(i*math.tau/32)) for i in range(32)]
edged_base('Bevelled running base', outline, [(0, .91), (.045, 1), (.115, 1), (.155, .87)], wood, root)
edged_base('Inlaid iron seam', outline, [(.060, 1.004), (.080, 1.009)], copper, root)
body = joint('Wolf stride', root, (0, 0, .79))
loft('Long-backed body', 'x', [
    (-.69, 0, -.03, .1, .16), (-.56, 0, -.01, .23, .25), (-.33, 0, .02, .24, .22),
    (-.05, 0, .025, .21, .19), (.24, 0, .055, .25, .29), (.43, 0, .14, .22, .29),
    (.58, 0, .15, .14, .18)], slate, body, 16)
for side in (-1, 1):
    for i in range(5):
        x = .47 - i*.08
        wedge('Cut ruff', (x, side*(.16+i*.014), .28-i*.023),
              (x-.20, side*.245, .064-i*.02), .115, silver, body)

tail = joint('Low tail', body, (-.55, 0, .05))
loft('Bottlebrush tail', 'x', [
    (-.63, .04, -.29, .017, .016), (-.53, .015, -.25, .062, .065),
    (-.36, -.021, -.165, .102, .099), (-.18, -.018, -.081, .099, .095),
    (0, 0, .0, .072, .087)], slate, tail)

legs = []
for fore in (False, True):
    for side in (-1, 1):
        x = .38 if fore else -.45
        shoulder = joint('Running haunch' if not fore else 'Running shoulder', body,
                         (x+.07*side, side*.16, -.005))
        knee = (.064 if not fore else -.036, 0, -.257)
        hock = (-.14 if not fore else -.055, 0, -.46)
        paw = (-.045 if not fore else .038, 0, -.576)
        link('Upper leg', (0, 0, .085), knee, .119 if not fore else .086, .061, silver, shoulder)
        link('Tapered leg', knee, hock, .060, .041, slate, shoulder)
        link('Soot ankle', hock, paw, .042, .045, dark, shoulder)
        stone('Broad paw', paw, (.103, .069, .058), dark, shoulder, sub=1)
        legs.append((shoulder, side if fore else -side))

head = joint('Low angular head', body, (.43, 0, .21))
loft('Long wedge muzzle', 'x', [
    (-.08, 0, .13, .126, .152), (.036, 0, .172, .162, .17), (.191, 0, .15, .145, .132),
    (.293, 0, .09, .109, .084), (.438, 0, .067, .072, .06), (.478, 0, .07, .042, .044)],
     silver, head, 15)
loft('Low white jaw', 'x', [
    (.08, 0, .023, .12, .065), (.237, 0, .011, .114, .048),
    (.36, 0, .015, .082, .035), (.465, 0, .028, .044, .024)], cream, head)
stone('Dark nose', (.479, 0, .078), (.047, .053, .044), dark, head, sub=1)
for side in (-1, 1):
    y = side*.094
    shell('Upright triangular ear', [(-.076, y-side*.064,.23), (.105,y-side*.04,.248),
          (.092,y+side*.066,.231), (-.066,y+side*.069,.22), (-.017,y+side*.039,.438),
          (-.014,y-side*.02,.391)], [(0,1,5),(0,5,4),(1,2,5),(2,4,5),(2,3,4),(3,0,4),(0,3,2,1)],
          slate, head)
    wedge('Undercut brow', (.126, side*.142,.230), (.251, side*.109,.166), .063, slate, head)
    stone('Deep eye', (.206, side*.133, .155), (.049,.026,.028), dark, head, sub=1)
    stone('Amber iris', (.220, side*.149, .157), (.027,.014,.018), gold, head, sub=1)
    cut('Closed jaw', [(.264, side*.098,.039), (.382, side*.068,.036), (.447, side*.045,.046)],
        .007, dark, head)

for frame, swing, lift in [(1, 0, 0), (7, 19, .05), (13, 0, .088), (19, -19, .035), (25, 0, 0)]:
    body.location.z = .79 + lift
    body.keyframe_insert(data_path='location', frame=frame)
    key_rot(head, frame, (0, -swing*.18, 0))
    key_rot(tail, frame, (0, swing*.23, swing*.48))
    for leg, sign in legs:
        key_rot(leg, frame, (0, swing*sign, 0))

pack_meshes()
scene.frame_set(1)
bpy.ops.export_scene.gltf(filepath=str(OUT/'wolf.glb'), export_format='GLB',
    export_animation_mode='ACTIVE_ACTIONS', export_nla_strips_merged_animation_name='Stalk',
    export_anim_slide_to_zero=True, export_yup=True, export_lights=False, export_cameras=False)

scene.render.engine = 'CYCLES'
scene.cycles.samples = 20
scene.world = bpy.data.worlds.new('Overcast ridge')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .52
bpy.ops.object.light_add(type='AREA', location=(1.3, -3, 4.0))
lamp = bpy.context.object
target = Vector((-.06, 0, .72))
lamp.rotation_euler = (target-lamp.location).to_track_quat('-Z', 'Y').to_euler()
lamp.data.energy, lamp.data.size = 298, 3
bpy.ops.object.camera_add(location=(2, -5.4, 2.85))
cam = bpy.context.object
cam.rotation_euler = (target-cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.type, cam.data.ortho_scale = 'ORTHO', 2.40
scene.camera = cam
scene.render.resolution_x = scene.render.resolution_y = 360
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(OUT/'wolf-counter.png')
bpy.ops.render.render(write_still=True)
