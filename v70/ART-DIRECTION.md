> **과거 V60 기록 — 현재 V70 결과가 아닙니다.** 아래 내용은 이전 단계에서 복사된 자료이며, 링크의 버전 숫자가 바뀌어 있어도 V70의 완성도나 성능 근거로 사용하지 않습니다. 현재 결과는 [V70 검수 보고서](review/README.md)를 확인하세요.

# V60 surface and signage pass

The inherited room/corridor/control/farm/street layouts, collision bounds and player routes are retained. The starting room uses the existing scanned wall source for its concrete floor, retains necessary furniture, and adds ceiling services, a drainage grate and a service vent to static material batches. The bare room shell changes from 5,736 to 6,404 triangles and 14 to 15 material batches (+668 triangles, +1 service-metal batch); these are geometry counters, not measured FPS.

The shared `decay.js` field modulates existing PBR albedo, roughness and metalness with mineral bloom, damp runoff, pitting and oxidation. One 256×256 RGBA texture (256 KiB base plus mipmaps) is shared across materials. There is one additional texture sample per affected fragment and no extra draw call, animation or real-time light. This is a style implementation, not a measured performance result.

`applyDecayMaterial(material,{kind:'concrete'|'metal'|'cloth'|'generic',strength:1,scale:1})` preserves original textures and shader hooks. `applyDecayToRoot(root,{strength:.8,clone:true})` adapts licensed furniture without mutating its shared source material. Bird/skinned meshes and screen/lens/glass branches are deliberately excluded; the close bird has its own authored treatment.

`symbols.js` paints into the existing atlases. A common angular avian eye is accompanied by human, food, exit, lever, prohibition and record symbols, identifiers and barcodes. Long decorative English/Korean prose is removed from diegetic labels. Wear never obscures the essential identifier.

CH02 rear darkness is lifted from 0.018 to 0.10 because the old outgoing-light multiplier also suppressed the flashlight. It stays dark while allowing the actual spotlight to reveal nearby materials. It is not shadow-correct occlusion.

Automated checks in `tests/v60-art.test.js` verify unchanged collision/floor geometry in all five areas, shared-field reuse, shader-hook/PBR preservation, no adaptation of birds/screens, and digits-only label text. Full browser shader compilation, readability and timing remain host integration checks.
