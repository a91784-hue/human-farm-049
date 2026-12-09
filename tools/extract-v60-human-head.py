"""Reproduce the CC0 anatomical head derivative, without including MakeHuman code.

Usage: python tools/extract-v60-human-head.py /path/to/base.obj
If no path is given, downloads the official asset into the OS temporary directory.
"""
from pathlib import Path
import hashlib
import json
import sys
import tempfile
import urllib.request

SOURCE = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/3dobjs/base.obj'
source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.gettempdir()) / 'human-farm-makehuman-base.obj'
if not source.exists():
    source.write_bytes(urllib.request.urlopen(SOURCE, timeout=30).read())
data = source.read_bytes()
vertices, faces, group = [], [], ''
for line in data.decode().splitlines():
    tokens = line.split()
    if not tokens:
        continue
    if tokens[0] == 'v':
        vertices.append(tuple(map(float, tokens[1:4])))
    elif tokens[0] == 'g':
        group = tokens[1]
    elif tokens[0] == 'f' and group == 'body':
        face = [int(value.split('/')[0]) - 1 for value in tokens[1:]]
        if all(vertices[index][1] >= 6 for index in face):
            faces.append(face)
used = sorted({index for face in faces for index in face})
mapping = {index: offset for offset, index in enumerate(used)}
positions, indices = [], []
for index in used:
    x, y, z = vertices[index]
    positions.extend([round(x * .105, 6), round(1.452 + (y - 6) * .102, 6), round((z - .5) * .102, 6)])
for face in faces:
    for index in range(1, len(face) - 1):
        indices.extend([mapping[face[0]], mapping[face[index]], mapping[face[index + 1]]])
text = '// MakeHuman Community base.obj head derivative, CC0 1.0. See MAKEHUMAN-CC0.txt.\n'
text += '// Original SHA256: ' + hashlib.sha256(data).hexdigest() + '\n'
text += 'export const HEAD_POSITIONS=' + json.dumps(positions, separators=(',', ':')) + ';\n'
text += 'export const HEAD_INDICES=' + json.dumps(indices, separators=(',', ':')) + ';\n'
output = Path(__file__).resolve().parents[1] / 'v60/shared/assets/makehuman-head.js'
output.write_text(text, encoding='utf-8')
print(f'{len(used)} vertices, {len(indices)//3} triangles -> {output}')
