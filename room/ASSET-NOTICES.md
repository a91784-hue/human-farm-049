# Room atmosphere asset notices

This preparation branch retains the original room, geometry and license records. Original source files remain unchanged unless stated below. Runtime palette changes are also shown in the preview's asset-credit panel.

## Office chair

- Creator: Shaheer Patel.
- Original: https://sketchfab.com/3d-models/computer-table-setup-433ba7db64084594817dea0b2901c203
- License: CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/
- Exact source mirror: https://github.com/ayatyeah/ddc_landing/blob/6d77b3c12b1438314d3e0e4079918e19ca753cbd/ddc-admin/public/computer_table_setup.glb
- Source Git blob: 7cb78d47b07b5e85e9189a90276b576255b776a8
- Local: assets/office-chair-shaheer.glb (47,780 bytes; 1,596 triangles).
- Changes: original chair subtree and ancestor matrices retained; unrelated data removed. All 18 position/normal/index accessors remain byte-identical. Added a uniform normalization transform to 1m height, centered X/Z, grounded Y, front +Z. Runtime .95 scale and graphite colors. No remeshing.

## Clothes

- Creator: lyricizt.
- Original: https://sketchfab.com/3d-models/pile-of-clothes-7b427315315a42b0a73939fe453314a5
- License: CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/
- Exact source mirror: https://github.com/tejesh-zephaniah/project-signal/blob/5399e52f1e7a7d8d98b4333b1aec255917941660/models/items/pile_of_clothes.glb
- Source Git blob: fb0fd8dfa3d8d3a1d0a391ebf34ce7e28510a282
- Local preview asset: assets/pile-of-clothes-lyricizt.glb (1,077,088 bytes; 7,034 triangles).
- Exact binary is acquired by prepare-preview.mjs and checked against the pinned Git blob SHA before writing. Runtime uniform height .075m and muted material tint; original cloth mesh and image remain intact.

## Indoor slippers

- Creator: Isa Lousberg.
- Original: https://poly.pizza/m/XV1WqNYen3
- License: CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- Source mirror: https://github.com/mobcat40/ComfyUI-PromptChain/blob/main/js/assets/props/shoe_slippers.glb
- Source and local Git blob: afad6190faa72b35bb1b228057d9d9e142af4f28
- Local: assets/slippers-isa.glb (36,528 bytes; 360 triangles).
- Exact original binary. One authored pair, not two copies of a pair. Runtime uniform height normalization, placement and gray palette.

## Retained assets and new details

The original CC BY bed, desk, lamp, curtain and refrigerator credits remain in LICENSES.md and in the model manifest. Runtime finish adjustments preserve geometry and texture detail. The desk uses 256px derivatives of the existing CC0 Poly Haven Wood Floor diffuse, normal and roughness maps. Ceiling and walls reuse the existing real PBR maps.

Small manufactured belongings in lived-in-details.js are original metric geometry: phone and connected cables, power strip, bin, low rug, paperback, paper dispenser, handwash and ribbed PET bottle. Curtain micro-normal and roughness maps are separate original procedural textures; they do not replace the authored cloth geometry.

All newly staged models and material changes still require visual approval in the actual browser view.
