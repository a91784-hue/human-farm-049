"""Build the isolated CHAPTER 01–05 external playtest; older entries stay untouched."""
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
version = '20261209.70'
fragment = (root / 'v70/chapter01/ui.html').read_text(encoding='utf-8')
collector = IdCollector()
collector.feed(fragment)
duplicates = [name for name, count in Counter(collector.ids).items() if count > 1]
if duplicates:
    raise ValueError('Duplicate UI IDs: ' + ', '.join(duplicates))
required = {
    'canvas', 'title-screen', 'end-screen', 'dev-panel', 'dev-readout', 'perf-result',
    'fov', 'film', 'vignette', 'grain', 'breathing', 'device-screen', 'device-title',
    'device-copy', 'device-feed', 'device-image', 'device-next', 'device-close',
    'archive-screen', 'archive-copy', 'archive-image', 'archive-close', 'dev-chapter03',
    'dev-monitor', 'dev-archive', 'dev-unlock', 'dev-exit', 'perf-route',
    'video-play', 'video-pause', 'media-preview-status', 'dev-video-file', 'dev-video-url', 'dev-video-apply',
    'dev-video-channel', 'dev-video-status', 'control-hint-flashlight', 'control-hint-run',
    'flashlight-indicator', 'threat-indicator', 'failure-screen', 'failure-copy',
    'retry-checkpoint', 'failure-to-title', 'threat-label', 'dev-prologue', 'dev-prologue-url', 'dev-prologue-apply', 'dev-prologue-status', 'dev-threat', 'dev-chapter04', 'dev-farm-door', 'dev-cell049', 'dev-feed',
    'dev-security', 'dev-lever', 'dev-farm-exit',
    'asset-status', 'end-asset-status', 'detectionAssist', 'book-cover', 'book-cover-placeholder',
    'book-kyobo', 'book-aladin', 'book-yes24', 'dev-chapter05', 'dev-stairs', 'dev-surface-door', 'dev-street', 'dev-pigeons', 'dev-ending',
    'dev-ending-url', 'dev-ending-apply', 'dev-ending-status', 'dev-book-cover-url', 'dev-book-cover-apply', 'dev-book-cover-status',
}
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
  <meta name="description" content="인간 사육장 — 실험체 049. 살아서 나가야 한다. CHAPTER 01–05 외부 플레이 테스트.">
  <title>인간 사육장 | HUMAN FARM</title>
  <link rel="stylesheet" href="./v70/chapter01/ui.css?v={version}">
  <link rel="stylesheet" href="./v70/shared/prologue.css?v={version}">
  <link rel="stylesheet" href="./v70/shared/ending.css?v={version}">
  <script type="importmap">{importmap}</script>
</head>
<body>
{fragment}
<script type="module" src="./v70/chapter01/game.js?v={version}"></script>
</body>
</html>
'''
(root / 'human-farm-next.html').write_text(html, encoding='utf-8')
print(f'Built human-farm-next.html (CHAPTER 01-05); {len(collector.ids)} unique UI IDs.')
