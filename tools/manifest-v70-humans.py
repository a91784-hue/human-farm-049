from pathlib import Path
import hashlib,json,struct
folder=Path('v70/assets/humans')
urls={
'sit-down.glb':'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xyz/m_sit_down_chair_01.max.fbx',
'adult-male.glb':'https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb/resolve/main/objects/medical-male-01/medical-male-01.glb',
'adult-female.glb':'https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb/resolve/main/objects/medical-female-01/medical-female-01.glb',
'idle.glb':'https://huggingface.co/datasets/codepawl/rocketbox-motions-glb/resolve/main/engine/m-idle-breathe-01/m-idle-breathe-01.glb',
'sit.glb':'https://huggingface.co/datasets/codepawl/rocketbox-motions-glb/resolve/main/engine/m-sit-chair-breathe-01/m-sit-chair-breathe-01.glb',
'walk.glb':'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xy/m_walk_neutral.max.fbx'}
files=[]
for path in sorted(folder.glob('*.glb')):
 raw=path.read_bytes();n=struct.unpack_from('<I',raw,12)[0];d=json.loads(raw[20:20+n])
 files.append(dict(file=path.name,bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),source=urls.get(path.name),extensions=d.get('extensionsUsed',[]),meshes=len(d.get('meshes',[])),skinJoints=[len(s['joints']) for s in d.get('skins',[])],images=len(d.get('images',[])),animations=[a.get('name') for a in d.get('animations',[])]))
(folder/'manifest.json').write_text(json.dumps(dict(author='Rocketbox Studios',copyright='Copyright (c) 2020 Microsoft',license='MIT',conversion='codepawl GLB; official neutral walk basis retarget',files=files,totalTransferBytes=sum(f['bytes'] for f in files)),indent=2)+'\n')
