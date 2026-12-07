"""Build the isolated CHAPTER 01–03 entry; preserved versions are not rewritten."""
import json
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path


class IdCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []

    def handle_starttag(self, tag, attrs):
        self.ids.extend(value for name, value in attrs if name == 'id')


root = Path(__file__).resolve().parent
version = '20261207.37'
fragment = (root / 'v35/chapter01/ui.html').read_text(encoding='utf-8')
collector = IdCollector()
collector.feed(fragment)
duplicates = [name for name, count in Counter(collector.ids).items() if count > 1]
if duplicates:
    raise ValueError('Duplicate UI IDs: ' + ', '.join(duplicates))
required = {'canvas', 'title-screen', 'end-screen', 'dev-panel', 'dev-readout', 'perf-result',
            'fov', 'film', 'vignette', 'grain', 'breathing', 'device-screen', 'device-title',
            'device-copy', 'device-feed', 'device-image', 'device-next', 'device-close', 'archive-screen',
            'archive-copy', 'archive-image', 'archive-close', 'dev-chapter03', 'dev-monitor', 'dev-archive',
            'dev-unlock', 'dev-exit', 'perf-route'}
missing = required - set(collector.ids)
if missing:
    raise ValueError('Missing UI IDs: ' + ', '.join(sorted(missing)))
if '\ufffd' in fragment:
    raise ValueError('The UTF-8 UI contains replacement characters.')

imports = {f'room-module-{i}': f'./src/room-module-{i}.js' for i in range(2, 27)}
importmap = json.dumps({'imports': imports})
html = f'''<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="description" content="인간 사육장 — 실험체 049. 기상, 존재하지 않는 복도, 관찰 기록. CHAPTER 01–03.">
  <title>인간 사육장 — CHAPTER 01–03</title>
  <link rel="stylesheet" href="./v35/chapter01/ui.css?v={version}">
  <script type="importmap">{importmap}</script>
</head>
<body>
{fragment}
<script type="module" src="./v35/chapter01/game.js?v={version}"></script>
</body>
</html>
'''
(root / 'chapter03.html').write_text(html, encoding='utf-8')
print(f'Built chapter03.html (CHAPTER 01-03); {len(collector.ids)} unique UI IDs.')

