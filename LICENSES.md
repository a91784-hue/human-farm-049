# Human Farm V3 room — licenses and source notices

Partial one-room environment study. Asset completeness is not validated by this packager; see the included credits and demo status. This build is not a visual-quality approval.

## Engine

The MIT License

Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.


## Room materials

# PBR texture sources

Original creator/library: Poly Haven.
- Wood Floor: https://polyhaven.com/a/wood_floor
- Beige Wall 001: https://polyhaven.com/a/beige_wall_001
- License: CC0-1.0, https://polyhaven.com/license
- License deed: https://creativecommons.org/publicdomain/zero/1.0/

Transferred via a third-party CC0 mirror:
https://github.com/OmniTender-Systems/game-visual-assets/tree/main/vendor/polyhaven
Attribution ledger:
https://github.com/OmniTender-Systems/game-visual-assets/blob/main/ATTRIBUTION.md

Eight 1K JPG maps, unmodified. Source-path/blob identities and local SHA-256 are in assets/pbr-sources.json. Downloading from the mirror does not establish byte equality with the original provider; that comparison was not performed. The textures were not generated from the user's art-direction images. No source model assets or other parts of the mirror were adopted.

User-supplied reference images remain art direction, not flat game backgrounds. No paid model was acquired or republished.



## Asset ledger

# V3 room asset credits

Review date: 2026-12-04. This ledger records files acquired for the room demo and their published source terms. The runtime model selection is `models/manifest.json`; acquisition alone does not mean a model is displayed or visually approved. This ledger does not cover the book, supplied character references, or unrelated assets elsewhere in the repository.

## PBR wall and floor maps

| Local files | Original work and creators | Published license |
| --- | --- | --- |
| `pbr/wood_floor_{diffuse,nor_gl,rough,ao}_1k.jpg` | [Wood Floor](https://polyhaven.com/a/wood_floor), Dimitrios Savva / Poly Haven | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `pbr/beige_wall_001_{diffuse,nor_gl,rough,ao}_1k.jpg` | [Beige Wall 001](https://polyhaven.com/a/beige_wall_001), Dimitrios Savva (photography), Rico Cilliers (processing) / Poly Haven | [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Poly Haven's [asset license](https://polyhaven.com/license) allows commercial use, modification and redistribution of its CC0 assets without required attribution. The credits above are retained voluntarily. Website logos, previews and other site content are not included in this asset grant or this project.

The eight unmodified 1024 × 1024 JPEGs were transferred from the [OmniTender-Systems/game-visual-assets mirror](https://github.com/OmniTender-Systems/game-visual-assets/tree/main/vendor/polyhaven), whose [attribution ledger](https://github.com/OmniTender-Systems/game-visual-assets/blob/main/ATTRIBUTION.md) identifies these original assets. `pbr-sources.json` records each mirror source path, Git blob identity, size and local SHA-256. Independent recomputation matched all eight files on the review date. The original provider's bytes were not downloaded for an equality comparison, so mirror identity is not a claim of original-provider byte identity. `pbr-decode.json` records CPU image decoding only, not GPU rendering.

## Models

### Complete bed: thethieme

`models/messy-bed-2.glb` is based on [Messy bed 2.0 (with wall mounted backboard)](https://sketchfab.com/3d-models/messy-bed-20-with-wall-mounted-backboard-a2b2645701c94fa49e65661806219c6b) by [thethieme](https://sketchfab.com/thethieme), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The creator's published listing identifies CC Attribution and an authored wooden bed with bedding. The acquired GLB retains the same title, author, source URL and CC-BY-4.0 declaration in `asset.extras`. It was transferred from the [Vikram-Pavurayala/portfolio mirror](https://github.com/Vikram-Pavurayala/portfolio/blob/main/assets/bed.glb), not downloaded directly from the original listing.

The 6,320,904-byte GLB is unchanged from that mirror: Git blob `a9b716f5dfad3f3259f1e18ac7d9443d1d8ce8ed`, SHA-256 `646f9f4a15f5e61d2300508ec2c5a6226a50979c3e3ffa52d9e58c81d6f76e8a`, independently recomputed. The mirror's earlier processing is unknown: the creator mentions 4K maps, while this file contains six 1K PNGs. Placement, visibility and any runtime material edits are separate from the unmodified file and must be described in the manifest credit when applied. No claim of original-download byte equality is made.

### Curtain: milaink

`models/curtain.glb`, `models/curtain-tied.glb` and `models/curtain-variants.glb` are based on [Curtain](https://sketchfab.com/3d-models/curtain-6f0e27c3b4734b99ae6ed051899a1453) by [milaink](https://sketchfab.com/milaink), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The creator describes modeling the straight and gathered curtains using an Evgeny Gripinsky / 3D GRIPINSKY tutorial.

The source glTF/BIN was transferred from [Mazak2/Knock-Knock](https://github.com/Mazak2/Knock-Knock/tree/main/objects/free%20objects/curtain). Its [accompanying license](https://github.com/Mazak2/Knock-Knock/blob/main/objects/free%20objects/curtain/license.txt) independently identifies the same source and CC-BY-4.0. Changes: separation of the supplied variants, transform baking, origin normalization and GLB repacking. See `models/curtain-provenance.json` for source Git blobs and output SHA-256 values. These are static meshes without supplied textures or animation; runtime movement or recoloring is an additional application change, not a source feature.

### Archived cloth candidate: niteris

`models/niteris-bedding.glb` is based on [Blanket and pillows](https://sketchfab.com/3d-models/blanket-and-pillows-f8f19fb1be8242a383b11e0ba775d530) by [niteris](https://sketchfab.com/niteris), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is an acquired fallback, not the complete bed; it includes no bed frame or mattress. It is not selected for the proposed room build unless explicitly added to the runtime manifest.

Source: [SD0249/RITxKCG_03_CatPunch](https://github.com/SD0249/RITxKCG_03_CatPunch/tree/main/CatPunch/Assets/Import/Blanket_and_pillows). The retained source `license.txt` identifies the creator and CC-BY-4.0. Changes: Unity mesh/prefab conversion to glTF, reflected coordinate axis and triangle winding, UV-V inversion, transformed hierarchy, and approximate smoothness-to-roughness material conversion. Supplied base-color PNGs were embedded; no missing normal/roughness maps, cloth simulation or replacement geometry were invented. `models/niteris-bedding.conversion.json` records details and hashes. Its inclusion in source archives still requires this credit even if omitted from the running demo.

### Attribution and scope

Retain the creator, original-work link, CC BY 4.0 link, supplied notices and change descriptions when sharing these model files or a demo containing them. The [published CC BY 4.0 terms](https://creativecommons.org/licenses/by/4.0/legalcode.en) allow sharing and adaptation, including commercial use, subject to their conditions. A visible credits section links to the source and license; copies of this ledger accompany source distributions. Credit does not imply endorsement by the artists. The review confirms published declarations and file provenance; it is not an independent determination of every underlying third-party right.


## Adopted runtime models

### bed: 싱글 침구 · 1.08 × 1.986m

{
  "author": "thethieme",
  "url": "https://sketchfab.com/3d-models/a2b2645701c94fa49e65661806219c6b",
  "license": "CC BY 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "changes": "Adapted double bed to 1.08m single mattress by rebuilding only central width and headboard; retained side cloth folds, height, length and original texture bytes. Kept one original pillow. Removed external shelves. See single-bed.mesh-report.json."
}

### curtain: 주름 커튼 · 두 패널

{
  "author": "milaink",
  "url": "https://sketchfab.com/3d-models/curtain-6f0e27c3b4734b99ae6ed051899a1453",
  "license": "CC BY 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "changes": "Extracted original authored closed cloth shape; converted to GLB and metre units; two copies, colour adjusted. Opens by rail translation and lateral gathering, not cloth simulation. Original has no fabric textures."
}

### desk: 책상 · 모니터 · 키보드

{
  "author": "Shaheer Patel",
  "url": "https://sketchfab.com/3d-models/computer-table-setup-433ba7db64084594817dea0b2901c203",
  "license": "CC-BY-4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "changes": "Removed original 103,832-triangle mouse; pruned unused data; flattened original static transforms; uniform metre scaling to table top 0.75m; rotated desk to face +Z. Original remaining geometry, normals and materials retained. No generated geometry. Original chair supplied separately. Baked static transforms into existing vertices and merged by original material; no triangle reduction."
}

### chair: 목재 · 가죽 의자

{
  "author": "Vibrant Nordic",
  "url": "https://polyhaven.com/a/modern_arm_chair_01",
  "license": "CC0-1.0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
  "changes": "Exact mirror GLB bytes, no local geometry or image changes. Mirror converted official 1K glTF package to GLB with Blender; see POLYHAVEN-MIRROR-NOTICE.md. Uniform scale 0.84 to a compact 0.689m wide, 0.859m tall chair; retained original geometry and all 1K PBR images. Triangle intersection check found no overlap with the desk or keyboard shelf."
}

### wardrobe: 현관 옆 옷장

{
  "author": "saintkastiell",
  "url": "https://sketchfab.com/3d-models/wardrobe-25122-ede879655ff444a2831dde070370b20c",
  "license": "CC-BY-4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "changes": "Selected complete original main wardrobe subtree 295 (77 original meshes), excluding the perpendicular dressing-table wing. Baked original static node transforms and normals; retained source UVs/materials. Uniform scale 0.8006156733847355 to 2.08 m height, centered X/Z and grounded Y. Merged by material into five primitives and omitted unused animation clips. No replacement geometry, generated surfaces or textures."
}

### fridge: 냉장고 · 원본 분홍색 디자인

{
  "author": "Red Fox / nokillnando (https://sketchfab.com/nokillnando)",
  "url": "https://sketchfab.com/3d-models/fridge-df9a8f7f4b5a4dd3b6bcad6a8bdc1ad2",
  "license": "CC-BY-4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "changes": "Closed-door exterior derivative: retained original body, door skins, handles, rubber seals and hinges only; removed occluded interior meshes, materials and images; rotated both authored door pivots -90 degrees around parent Y to close. Verified all 1048576 decoded pixels of FridgeBody baseColor image are the identical opaque sRGB [255,144,135], and replaced only that uniform map with the equivalent linear PBR baseColor factor. Geometry attributes, normals, UVs and remaining image bytes copied unchanged. No synthetic geometry, repainting or texture resampling. Retained geometry and image bytes passed 59 direct SHA256 comparisons."
}

### lamp: 관절형 책상 램프

{
  "author": "Kuutti Siitonen; Yann Kervran",
  "url": "https://polyhaven.com/a/desk_lamp_arm_01",
  "license": "CC0-1.0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
  "changes": "Exact mirror GLB bytes, no local geometry or image changes. Mirror converted official 1K glTF package to GLB with Blender; see POLYHAVEN-MIRROR-NOTICE.md."
}

### props: 현관 운동화

{
  "author": "Issa (holdmydrink)",
  "url": "https://sketchfab.com/3d-models/generic-sneakers-5-shoes-4315ca048b954be7abaca9fa1dfee785",
  "license": "CC BY 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "changes": "Converted ten source-derived OBJ meshes to GLB. Restored glTF UV convention (v=1-OBJ.v), rotated Z-up coordinates/normals to Y-up (x,z,-y), retained 270mm source shoe length, original indices, PBR material factors, texture transforms and five exact source JPEG images. No generated visible geometry. Mirror had selected one original shoe and excluded other shoes/foot/floor."
}

### shoe-pair: 현관 운동화 · 원본 복제

{
  "author": "Issa (holdmydrink)",
  "url": "https://sketchfab.com/3d-models/generic-sneakers-5-shoes-4315ca048b954be7abaca9fa1dfee785",
  "license": "CC BY 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "changes": "Converted ten source-derived OBJ meshes to GLB. Restored glTF UV convention (v=1-OBJ.v), rotated Z-up coordinates/normals to Y-up (x,z,-y), retained 270mm source shoe length, original indices, PBR material factors, texture transforms and five exact source JPEG images. No generated visible geometry. Mirror had selected one original shoe and excluded other shoes/foot/floor."
}

### notebook: 책상 위 바인더 노트

{
  "author": "DaDrood",
  "url": "https://polyhaven.com/a/binder_notebook",
  "license": "CC0-1.0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
  "changes": "Packed actual Poly Haven 1K glTF, binary and three JPEGs into GLB; selected original closed notebook mesh only; removed open variant; grounded and centered XZ using translation. Original geometry, UVs, normals, PBR materials and image bytes retained. No generated geometry, repainting or resampling."
}

### notebook-stacked: 바인더 노트 · 원본 복제

{
  "author": "DaDrood",
  "url": "https://polyhaven.com/a/binder_notebook",
  "license": "CC0-1.0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
  "changes": "Packed actual Poly Haven 1K glTF, binary and three JPEGs into GLB; selected original closed notebook mesh only; removed open variant; grounded and centered XZ using translation. Original geometry, UVs, normals, PBR materials and image bytes retained. No generated geometry, repainting or resampling."
}

### mug: 책상 위 머그 · 무지 제품 모델

{
  "author": "TheMark Studio",
  "url": "https://github.com/themarkstudio/free-3d-mockup-templates/blob/main/models/mug.glb",
  "license": "CC0 1.0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
  "changes": "None. Exact original GLB bytes downloaded from the creator repository."
}

### bottle: 주방 텀블러 · 무지 제품 모델

{
  "author": "TheMark Studio",
  "url": "https://github.com/themarkstudio/free-3d-mockup-templates/blob/main/models/water-bottle.glb",
  "license": "CC0 1.0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
  "changes": "None. Exact original GLB bytes downloaded from the creator repository."
}

### kitchen: 싱크 · 수전 · 주방 수납장

{
  "author": "fthylmaz · HippoStance",
  "url": "https://sketchfab.com/3d-models/kitchen-cabinet-and-counter-329017048ba140d4b5700483a4c121a1",
  "license": "CC BY 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
  "sources": [
    {
      "label": "싱크 원본",
      "url": "https://sketchfab.com/3d-models/kitchen-sink-504248ed68e3480a807aced6f002b2d5"
    }
  ],
  "changes": "Combined original counter by fthylmaz and original sink by HippoStance. Uniformly scaled counter to 0.86m top; retained sink scale; cut 764 × 445mm opening in countertop and intersecting internal partitions using original mesh, interpolated original UVs/normals, merged by material. Sink rim seated at the actual countertop. No replacement box furniture."
}

## v3-room/assets/models/single-bed.ATTRIBUTION.md

# Single-bed adaptation

Original: [Messy bed 2.0 (with wall mounted backboard)](https://sketchfab.com/3d-models/messy-bed-20-with-wall-mounted-backboard-a2b2645701c94fa49e65661806219c6b) by [thethieme](https://sketchfab.com/thethieme), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

This modified single-bed GLB uses the acquired source-author geometry and original six texture maps. One existing pillow was retained without scaling and moved to the center. The standalone exterior shelves were removed. Mattress and cloth central widths were refitted with a smooth piecewise map; outer fabric and hanging side folds translate without scaling. The source frame and bevelled headboard boards were individually refitted. Height and length stay unchanged. Normals were recomputed; source UVs and textures stay aligned. Orientation is head +Z with metre units and floor Y=0.

Mattress: 1.080 × 1.986 m. Headboard width: 1.120 m. One original pillow. 38,165 triangles.

The central fabric area has up to 2.13× denser texture sampling after its width reduction; this is an explicit refit limitation, not a claim of entirely unchanged fabric proportions. Side drape and retained pillow remain unscaled. CPU previews inspect shape and component placement; they are not a GPU/PBR validation.

Source SHA-256: 646f9f4a15f5e61d2300508ec2c5a6226a50979c3e3ffa52d9e58c81d6f76e8a
Output SHA-256: 09df800762180048c175ac339bf972f2293db2f523bf37552190b732d73309aa

Reproduce: `node tools/remake-single-bed.mjs` from v3-room (or run script by absolute path). Keep this attribution and change notice with redistributed model files. No artist endorsement is implied.


## v3-room/assets/models/furniture/FURNITURE-LICENSES.md

# Furniture source credits

All four models in this folder are supplied under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Keep the creator, source link, license link and listed modification notice with redistribution. The original creators do not endorse this project.

| Local file | Original model and creator | Changes |
|---|---|---|
| kitchen-sink-hippostance.glb | [Kitchen Sink](https://sketchfab.com/3d-models/kitchen-sink-504248ed68e3480a807aced6f002b2d5) by [HippoStance](https://sketchfab.com/hippostance) | None; exact mirror bytes. |
| kitchen-cabinet-oliver-apin.glb | [Simple Kitchen Cabinet](https://sketchfab.com/3d-models/simple-kitchen-cabinet-2d97e1cba6a94242ad02e3a8ca69d036) by [Oliver Apin](https://sketchfab.com/oliver.apin) | None; exact mirror bytes. |
| kitchen-counter-fthylmaz.glb | [kitchen cabinet and counter](https://sketchfab.com/3d-models/kitchen-cabinet-and-counter-329017048ba140d4b5700483a4c121a1) by [fthylmaz](https://sketchfab.com/fthylmaz) | None; exact mirror bytes. |
| fridge-exterior-nokillnando.glb | [Fridge](https://sketchfab.com/3d-models/fridge-df9a8f7f4b5a4dd3b6bcad6a8bdc1ad2) by [Red Fox / nokillnando](https://sketchfab.com/nokillnando) | Exterior derivative: removed occluded interior meshes and unused materials/images; rotated both original door pivots by -90 degrees about parent Y to close them. Kept the original body, door skins, handles, rubber seals and hinges. Retained vertex/index/UV/normal and image bytes unchanged. After inspecting all 1,048,576 pixels, replaced the perfectly uniform body base-color image (opaque sRGB 255,144,135) with its equivalent linear PBR color factor. Original pink door color and logo remain; no texture resampling. |

Acquisition and hashes: `furniture-source-manifest.json`. The first three files were retrieved from `leyla-sygrlu/3D-room_planner` at commit `ab037225b4cec0b24c9275e6cfcd16c1da7072b1`. The fridge source was retrieved from `AlexanderLazoCardozo/ProyectoTecnologico3113-Grupo1` at commit `44a42effeb21405a6610e7592480762099a6cca6`. Their model-level embedded CC BY 4.0 metadata was read; repository code licenses were not substituted for asset licenses.

The sink, cabinet and counter creator pages also confirmed CC Attribution. The fridge creator profile confirms the downloadable model; its exact individual page did not load during verification, so its license evidence is the original Sketchfab-export metadata plus the matching GLTFJSX provenance header. The full fridge original is preserved outside the published assets.

These are acquired authored assets, not generated replacement geometry. CPU parsing and source-byte checks passed. This acquisition task has not GPU-rendered them; visual suitability is still subject to the room's render review. Cabinet and fridge texture memory should be considered before runtime use (112 MiB and 74.67 MiB estimated RGBA8 storage with mipmaps respectively). The fridge derivative is a closed static prop and must not be opened to reveal its removed interior.


## v3-room/assets/models/furniture/kitchen-unit-SOURCE.md

# Integrated kitchen unit — source credits and changes

This asset combines two CC BY 4.0 works:

- [kitchen cabinet and counter](https://sketchfab.com/3d-models/kitchen-cabinet-and-counter-329017048ba140d4b5700483a4c121a1) by [fthylmaz](https://sketchfab.com/fthylmaz).
- [Kitchen Sink](https://sketchfab.com/3d-models/kitchen-sink-504248ed68e3480a807aced6f002b2d5) by [HippoStance](https://sketchfab.com/hippostance).

License: [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Original supplied notices are retained in the provenance JSON. No creator endorsement is implied.

Changes: Counter uniformly scaled to 0.86m worktop height and centered/grounded. Sink rotated Y=-90deg, shifted X=-0.32m, mounting underside aligned at Y=0.86m. Real rectangular cutout subtracted from original slab and intersecting upper internal partitions using source-triangle clipping, interpolated original normals/all UV sets. Eight slab cut-wall triangles derived from source intersection heights. Uncut authored geometry, original materials and sink image bytes preserved; merged by identical original material/attribute sets.

The 764×445 mm opening is an actual cut through the slab. Upper internal cabinet partition surfaces within the bowl envelope were trimmed; front doors, handles, backs and bottom panels remain source geometry. The bowls, drains, faucet and controls were not remodeled or scaled. No opaque countertop remains inside the bowl-clearance volume. All three sink texture payloads are unchanged.

The worktop is 860 mm above the floor. The sink's original mounting underside (native Y≈0) sits at that height. Its raised faucet platform and curved faucet extend above it; do not scale the whole GLB to an 860 mm total height.

Reproduce with `node tools/assetprep/build-kitchen-unit.mjs`. Source files remain unchanged. CPU previews verify geometry/placement, not full GPU/PBR appearance.

Output SHA-256: 41f968fc16f998d501914a8651374deb640f88e4179b2a548e2421d7e0992ce1


## v3-room/assets/models/furniture/POLYHAVEN-MIRROR-NOTICE.md

# Poly Haven furniture and walnut sources

These assets are distributed under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/legalcode). See the [Poly Haven asset license](https://polyhaven.com/license). This waiver applies to the listed source assets; the site's own code retains its existing license.

| Local source                                                                | Original asset and author                                                                                                      |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `modern_arm_chair_01.glb`                                                   | [Modern Arm Chair 01](https://polyhaven.com/a/modern_arm_chair_01), Vibrant Nordic                                             |
| `drawer_cabinet.glb`                                                        | [Drawer Cabinet](https://polyhaven.com/a/drawer_cabinet), Ulan Cabanilla                                                       |
| `desk_lamp_arm_01.glb`                                                      | [Desk Lamp Arm 01](https://polyhaven.com/a/desk_lamp_arm_01), Kuutti Siitonen (modeling and texturing), Yann Kervran (rigging) |
| `american_walnut_veneer_diff_2k.jpg`, `american_walnut_veneer_rough_2k.jpg` | [American Walnut Veneer](https://polyhaven.com/a/american_walnut_veneer), Jenelle van Heerden                                  |

Retrieved on 2026-11-28 from the official asset API. The model files were converted from the official 1K glTF packages into self-contained GLB files with Blender 4.5.9 LTS. Source images and model buffers were checked against the API's MD5 digests before conversion. The walnut colour and roughness maps are the official 2K JPEG files; the documented source tile is 1 m × 1 m.

The scene builder freezes the shipped furniture pose, scales each model uniformly, places it in the study, and reduces the cabinet and lamp meshes for web delivery. Furniture keeps its original texture coordinates and PBR materials; the photographed floor uses repeating UVs at its documented scale. Authored props use PBR atlases with local occlusion. Delivery textures are resized for their screen coverage, with lossless WebP encoding for normal and roughness data. These source GLBs and images are build inputs; the browser downloads only the self-contained `study.glb`.

Local source checksums are recorded below so the editable sources can be audited independently of future upstream changes.

| Local source                          | SHA-256                                                            |
| ------------------------------------- | ------------------------------------------------------------------ |
| `american_walnut_veneer_diff_2k.jpg`  | `278ed3382b3a28a95861a84ccf4f3b591abf96a203698152064d65fcc6425271` |
| `american_walnut_veneer_rough_2k.jpg` | `9a4df282cf8ea10e005c2c28abc77ee5287793738c1e1db619b600c9e9caa4f8` |
| `desk_lamp_arm_01.glb`                | `3d63dee94dda505c915dd663a4f4839f122f3ad887c26487c80188ee458f2947` |
| `drawer_cabinet.glb`                  | `f2e04409c5b61a52edcae7d0708fb7178206d4bc3840c15d4866d60768fc7b4b` |
| `modern_arm_chair_01.glb`             | `5537ee93d31e80df0448e2c65bb38c4a3b80b263cb19ed931feb19e6d77b95fc` |

Official glTF package digests used before conversion:

| Asset                 | glTF MD5                           |
| --------------------- | ---------------------------------- |
| `modern_arm_chair_01` | `a5ce303bc2962fe98b733fcdfa5a842b` |
| `drawer_cabinet`      | `4ee75e02d0a2c383c61950c614d78cf8` |
| `desk_lamp_arm_01`    | `29b204485d30e66ee3f183ef45bf4bb3` |

## Laminate floor texture

[Laminate Floor 02](https://polyhaven.com/a/laminate_floor_02), Charlotte Baglioni (photography) and Dario Barresi (processing), is CC0 under the same Poly Haven license. The official tile measures 1.7 m × 1.7 m. The 2K JPEG colour, roughness and OpenGL normal maps were downloaded on 2026-11-28 and verified against the official API MD5 digests before use.

| Source                            | MD5                                | SHA-256                                                            |
| --------------------------------- | ---------------------------------- | ------------------------------------------------------------------ |
| `laminate_floor_02_diff_2k.jpg`   | `e106d121c9abb78f80e72cb5bd003295` | `2a1e6519309b369f749f06aaf241ac67ea762c686b6a848c1a79331b18a30521` |
| `laminate_floor_02_rough_2k.jpg`  | `06663cee617c49b117e0e9466fd1486d` | `f547988692d1b53274b3023e9ed89d8280087a5ff1018cd64f83e77440ab54c4` |
| `laminate_floor_02_nor_gl_2k.jpg` | `ef2dc661cf7a24fa1c2577fd10754014` | `49aa58c34c6770d209e63f9bdb4d16326f5dab24474cfeb18433e63fc54456de` |


## v3-room/assets/models/furniture/props-SOURCE.md

# TheMark Studio small props

Original creator repository: https://github.com/themarkstudio/free-3d-mockup-templates

License: CC0 1.0, copied to `props-LICENSE-CC0.txt`. The creator README explicitly permits commercial use and places the models under CC0. This is independent of the mirror repository code license.

| File | Bytes | Triangles | Draw calls | Texture images | Size X × Y × Z (m) |
|---|---:|---:|---:|---:|---|
| `props-mug.glb` | 298300 | 9792 | 3 | 0 | 0.1216 × 0.0950 × 0.0820 |
| `props-water-bottle.glb` | 340692 | 11456 | 2 | 0 | 0.0730 × 0.2580 × 0.0730 |
| `props-coffee-cup.glb` | 223232 | 7040 | 3 | 0 | 0.0954 × 0.1157 × 0.0954 |

The exact creator GLB payloads were downloaded and Git blob hashes verified. Position accessors, transformed world bounds and all triangle indices were inspected. Creator previews of the mug and bottle were viewed; local WebGL rendering was not performed.

These are smooth blank product mockups with rounded profiles, named parts, UVs and separate PBR factors. Their generator is `TheMark Studio template generator`; they are not scans and are not claimed hand-made. The files have no image textures and no preview logos. No geometry or material edits were made.

All models use metres and +Y up. Mug/cup bottom is Y=0; bottle bottom is Y=0.002m, so subtract 0.002m when aligning to a countertop. Suggested manifest remains separate and unplaced; root runtime and actual model manifest were not modified.

`props-provenance.json` records exact source URLs, Git hashes, SHA-256 values, bounds and per-model limits.

CPU geometry previews were generated and viewed for all three models using preview-static.mjs. These show the actual downloaded geometry with simple lighting only, not final WebGL/PBR quality. The mug has an open interior and curved handle; the bottle has an attached cap and shoulders; the cup has a separate sleeve and lid.


## v3-room/assets/models/furniture/shoes-SOURCE.md

# Generic sneakers (5 shoes)

Author: Issa (https://sketchfab.com/holdmydrink)

Source: https://sketchfab.com/3d-models/generic-sneakers-5-shoes-4315ca048b954be7abaca9fa1dfee785

License: CC BY 4.0 — http://creativecommons.org/licenses/by/4.0/

Downloaded from the public AllenAI Objaverse mirror; GLB embedded attribution matches the original Sketchfab UID.

Original public mirror: https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-004/4315ca048b954be7abaca9fa1dfee785.glb

SHA-256: e00aa8dc21daacfd1ef24418cbce02d4a050d882e6e25a253f2b43ff71694638

Changes: extract the single shoe under base.019_50 (10 original meshes), excluding the four other shoes, source floor and foot. Uniformly scale to 270 mm length; convert source Y-up to Z-up. Preserve source UVs and textures. Use actual upper/sole/inner triangles for collision and source upper triangles for the spray target. No newly modeled visible geometry.

## Local V3 conversion (2026-12-04)

Converted ten source-derived OBJ meshes to GLB. Restored glTF UV convention (v=1-OBJ.v), rotated Z-up coordinates/normals to Y-up (x,z,-y), retained 270mm source shoe length, original indices, PBR material factors, texture transforms and five exact source JPEG images. No generated visible geometry. Mirror had selected one original shoe and excluded other shoes/foot/floor.

Output: `shoes-issa-sneaker.glb`, 5846452 bytes; SHA-256 `2685075525977d28acfadf26ffab61bd7b35b5233d58c3c9873c9ec0f7c9f061`. All 15 mirrored OBJ/JPEG file Git blob hashes matched. The five embedded images exactly match the source material manifest SHA-256 values. Geometry and indices parsed successfully; actual JPEG codec decode passed. No WebGL rendering was performed.

The shoe is 0.270m long, 0.107m wide, 0.126m high, Y-up, floor Y=0, toe toward -Z. The output has 17,108 triangles, 10 draws, 9 materials and five 1K maps (26.67MiB nominal RGBA8 including mipmaps, not measured VRAM). Two instances can share the textures.

