# HUMAN FARM Korean type assets

These self-hosted WOFF2 subsets derive from **Nanum Myeongjo**, copyright (c) 2010 NHN Corporation. They are redistributed under the **SIL Open Font License 1.1**, included verbatim in `OFL.txt`. The original reserved font names are not used as the primary names of these modified fonts. The new family names are **HF Serif** and **HF Title**. No endorsement by the original authors is implied.

Official upstream: https://github.com/google/fonts/tree/main/ofl/nanummyeongjo
Official license: https://github.com/google/fonts/blob/main/ofl/nanummyeongjo/OFL.txt

- `hf-serif-regular.woff2`: campaign Korean syllables, ASCII, Hangul compatibility jamo and supported punctuation. UI, menus and subtitles.
- `hf-title-heavy.woff2`: Korean game title plus digits, derived from ExtraBold. Main title, prologue title and ending title only.
- `font-manifest.json`: source file hashes, subset sizes and family names.

The body subset covers Korean text found in the V60 `.js`, `.html`, `.css`, `.md` and `.json` sources at build time. It retains a local Batang/serif fallback for later text additions. Regenerate the subset if substantial dialogue is added. Both fonts use `font-display: swap`; they never block the game or require third-party font requests.

Build method: FontTools `subset` with WOFF2/Brotli compression, full naming/license metadata preserved, no glyph-outline edits. Name IDs 1/2/3/4/6/16/17 were replaced with the new family/style identifiers before export. Font files, whether standalone or bundled with the game, remain licensed under OFL 1.1.
