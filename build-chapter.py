"""Rebuild the standalone chapters without modifying the preserved room demo."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
version = '20261207.33'
imports = {f'room-module-{i}': f'./src/room-module-{i}.js' for i in range(2, 27)}
fragment = (root / 'chapter01/ui.html').read_text(encoding='utf-8')
importmap = json.dumps({'imports': imports})
html = f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="description" content="인간 사육장 — 실험체 049. CHAPTER 01 기상 · CHAPTER 02 존재하지 않는 복도."><title>인간 사육장 — CHAPTER 01–02</title><link rel="stylesheet" href="./chapter01/ui.css?v={version}"><script type="importmap">{importmap}</script></head><body>
{fragment}
<script type="module" src="./chapter01/game.js?v={version}"></script></body></html>
'''
(root / 'chapter01.html').write_text(html, encoding='utf-8')
print('Built chapter01.html (CHAPTER 01-02)')
