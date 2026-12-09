# V70 complete human assets

These are complete authored Microsoft Rocketbox adults, replacing the earlier generated body. No procedural torso, substitute head, hand-built limbs, or humanoid billboard is used. The source face, hair, hands, footwear, real garments, UVs, normals, textures, skin weights and 80-bone hierarchy are retained.

## Source and licence

Original art: **Rocketbox Studios**. Copyright **2020 Microsoft**. Licence: **MIT**, including modification and commercial redistribution subject to retaining its copyright and permission notice. The complete notice is distributed as `LICENSE-MICROSOFT.txt`. Microsoft does not endorse this game.

- Primary library: https://github.com/microsoft/Microsoft-Rocketbox
- Primary licence: https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md
- Pinned upstream revision: `0943055db6ec570bcef9f2c8b41c9e5467c808f9`
- Original male: https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets/Avatars/Professions/Medical_Male_01
- Original female: https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets/Avatars/Professions/Medical_Female_01
- Existing GLB conversion by **codepawl**: https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb
- Male download: https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb/resolve/main/objects/medical-male-01/medical-male-01.glb
- Female download: https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb/resolve/main/objects/medical-female-01/medical-female-01.glb

## Runtime files

| File | Content | Geometry / duration | Runtime role |
|---|---|---|---|
| adult-male.glb | Medical_Male_01 complete clothed rig | 7,581 triangles, 80 bones, 3 skinned meshes | Male 046 / 047 / 048 / 050 |
| adult-female.glb | Medical_Female_01 complete clothed rig | 8,328 triangles, 80 bones, 3 skinned meshes | 049 / 051 |
| idle.glb | Existing captured breathing motion | 2.7667 seconds | Standing breathing |
| walk.glb | Official m_walk_neutral capture, retargeted to source rig | 1.0667 seconds | Short approach to seat |
| sit-down.glb | Official captured standing-to-chair transition | 2.9 seconds, plays once | Real approach-to-seat transition |
| sit.glb | Existing captured chair-seated breathing motion | 12.7333 seconds | Seated idle; requires physical chair |

Exact file sizes, source URLs, hashes and source GLB attributes are in `manifest.json`. Motion provenance and measured walking ground contact are in `MOTION-PROVENANCE.md` and `walk-retarget-report.json`.

## Preparation and integration

`tools/prepare-v70-human-assets.py INPUT OUTPUT` removes unused morph references from the existing compressed web GLBs. The complete binary chunk is unchanged: base mesh, maps, weights and normals are not regenerated. WEBP maps use the browser image decoder, and meshopt uses the self-contained local `shared/vendor/meshopt_decoder.module.js`. Its separate MIT notice is in `shared/vendor/LICENSE-MESHOPTIMIZER.txt`.

The runtime calls `await prepareCaptiveAssets()` once before any `createSubject`, `createCaptiveResidents` or `createSleepingCaptive` calls. All clones share immutable mesh and map resources, but each has its own bones and animation mixer. Only visible nearby residents animate, at at most 12 Hz. Each adult uses three source body draws, one numbered anatomical-left yellow ear tag, and one shared cached floor-contact alpha plane: five draws total. No new light or shadow map is added. The contact shadow is disabled on the bed actor.

Body heights normalize to 1.70 m male / 1.65 m female. Source material maps remain intact. Runtime tint changes white clothing to a muted cream, with rough cloth and nonmetallic skin. There is no fixed output-radiance shader clamp. Actual normal-map lighting remains responsive to the host flashlight.

## Scope and limitations

- The genuine source male garment is a **clinical coat** with a printed badge and pen detail; it is not a purpose-made patient uniform. Those details are printed in the body texture, not removable separate prop meshes. Female clothing is a white blouse and trousers. This mismatch is not claimed as resolved.
- The two authored bodies provide real anatomy and textured faces, but are older game assets; they do not provide six distinct ages/faces. IDs differ via physical ear tags.
- The side approach, captured stand-to-sit and chair-seated breathing use actual existing motion. Pelvis world position is matched exactly when switching from the one-shot transition to the seated loop, including the captured backwards travel. Static authored chairs are supplied by the host. Chair-seated breathing is an actual captured pose. It is not a feeding / hand-to-mouth performance. The game must not advertise this animation as completed eating behaviour.
- Far crowds are hidden in this revision rather than replaced with the rejected generated bodies. Near silhouettes are real 3D and preserve parallax.
- The bed actor retains the full rig and original head/hair/ear tag, but hides its source body mesh underneath the existing authored bedding so an unverified blanket intersection cannot expose a floating torso. No sleeping-specific capture is claimed. Final head/pillow fit still requires browser review.
- CPU tests check actual compressed geometry, source skinning, clips, bone motion, floor height, left tag side, independent animation state, cache sharing and checkpoint restoration. They use an ImageBitmap sentinel and therefore do not establish visual texture quality, final scene approval, or RTX 4060 performance.
- Actual source maps are WEBP and compressed mesh data is meshopt. The six assets total about 4.63 MB before HTTP compression. Male maps are four 2048x2048 plus one 1024x1024; female maps are five 2048x2048. Together they require about 197 MiB assuming RGBA8 plus full mipmaps, shared across clones. This is an estimate from the actual WEBP dimensions, not a measured GPU allocation. No KTX2 claim is made.
