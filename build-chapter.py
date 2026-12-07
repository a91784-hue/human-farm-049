"""Rebuild the standalone chapter entry without modifying the preserved room demo."""
import json
from pathlib import Path
root = Path(__file__).resolve().parent
imports = {f'room-module-{i}': f'./src/room-module-{i}.js' for i in range(2, 27)}
fragment = (root/'chapter01/ui.html').read_text(encoding='utf-8')
html = '<!doctype html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="description" content="인간 사육장 — 실험체 049. CHAPTER 01 검수 빌드."><title>인간 사육장 — CHAPTER 01</title><link rel="stylesheet" href="./chapter01/ui.css"><script type="importmap">'+json.dumps({'imports': imports})+'</script></head><body>\n'+fragment+'\n<script type="module" src="./chapter01/game.js?v=20261207.3"></script></body></html>\n'
(root/'chapter01.html').write_text(html, encoding='utf-8')
print('Built chapter01.html')
