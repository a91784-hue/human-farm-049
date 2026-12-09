"""Read-only V70 release audit. Optional --tests runs only the V70 test files.

Checks local deploy paths (including exact case), import-map names, GLB-contained
external URIs, DOM IDs, host state members, terminology and preserved versions.
It does not measure GPU/frame performance, fetch HTTP or approve visual quality.
"""
from __future__ import annotations
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
ENTRY = ROOT / 'human-farm-next.html'
GAME = ROOT / 'v70/chapter01/game.js'


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tests', action='store_true')
    parser.add_argument('--json-output', type=Path)
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    errors, warnings, references = [], [], {}
    bare_imports = set()
    external_urls = set()

    def relative(path: Path) -> str:
        return path.relative_to(ROOT).as_posix() if path.is_relative_to(ROOT) else str(path)

    def check(owner: str, value: str, base: Path) -> None:
        if not value or value.startswith(('data:', 'blob:', '#')):
            return
        if value.startswith(('https:', 'http:', '//')):
            external_urls.add(value)
            return
        value = unquote(urlsplit(value).path)
        if not value:
            return
        # Keep requested spelling: Windows resolve()/realpath() can repair case,
        # which would mask an otherwise real GitHub Pages filename mismatch.
        target = Path(os.path.normpath(str(base / value)))
        key = (owner, value, relative(target))
        if key in references:
            return
        references[key] = target.exists()
        if not target.exists():
            errors.append({'kind': 'missing-file', 'owner': owner, 'reference': value, 'target': relative(target)})
            return
        # A path that works on NTFS may still 404 on case-sensitive Pages/CDN.
        if target.is_relative_to(ROOT):
            parent = ROOT
            for part in target.relative_to(ROOT).parts:
                actual = {child.name for child in parent.iterdir()}
                if part not in actual:
                    errors.append({'kind': 'filename-case', 'owner': owner, 'target': relative(target), 'component': part})
                    break
                parent /= part

    html = ENTRY.read_text(encoding='utf-8-sig')
    game = GAME.read_text(encoding='utf-8-sig')
    import_map = {}
    for block in re.findall(r'<script\s+type="importmap">(.*?)</script>', html, re.S):
        import_map.update(json.loads(block).get('imports', {}))
    for value in re.findall(r'''(?:src|href)=["']([^"']+)["']''', html):
        check(relative(ENTRY), value, ROOT)
    for key, value in import_map.items():
        check('entry import map: ' + key, value, ROOT)
    ids = Counter(re.findall(r'''\bid=["']([^"']+)["']''', html))
    for name, count in ids.items():
        if count > 1:
            errors.append({'kind': 'duplicate-dom-id', 'id': name, 'count': count})

    scripts = list((ROOT / 'v70').rglob('*.js'))
    dynamic_ids = set()
    for path in scripts:
        source = path.read_text(encoding='utf-8-sig')
        dynamic_ids.update(re.findall(r'''\.id\s*=\s*["']([^"']+)["']''', source))
    dom_lookups = set()
    for path in scripts:
        owner, source = relative(path), path.read_text(encoding='utf-8-sig')
        for value in re.findall(r'''(?:\bfrom\s*|\bimport\s*\()["']([^"']+)["']''', source):
            if value.startswith(('.', '/')):
                check(owner, value, path.parent)
            elif not value.startswith(('data:', 'http:', 'https:')):
                bare_imports.add(value)
        for value in re.findall(r'''new URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url''', source):
            check(owner, value, path.parent)
        for value in re.findall(r'''\.href\s*=\s*["']([^"']+)["']''', source):
            check(owner, value, ROOT)
        for value in re.findall(r'''["'](\./v70/[^"']+\.(?:txt|md|png|webp))["']''', source):
            check(owner, value, ROOT)
        if path.name == 'audio.js':
            for value in re.findall(r'''["'](\.{1,2}/[^"']+\.(?:wav|ogg))["']''', source):
                check(owner, value, path.parent)
        for match in re.finditer(r'''(?:\$|getElementById)\(["']([^"']+)["']\)''', source):
            name = match[1]
            dom_lookups.add(name)
            if name not in ids and name not in dynamic_ids:
                optional = source[match.end():match.end()+2] == '?.'
                (warnings if optional else errors).append({'kind': 'dom-id-not-in-entry', 'owner': owner, 'id': name, 'optional': optional})
        if '급이' in source:
            errors.append({'kind': 'terminology', 'owner': owner, 'term': '급이'})
    for name in sorted(bare_imports - import_map.keys()):
        errors.append({'kind': 'unmapped-module', 'module': name})
    template_ids=set(re.findall(r'''\bid=["']([^"']+)["']''', (ROOT/'v70/chapter01/ui.html').read_text(encoding='utf-8-sig')))
    if set(ids)!=template_ids:
        errors.append({'kind':'entry-template-dom-mismatch','entryOnly':sorted(set(ids)-template_ids),'templateOnly':sorted(template_ids-set(ids))})
    for path in (ROOT / 'v70').rglob('*.css'):
        for value in re.findall(r'''url\(\s*["']?([^\)"']+)["']?\s*\)''', path.read_text(encoding='utf-8-sig')):
            check(relative(path), value, path.parent)

    optional_videos = 0
    for name in ('manifest', 'prologue', 'ending'):
        path = ROOT / f'v70/media/{name}.json'
        data = json.loads(path.read_text(encoding='utf-8-sig'))
        for feed in data.get('feeds', [data]):
            value = feed.get('url', '')
            optional_videos += not bool(value)
            check(relative(path), value, path.parent)
    voice_count = 0
    for stem, key in [('voices', 'voices'), ('effects', 'clips')]:
        path = ROOT / f'v70/media/{stem}.json'
        values = json.loads(path.read_text(encoding='utf-8-sig'))[key]
        if stem == 'voices':
            voice_count = len([value for value in values.values() if value])
        for value in values.values():
            check(relative(path), value, path.parent)
    book = ROOT / 'v70/media/book.json'
    book_source = json.loads(book.read_text(encoding='utf-8-sig')).get('cover', {}).get('src', '')
    check(relative(book), book_source, book.parent)
    for path in (ROOT / 'v70/media').glob('*.json'):
        if '급이' in path.read_text(encoding='utf-8-sig'):
            errors.append({'kind': 'terminology', 'owner': relative(path), 'term': '급이'})
    if '급이' in html:
        errors.append({'kind': 'terminology', 'owner': relative(ENTRY), 'term': '급이'})

    models = json.loads((ROOT / 'v70/chapter01/models.json').read_text(encoding='utf-8-sig'))
    for model in models:
        check('runtime flattened models', model['file'].split('/')[-1], ROOT / 'assets')
    for base in ('wood_floor', 'beige_wall_001'):
        for slot in ('diffuse', 'nor_gl', 'rough', 'ao'):
            check('runtime PBR template', f'{base}_{slot}_1k.jpg', ROOT / 'assets')
    for level in ('medium', 'far', 'distant-v32'):
        check('runtime pigeon LOD template', f'pigeon-lod-{level}.json', ROOT / 'assets')

    captive_source = (ROOT / 'v70/shared/captive.js').read_text(encoding='utf-8-sig')
    asset_declaration = re.search(r'CAPTIVE_ASSET_URLS=.*?\[(.*?)\]\.map\(id=>', captive_source)
    human_assets = re.findall(r'''["']([^"']+)["']''', asset_declaration[1]) if asset_declaration else []
    if asset_declaration:
        for spread in re.findall(r'\.\.\.([A-Za-z_$][\w$]*)', asset_declaration[1]):
            declaration = re.search(r'\b(?:const|let|var)\s+' + re.escape(spread) + r'\s*=\s*\[([^\]]*)\]', captive_source)
            if declaration:
                human_assets.extend(re.findall(r'''["']([^"']+)["']''', declaration[1]))
            else:
                errors.append({'kind': 'human-asset-spread-not-recognized', 'identifier': spread})
    if not human_assets:
        errors.append({'kind': 'human-asset-manifest-not-recognized'})
    for name in human_assets:
        check('runtime human asset template', name+'.glb', ROOT / 'v70/assets/humans')
    glb_count = 0
    for path in (ROOT / 'v70').rglob('*.glb'):
        data = path.read_bytes()
        if len(data) < 20 or data[:4] != b'glTF' or struct.unpack_from('<I', data, 4)[0] != 2 or struct.unpack_from('<I', data, 8)[0] != len(data):
            errors.append({'kind': 'invalid-glb-header', 'owner': relative(path)})
            continue
        length, kind = struct.unpack_from('<II', data, 12)
        if kind != 0x4E4F534A:
            errors.append({'kind': 'missing-glb-json', 'owner': relative(path)})
            continue
        manifest = json.loads(data[20:20+length].decode('utf-8').rstrip('\0 '))
        for item in manifest.get('images', []) + manifest.get('buffers', []):
            check(relative(path), item.get('uri', ''), path.parent)
        glb_count += 1

    # Execute only the pure chapter-state factories, then compare actual exported
    # instance members with the host's accesses. No game/DOM/browser is executed.
    state_code = """
const classes=[['story','chapter01','createChapterState'],['corridorStory','chapter02','createCorridorState'],['controlStory','chapter03','createControlRoomState'],['farmStory','chapter04','createFarmState'],['finalStory','chapter05','createFinalChapterState']];
const result={};for(const [name,chapter,factory]of classes){const module=await import('./v70/'+chapter+'/state.js');result[name]=Object.getOwnPropertyNames(module[factory]());}
console.log(JSON.stringify(result));
"""
    state_run = subprocess.run(['node', '--input-type=module', '-'], input=state_code, cwd=ROOT, text=True, encoding='utf-8', capture_output=True)
    state_members = {}
    if state_run.returncode:
        errors.append({'kind': 'state-api-load-failed', 'detail': state_run.stderr[-2000:]})
    else:
        state_members = json.loads(state_run.stdout)
        for state, member in set(re.findall(r'\b(story|corridorStory|controlStory|farmStory|finalStory)\??\.([A-Za-z_]\w*)', game)):
            if member not in state_members[state]:
                errors.append({'kind': 'unknown-state-member', 'state': state, 'member': member})
    imports=[]
    for declaration,specifier in re.findall(r'''^import\s+(.+?)\s+from\s+["']([^"']+)["'];''',game,re.M):
        names=[]
        if declaration.startswith('{'):
            names=[part.strip().split(' as ')[0].strip() for part in declaration.strip('{} ').split(',') if part.strip()]
        elif not declaration.startswith('*'):
            names=['default']
        imports.append({'specifier':specifier,'names':names})
    link_code="""
import {register} from 'node:module';
register('./tools/node-import-map.mjs',import.meta.url);
const runtime=new URL('./v70/chapter01/game.js',import.meta.url),declarations=DECLARATIONS,failures=[];
for(const item of declarations){try{const spec=item.specifier.startsWith('.')?new URL(item.specifier,runtime).href:item.specifier;const module=await import(spec);for(const name of item.names)if(!(name in module))failures.push({specifier:item.specifier,export:name});}catch(error){failures.push({specifier:item.specifier,error:error.message});}}
console.log(JSON.stringify({declarations:declarations.length,failures}));
""".replace('DECLARATIONS',json.dumps(imports))
    linked=subprocess.run(['node','--input-type=module','-'],input=link_code,cwd=ROOT,text=True,encoding='utf-8',capture_output=True)
    import_links=None
    if linked.returncode:
        errors.append({'kind':'host-module-link-failed','detail':linked.stderr[-2000:]})
    else:
        import_links=json.loads(linked.stdout)
        if import_links['failures']:
            errors.append({'kind':'host-module-link-failed','detail':import_links['failures']})
    preserved = ['v60', 'v50', 'v40', 'v35', 'v33', 'v32', 'human-farm.html', 'playtest.html', 'index.html', 'v2.html', 'chapter01.html', 'chapter03.html', 'chapter04.html', 'directing.html', 'assets', 'src', 'chapter01']
    git = subprocess.run(['git', 'diff', '--name-only', 'HEAD', '--', *preserved], cwd=ROOT, text=True, encoding='utf-8', capture_output=True)
    modified_old = git.stdout.splitlines()
    if git.returncode:
        errors.append({'kind': 'preservation-check-failed', 'detail': git.stderr})
    elif modified_old:
        errors.append({'kind': 'preserved-files-modified', 'files': modified_old})

    tests = None
    if args.tests:
        files = sorted(relative(path) for path in (ROOT / 'tests').glob('v70*.test.js'))
        run = subprocess.run(['node', '--test', '--test-reporter=tap', *files], cwd=ROOT, text=True, encoding='utf-8', capture_output=True)
        output = run.stdout + run.stderr
        def number(key):
            match = re.search(r'^# '+re.escape(key)+r' ([\d.]+)', output, re.M)
            return float(match[1]) if match and '.' in match[1] else int(match[1]) if match else None
        tests = {'files': files, 'returnCode': run.returncode, 'total': number('tests'), 'passed': number('pass'), 'failed': number('fail'), 'durationMs': number('duration_ms')}
        if run.returncode:
            errors.append({'kind': 'test-failure', 'detail': output[-10000:]})
    report = {'build':'V70', 'entry':relative(ENTRY), 'localReferences':len(references), 'javascriptFiles':len(scripts),
        'htmlIds':len(ids), 'staticDomLookups':len(dom_lookups), 'importMapModules':len(import_map), 'hostModuleLinks':import_links, 'stateAPIs':{name:len(members) for name,members in state_members.items()},
        'glbFilesValidated':glb_count, 'humanAssetIds':human_assets, 'configuredVoices':voice_count, 'emptyOptionalVideoURLs':optional_videos,
        'bookCoverConfigured':bool(book_source), 'oldVersionsUnmodified':not modified_old and git.returncode==0, 'tests':tests,
        'errors':errors, 'warnings':warnings, 'limits':['Local reference and source/API audit only; HTTP responses not fetched.', 'No GPU/FPS, visual quality or full-campaign timing claims.']}
    serialized=json.dumps(report,ensure_ascii=False,indent=2)
    print(serialized)
    if args.json_output:
        path=args.json_output if args.json_output.is_absolute() else ROOT/args.json_output
        path.parent.mkdir(parents=True,exist_ok=True);path.write_text(serialized+'\n',encoding='utf-8')
    return 1 if errors else 0


if __name__ == '__main__':
    raise SystemExit(main())
