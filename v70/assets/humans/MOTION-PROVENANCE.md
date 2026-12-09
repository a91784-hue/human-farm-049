# Rocketbox motion provenance and conversion

These files contain existing Microsoft Rocketbox animation data. They are not hand-authored substitute poses.

## Copyright and licence

Original assets and motions: Microsoft Rocketbox Avatar Library, Copyright (c) 2020 Microsoft, MIT License.

Primary repository: https://github.com/microsoft/Microsoft-Rocketbox

Primary licence: https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md

The complete Microsoft MIT notice in `.human-asset-research/rocketbox-license.txt` must accompany distributed copies. The licence permits use, modification and redistribution, including commercial use, subject to retaining its copyright and permission notice. CodePawl's converted asset dataset expressly points to that same licence and disclaims Microsoft endorsement. Conversion tooling is not bundled with these model files.

## Existing captured clips

| Local animation-only file | Original conversion URL | Duration | Bytes |
|---|---|---:|---:|
| motion-m-idle-breathe-01.glb | https://huggingface.co/datasets/codepawl/rocketbox-motions-glb/resolve/main/engine/m-idle-breathe-01/m-idle-breathe-01.glb | 2.7667 s | 152212 |
| motion-m-sit-chair-breathe-01.glb | https://huggingface.co/datasets/codepawl/rocketbox-motions-glb/resolve/main/engine/m-sit-chair-breathe-01/m-sit-chair-breathe-01.glb | 12.7333 s | 416632 |
| motion-m-drink-drinking.glb | https://huggingface.co/datasets/codepawl/rocketbox-motions-glb/resolve/main/engine/m-drink-drinking/m-drink-drinking.glb | 35.0333 s | 1583508 |

Source collection: https://huggingface.co/datasets/codepawl/rocketbox-motions-glb

The dataset links these clips to Microsoft FBX files under `Assets/Animations/all_animations_max_motextr_static/` at upstream commit `0943055db6ec570bcef9f2c8b41c9e5467c808f9`. `strip-rocketbox-animation.py` removes only the redundant preview avatar's geometry, materials and images, and copies the complete skeleton hierarchy and animation accessors. Every copied input/output byte and channel target index was compared with its source. The sitting file is an already-seated breathing clip; it is not a separate captured standing-to-sitting transition.

## Official walking clip

Source FBX: https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xy/m_walk_neutral.max.fbx

Source bind-pose FBX: https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Medical_Male_01/Export/Medical_Male_01.fbx

Target GLB conversion: https://huggingface.co/datasets/codepawl/rocketbox-avatars-glb/resolve/main/engine/medical-male-01/medical-male-01.glb

The source FBX and source bind pose were converted with FBX2glTF 0.13.1. CodePawl's target uses Blender's coordinate basis, so applying the source tracks directly would rotate the pelvis incorrectly. `retarget-rocketbox-walk.mjs` computes each joint's exact source-bind to target-bind world-space basis, applies the captured source animation through that basis, and writes target local rotations. The largest source/target bind joint position discrepancy was only 0.000001864 m.

`motion-walk.glb` has 33 original sample times over 1.0666667 s and 81 channels: all 80 joint rotations plus pelvis position. It does not overwrite other joint translations or body proportions. The genuine 1.495864 m forward displacement is removed to make the clip play in place; vertical root movement remains. The original walking speed is 1.402373 m/s. Multiply this by the model's height normalization and animation playback rate when moving an actor to limit sliding.

The actual target shoe geometry was skinned at each sample. A vertical correction of at most 11.40 mm places the planted sole on the ground, without replacing the captured leg rotations. At 128 quarter-frame interpolation samples the lowest sole ranged from −1.19 mm to +2.78 mm. Loop rotation mismatch is at most 0.054°, with a pelvis loop displacement below 0.001 mm. These measurements apply to the source male medical avatar; differently shaped shoes need their own ground-offset check. No subjective visual approval or GPU performance result is implied.

Output size: 77552 bytes. SHA-256: `c204d33f1e88e542eb5ee1069b082a21d6f4647b3576a3afaa46d50da9125931`.

Machine-readable measurements and source URLs: `walk-retarget-report.json`.

## Official stand-to-sit transition

Source FBX: https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_xyz/m_sit_down_chair_01.max.fbx

The downloaded source is 1451824 bytes and was converted with the same FBX2glTF tool and exact medical-male bind matrices. Run `node work/retarget-rocketbox-walk.mjs --sit-down` to reproduce the target file. Unlike the walking conversion, this mode preserves the captured backward travel and pelvis drop. It only centers the initial horizontal root position and corrects the actual skinned soles to the floor.

Output `motion-sit-down.glb`: 148944 bytes, clip `sit-down`, 88 sample times, 2.9000001 seconds, 81 channels. This transition plays once; it is not a loop. SHA-256: `3808c7020a6dfe3261df3329ae06ea53ca43292a063b3b0a5b8afddfbb45ea07`.

Captured backward movement is 0.46060294 m and pelvis drop is approximately 0.292295 m. Ground correction is at most 9.69 mm. At 348 quarter-frame interpolation samples, the planted sole ranges from −0.17 mm to +0.31 mm. The start rotation differs from the idle-breath clip by at most 0.0214°, with an initial vertical offset of −2.14 mm and no horizontal offset.

The final pelvis local translation is `[-46.060295, -29.443645, -0.000070]` centimetres. The seated breathing loop begins at approximately `[0, -30.412285, 0]` centimetres. The target armature has a −90° Y rotation, so the first value corresponds to a backward world movement along −Z. To switch to the seated breathing loop without moving the rendered body, transfer the captured offset to the actor group: source-world `[0, +0.00968639, -0.46060295]` metres, multiplied by the actor's uniform height normalization and rotated by the actor's yaw. The small positive Y compensates the original seated loop's uncorrected sole offset. Alternatively, an equivalent constant pelvis-track offset may be applied to a cloned seated loop; do not drop the horizontal offset when changing clips.

End rotations agree closely with the seated loop: less than 1° for eyes, less than 0.63° for the left hand/arm, and smaller differences for the legs. A short ordinary animation crossfade is sufficient. It does not need a fabricated stand-to-sit pose blend. Chair support should align with the final captured pelvis, including backward travel, rather than the starting actor origin. All these measurements concern the male target; the female's shoe shape still needs the final actor ground-offset check.

Machine-readable measurements: `sit-down-retarget-report.json`.

## Rejected alternatives

`tevy.dev` Casual Walker was downloaded and structurally checked: complete skinned clothed body, 55 joints, idle/look_around/walk/wave, 1789516 bytes, CC0. Creator preview inspection showed a simplified stylized face and clothing, and no sitting clip. It was not selected for close human scenes.

ENLYAS/pagesmith-assets Male_Adult_08 was inspected, but its pelvis basis differs from the target, its walk retains 1.214 m root travel despite its README's in-place claim, and the exact source animation filename is not given. It was not used for the final walk. The verified official Microsoft FBX above was used instead.
