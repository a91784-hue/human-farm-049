"""Prepare complete authored Rocketbox web GLBs without modifying mesh or image bytes.
Usage: python tools/prepare-v70-human-assets.py INPUT.glb OUTPUT.glb
Unused face morph references are removed. Original compressed binary bytes,
buffers, accessors, normals, skin weights, clothing topology and textures remain.
This deliberately does not repack EXT_meshopt_compression buffer views.
"""
from pathlib import Path
import json
import struct
import sys

def prepare(source, destination):
    raw = Path(source).read_bytes()
    length = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20 + length])
    binary = raw[28 + length:]
    assert any('skin' in node for node in doc['nodes']), 'A complete authored rig is required'
    removed = 0
    for mesh in doc.get('meshes', []):
        mesh.pop('weights', None)
        mesh.pop('extras', None)
        for primitive in mesh['primitives']:
            removed += len(primitive.pop('targets', []))
    for node in doc.get('nodes', []):
        node.pop('weights', None)
    doc['asset']['copyright'] = 'Copyright (c) 2020 Microsoft. MIT License. Rocketbox Studios original art. codepawl GLB conversion. See LICENSE-MICROSOFT.txt.'
    data = json.dumps(doc, separators=(',', ':')).encode()
    data += b' ' * ((-len(data)) % 4)
    output = struct.pack('<4sII', b'glTF', 2, 28 + len(data) + len(binary))
    output += struct.pack('<I4s', len(data), b'JSON') + data
    output += struct.pack('<I4s', len(binary), b'BIN\0') + binary
    target = Path(destination)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(output)
    print(f'{target}: {len(raw):,} -> {len(output):,} bytes; removed {removed} unused morph references')

if __name__ == '__main__':
    prepare(*sys.argv[1:3])
