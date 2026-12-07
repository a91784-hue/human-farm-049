import {CHECKPOINTS as CHAPTER_ONE_CHECKPOINTS, readSave as readLegacySave} from '../chapter01/state.js';
import {CORRIDOR_CHECKPOINTS} from '../chapter02/state.js';

export const PROGRESS_KEY = 'human-farm:v3:progress:v2';

function canonicalPoint(chapter, checkpoint) {
  if (typeof checkpoint !== 'string') return null;
  if (chapter === 1 && CHAPTER_ONE_CHECKPOINTS.includes(checkpoint)) {
    // The old final screen is now the entrance to the next playable chapter.
    if (checkpoint === 'complete') return {chapter: 2, checkpoint: 'corridor-enter'};
    return {chapter: 1, checkpoint};
  }
  if (chapter === 2 && CORRIDOR_CHECKPOINTS.includes(checkpoint)) return {chapter: 2, checkpoint};
  return null;
}

function snapshot(point, savedAt) {
  return {version: 2, ...point, savedAt: typeof savedAt === 'string' ? savedAt : null};
}

/**
 * Read without mutation. A legacy save is considered only if the V2 key is
 * absent; corruption must not silently replace newer progress with an older
 * checkpoint. Completed legacy Chapter 01 saves enter Chapter 02, while a
 * legacy door save still lets the player cross the physical entrance.
 */
export function readProgress(storage) {
  let raw;
  try { raw = storage.getItem(PROGRESS_KEY); } catch { return null; }
  if (raw !== null && raw !== undefined) {
    try {
      const value = JSON.parse(raw);
      if (value?.version !== 2) return null;
      const point = canonicalPoint(value.chapter, value.checkpoint);
      return point ? snapshot(point, value.savedAt) : null;
    } catch { return null; }
  }
  const legacy = readLegacySave(storage);
  if (!legacy) return null;
  const point = canonicalPoint(1, legacy.checkpoint);
  return point ? snapshot(point, legacy.savedAt) : null;
}

/** Invalid points and blocked/full storage return false; no other key is edited. */
export function writeProgress(storage, chapter, checkpoint) {
  const point = canonicalPoint(chapter, checkpoint);
  if (!point) return false;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(snapshot(point, new Date().toISOString())));
    return true;
  } catch { return false; }
}
