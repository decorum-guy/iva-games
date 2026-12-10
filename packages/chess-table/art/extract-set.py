"""Export six CC0 Poly Haven sculpts, without the board, textures or repeated pieces."""
import json
from pathlib import Path
import struct

here = Path(__file__).resolve().parent
source = here.parents[2] / 'games/chess/remorse/public/assets/chess'
original = json.loads((source / 'chess_set_1k.gltf').read_text())
raw = (source / original['buffers'][0]['uri']).read_bytes()
data = bytearray()
views, accessors, meshes, nodes = [], [], [], []
model = dict(asset=dict(version='2.0', copyright='Chess Set by Riley Queen, Poly Haven, CC0'),
             scene=0, scenes=[dict(nodes=list(range(6)))], nodes=nodes, meshes=meshes,
             bufferViews=views, accessors=accessors)

def extract(index):
    desc = dict(original['accessors'][index])
    view = dict(original['bufferViews'][desc['bufferView']])
    start = view.get('byteOffset', 0)
    data.extend(bytes(-len(data) % 4))
    view.update(buffer=0, byteOffset=len(data))
    data.extend(raw[start:start + view['byteLength']])
    desc['bufferView'] = len(views)
    views.append(view)
    accessors.append(desc)
    return len(accessors) - 1

for kind in ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']:
    node = next(n for n in original['nodes'] if n['name'].startswith('piece_' + kind + '_white'))
    primitives = []
    for part in original['meshes'][node['mesh']]['primitives']:
        attrs = {key:extract(part['attributes'][key]) for key in ['POSITION','NORMAL']}
        primitives.append(dict(attributes=attrs, indices=extract(part['indices'])))
    nodes.append(dict(name=kind, mesh=len(meshes)))
    meshes.append(dict(primitives=primitives))

data.extend(bytes(-len(data) % 4))
model['buffers'] = [dict(byteLength=len(data))]
meta = json.dumps(model, separators=(',', ':')).encode()
meta += b' ' * (-len(meta) % 4)
(here / 'carved-set.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(data) + len(meta)) +
        struct.pack('<I4s', len(meta), b'JSON') + meta + struct.pack('<I4s', len(data), b'BIN\0') + data)
