// Image keys are weak: loading a model must not pin its original decoded images.
const resizedImages = new WeakMap();
const isObject = value => value !== null && typeof value === 'object';
const asRoots = roots => roots == null ? [] : Array.isArray(roots) ? roots : roots instanceof Set ? [...roots] : [roots];

function collectResources(roots) {
  const geometry = new Set(), materials = new Set(), textures = new Set(), visited = new Set();
  function uniformTextures(value, seen = new Set()) {
    if (!isObject(value) || seen.has(value)) return;
    if (value.isTexture) { textures.add(value); return; }
    if (ArrayBuffer.isView(value)) return;
    seen.add(value);
    for (const child of Object.values(value)) uniformTextures(child, seen);
  }
  function material(value) {
    if (!value || materials.has(value)) return;
    if (Array.isArray(value)) { for (const item of value) material(item); return; }
    materials.add(value);
    for (const property of Object.values(value)) if (property?.isTexture) textures.add(property);
    if (value.uniforms) uniformTextures(value.uniforms);
  }
  function visit(object) {
    if (!object || visited.has(object)) return;
    visited.add(object);
    if (object.isTexture) { textures.add(object); return; }
    if (object.isMaterial) { material(object); return; }
    if (object.isBufferGeometry) { geometry.add(object); return; }
    if (object.geometry) geometry.add(object.geometry);
    if (object.material) material(object.material);
    // Explicit child traversal also supports resource-only test fixtures.
    for (const child of object.children || []) visit(child);
  }
  for (const root of asRoots(roots)) visit(root);
  return {geometry, materials, textures};
}

function dimensions(image) {
  if (!isObject(image) || Array.isArray(image)) return null;
  const width = Number(image.naturalWidth || image.videoWidth || image.width);
  const height = Number(image.naturalHeight || image.videoHeight || image.height);
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 ? {width, height} : null;
}

function estimatedBytes(texture, image = texture.image) {
  const size = dimensions(image);
  // Comparable conservative RGBA8 estimate, not measured VRAM. Compression,
  // browser texture sharing and driver alignment can change actual allocation.
  return size ? size.width * size.height * 4 * (texture.generateMipmaps === false ? 1 : 4 / 3) : 0;
}

function resizeImage(image, width, height) {
  let canvas;
  if (typeof globalThis.OffscreenCanvas === 'function') canvas = new globalThis.OffscreenCanvas(width, height);
  else if (globalThis.document?.createElement) {
    canvas = globalThis.document.createElement('canvas'); canvas.width = width; canvas.height = height;
  } else throw Error('Canvas resizing is unavailable');
  const context = canvas.getContext('2d');
  if (!context) throw Error('A 2D canvas context is unavailable');
  context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

/**
 * One-time decoded-image budget for loaded, static model textures. Call before
 * cloning or merging furniture. The 2k default retains nearby prop detail;
 * pass maxSize:1024 deliberately for background assets. Source files stay intact.
 * Color space, flipY, wrapping, filters, UV transforms and texture identity stay
 * unchanged. ImageBitmap.close() is deliberately never called on shared sources.
 */
export function optimizeModelTextures(root, {maxSize = 2048} = {}) {
  const limit = Number.isFinite(maxSize) && maxSize >= 1 ? Math.floor(maxSize) : 2048;
  const {textures} = collectResources(root);
  // Snapshot every original image before changing a shared Three.js Source.
  const records = [...textures].map(texture => ({texture, image:texture.image}));
  const report = {maxSize:limit, textures:textures.size, resizedTextures:0, resizedImages:0, cacheHits:0,
    skipped:0, beforeEstimatedMiB:0, afterEstimatedMiB:0, savedEstimatedMiB:0, errors:[]};
  let before = 0, after = 0;
  const failed = new Set();
  for (const {texture, image} of records) {
    before += estimatedBytes(texture, image);
    const size = dimensions(image);
    if (texture.isVideoTexture || texture.isDataTexture || texture.isCompressedTexture || texture.isCubeTexture || texture.isRenderTargetTexture || !size || image?.data) {
      report.skipped++; continue;
    }
    if (Math.max(size.width, size.height) <= limit) continue;
    if (failed.has(image)) { report.skipped++; continue; }
    const scale = limit / Math.max(size.width, size.height);
    const width = Math.max(1, Math.round(size.width * scale)), height = Math.max(1, Math.round(size.height * scale));
    const key = `${width}x${height}`;
    let variants = resizedImages.get(image), canvas = variants?.get(key);
    try {
      if (canvas) report.cacheHits++;
      else {
        canvas = resizeImage(image, width, height);
        if (!variants) { variants = new Map(); resizedImages.set(image, variants); }
        variants.set(key, canvas); report.resizedImages++;
      }
      texture.image = canvas; texture.needsUpdate = true; report.resizedTextures++;
    } catch (error) {
      failed.add(image); report.skipped++;
      report.errors.push(error?.message || String(error));
    }
  }
  for (const {texture} of records) after += estimatedBytes(texture);
  const mib = bytes => Math.round(bytes / 1048576 * 100) / 100;
  report.beforeEstimatedMiB = mib(before); report.afterEstimatedMiB = mib(after);
  report.savedEstimatedMiB = mib(Math.max(0, before - after));
  return report;
}

/**
 * Dispose only resources explicitly reachable from retired roots. keepRoots
 * must contain every live scene/cache sharing those resources, including hidden
 * objects. This does not detach objects, close images, scan renderer internals or
 * dispose unrelated resources. Keep render-target disposal with its owner.
 */
export function releaseUnusedResources(roots, {keepRoots = []} = {}) {
  const retired = collectResources(roots), kept = collectResources(keepRoots);
  const report = {disposedGeometries:0, disposedMaterials:0, disposedTextures:0,
    protectedGeometries:0, protectedMaterials:0, protectedTextures:0, errors:[]};
  for (const [type, disposed, protectedCount] of [
    ['textures','disposedTextures','protectedTextures'],
    ['materials','disposedMaterials','protectedMaterials'],
    ['geometry','disposedGeometries','protectedGeometries'],
  ]) {
    for (const resource of retired[type]) {
      if (kept[type].has(resource) || resource.isRenderTargetTexture) { report[protectedCount]++; continue; }
      if (typeof resource.dispose !== 'function') continue;
      try { resource.dispose(); report[disposed]++; }
      catch (error) { report.errors.push(error?.message || String(error)); }
    }
  }
  return report;
}
