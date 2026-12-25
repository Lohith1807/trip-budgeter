import { TOKEN_KEY } from './client';

const MAX_CACHE_ENTRIES = 60;
const cache = new Map();
const inflight = new Map();

function scopedKey(key) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) || '' : '';
  const suffix = token ? token.slice(-16) : 'anon';
  return `${suffix}:${key}`;
}

/** O(1) LRU lookup: promotes hit entry to most-recently-used position. */
export function getCachedValue(key) {
  const full = scopedKey(key);
  if (!cache.has(full)) return null;
  const entry = cache.get(full);
  cache.delete(full);
  cache.set(full, entry);
  return entry.data;
}

export function setCachedValue(key, data) {
  const full = scopedKey(key);
  if (cache.has(full)) cache.delete(full);
  else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(full, { data, updatedAt: Date.now() });
  return data;
}

/** Deduplicates identical concurrent GET requests and updates LRU cache. */
export async function fetchDeduped(key, fetcher) {
  const full = scopedKey(key);
  if (inflight.has(full)) {
    return inflight.get(full);
  }
  const promise = Promise.resolve()
    .then(fetcher)
    .then((data) => {
      setCachedValue(key, data);
      return data;
    })
    .finally(() => {
      inflight.delete(full);
    });
  inflight.set(full, promise);
  return promise;
}

export function updateCachedByPrefix(prefix, updater) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) || '' : '';
  const targetPrefix = `${token ? token.slice(-16) : 'anon'}:${prefix}`;
  for (const [k, entry] of cache.entries()) {
    if (k.startsWith(targetPrefix) && entry?.data) {
      cache.set(k, { data: updater(entry.data), updatedAt: Date.now() });
    }
  }
}

export function invalidateApiCache(prefix = '') {
  if (!prefix) {
    cache.clear();
    return;
  }
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) || '' : '';
  const targetPrefix = `${token ? token.slice(-16) : 'anon'}:${prefix}`;
  for (const k of cache.keys()) {
    if (k.startsWith(targetPrefix)) cache.delete(k);
  }
}
