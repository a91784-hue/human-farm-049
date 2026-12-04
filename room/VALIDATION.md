# Room atmosphere preview — validation status

This is a source preparation branch based on main be350cfcab224111cc894d35f7d4676ae05751f3. The user's PC execution environment disconnected before files could be inspected locally. Browser/GPU verification has not occurred. The public index.html is deliberately retained as the previous working version.

## Prepare the review page after reconnecting the PC

Run from the repository with Node.js 18 or newer:

```sh
node room/prepare-preview.mjs
```

This downloads only the pinned original clothes model if needed, verifies its Git blob SHA, checks required local files, and creates room-preview.html. It does not overwrite index.html. Serve the repository through the existing HTTP preview server and open /room-preview.html.

The existing room dimensions, architectural topology, bed, desk, kitchen, wardrobe, curtain and other retained authored assets are preserved. A real office chair from the desk creator replaces the armchair.

## Prepared behavior

- Ceiling light, diffuser emission and ceiling shadow support are off.
- Warm desk practical, restrained observation light, low-energy approximate indirect fill; no bloom.
- Rough vinyl/wood floor, textured ceiling, dark wooden desk, graphite lamp/chair, olive/gray bedding and warm-gray curtain.
- Authored clothes and slippers plus metric small belongings placed around actual use zones.
- One optional film pass: gentle grade, monochrome grain, soft vignette and edge-only subpixel aberration. No REC or timecode.
- Separate screen-effects and camera-motion switches; reduced-motion preference respected.
- Pointer lock is primary; drag is a fallback. Pointer cancellation clears drag state.
- Existing F3 monitor, 48-second comparison benchmark, 1080p pixel budget, half-resolution AO and static shadow cache retained.
- Benchmark display toggles no longer reset collected samples. Startup/runtime compositor failures can use direct rendering, and reports preserve rendering metadata.

## Checks completed

| Check | Result |
| --- | --- |
| Six authored JavaScript modules | Syntax parsed after removing module declarations |
| Preview assembler | Async syntax parsed; transformation exercised against the actual baseline HTML |
| Assembled import map | Four custom module paths correct; original engine imports retained |
| Assembled model manifest | 16 entries; exactly one slipper pair |
| Small-prop geometry under actual Three.js r180 CPU classes | 8,946 triangles, 12 static material batches, no nonfinite attributes |
| Transparent bottle geometry | Shadow casting disabled; depthWrite false; no transmission buffer |
| Architecture CPU construction | 6,560 triangles; room dimensions/structure retained; ceiling emitters invisible/off |
| Collision samples | Center route clear at seven Z positions, bin and front wall block movement |
| Controller simulation | Effects-independent motion OFF resets eye height/roll; rejected pointer lock retains drag fallback |
| Office chair binary | 18 accessors byte-identical to source; valid indices; 1,596 triangles, 47,780 bytes |
| Clothes source binary | Valid accessors/indices; 7,034 triangles; pinned Git SHA |
| Slipper source binary | One authored pair, 360 triangles, 36,528 bytes |
| Independent source review | Five controller/fallback findings fixed |

CPU geometry checks used actual Three r180 classes with only the network AbortController initialization stubbed. They are not WebGL renders. Controller and pipeline lifecycle checks used lightweight host/dependency stubs. No screenshot or FPS result is implied.

## Required before merging or publishing

- Load the generated page and confirm every GLB/texture/module succeeds.
- Inspect actual entry, desk, bed and window views with ceiling off; adjust practical/bounce balance and exposure if necessary.
- Check new chair, books, phone, cables, rug, clothes and slippers for contact, scale and intersections.
- Walk the full route, including the step and bathroom; verify pointer lock, Esc, fallback dragging and camera-motion OFF.
- Compare screen effects ON/OFF, neutral material mode and curtain-open lighting.
- Run the same 48-second benchmark on the same hardware for baseline and preview; retain exported reports. FPS, GPU times and p95 frame times are currently unmeasured.
- After corrections, make the verified preview the entry page and publish using the existing deployment route.

## Optimization limits

The desk shadow map is cached, and the old ceiling shadow source is disabled. Small belongings are merged by material. Desk-derived textures are reduced to 256px; curtain microtexture maps are 128px. The film pass adds one fullscreen draw and reuses existing render targets.

Indirect light is an approximation, not a baked lightmap or real-time GI. Draco/KTX2 conversion and lightmap baking were not performed without the local asset toolchain. Visual quality and measured performance remain the acceptance criteria.
