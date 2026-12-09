import copy,json,struct,hashlib
from pathlib import Path

def strip(source,destination,clip_name):
    raw=Path(source).read_bytes()
    if raw[:4]!=b'glTF':raise ValueError('Not a GLB')
    length,kind=struct.unpack_from('<II',raw,12)
    doc=json.loads(raw[20:20+length]);binary=raw[28+length:]
    if doc.get('extensionsRequired'):raise ValueError('Use uncompressed engine edition')
    anims=copy.deepcopy(doc['animations'])
    anims[0]['name']=clip_name
    accessor_ids=sorted({s[key] for a in anims for s in a['samplers'] for key in ['input','output']})
    accessor_map={old:new for new,old in enumerate(accessor_ids)}
    view_ids=sorted({doc['accessors'][i]['bufferView'] for i in accessor_ids})
    view_map={old:new for new,old in enumerate(view_ids)}
    packed=bytearray();views=[]
    for old in view_ids:
        view=copy.deepcopy(doc['bufferViews'][old]);offset=view.get('byteOffset',0);size=view['byteLength']
        while len(packed)%4:packed.append(0)
        view['buffer']=0;view['byteOffset']=len(packed);view.pop('target',None)
        packed.extend(binary[offset:offset+size]);views.append(view)
    accessors=[]
    for old in accessor_ids:
        acc=copy.deepcopy(doc['accessors'][old]);acc['bufferView']=view_map[acc['bufferView']];accessors.append(acc)
    for anim in anims:
        for sampler in anim['samplers']:
            sampler['input']=accessor_map[sampler['input']];sampler['output']=accessor_map[sampler['output']]
    nodes=copy.deepcopy(doc['nodes'])
    for node in nodes:
        for key in ['mesh','skin','camera','weights']:node.pop(key,None)
    out={'asset':{'version':'2.0','generator':'animation-data extraction from CodePawl Rocketbox engine GLB','copyright':'Copyright (c) 2020 Microsoft; MIT License. Converted by CodePawl.'},'scene':doc.get('scene',0),'scenes':doc['scenes'],'nodes':nodes,'animations':anims,'accessors':accessors,'bufferViews':views,'buffers':[{'byteLength':len(packed)}]}
    js=json.dumps(out,separators=(',',':')).encode()
    js+=b' '*((-len(js))%4);packed.extend(b'\0'*((-len(packed))%4))
    result=struct.pack('<4sII',b'glTF',2,28+len(js)+len(packed))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(packed),0x004e4942)+packed
    Path(destination).write_bytes(result)
    print(json.dumps({'file':destination,'bytes':len(result),'clip':clip_name,'sha256':hashlib.sha256(result).hexdigest(),'channels':len(anims[0]['channels'])}))

if __name__ == '__main__':
    import sys
    if len(sys.argv) != 4:
        raise SystemExit('Usage: python tools/strip-v70-human-animation.py SOURCE.glb OUTPUT.glb CLIP_NAME')
    strip(*sys.argv[1:])
