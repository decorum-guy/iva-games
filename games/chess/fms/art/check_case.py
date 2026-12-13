"""Re-import both pawns. Reject clipped bags, even when a mesh sits entirely inside another."""
from pathlib import Path
import bpy
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(__file__).with_name("pieces.glb")))
bpy.context.view_layer.update()


def mesh(root):
    vertices, faces = [], []
    for obj in (root, *root.children_recursive):
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(offset + i for i in t.vertices) for t in obj.data.loop_triangles)
    assert vertices and faces, root.name
    return vertices, BVHTree.FromPolygons(vertices, faces, all_triangles=True)


for color in "wb":
    parts = {k: mesh(bpy.data.objects[color + "_pawn_" + k])
             for k in ("body", "sleeve", "hand", "luggage", "handle")}
    # Strict horizontal separating plane for the traveler and bag above the stepped base.
    case = parts["luggage"][0]
    stem = [v for v in parts["body"][0] if v.z >= .22]
    gap = min(v.x for v in case) - max(v.x for v in stem)
    print("minimum lateral clearance", color, gap)
    assert gap > .006
    assert max(abs(v.x) for v in case) < .40
    span = [max(v[i] for v in case) - min(v[i] for v in case) for i in (0,1)]
    assert span[1] > 1.65 * span[0], "case must run alongside the body"
    print("case across / along", *span)
    for part in ("luggage","handle"):
        for other in ("body","sleeve","hand"):
            va, a = parts[part]
            vb, b = parts[other]
            hits = a.overlap(b)
            distance = min(min(b.find_nearest(v)[3] for v in va), min(a.find_nearest(v)[3] for v in vb))
            print(color,part,other,"overlap",len(hits),"nearest vertex to surface",round(distance,7))
            assert not hits and distance > .0001
    assert parts["handle"][1].overlap(parts["luggage"][1])
    assert parts["hand"][1].overlap(parts["sleeve"][1])
