interface CacheEntry<T> {
  value: T
  expiresAt: number
  storedAt: string
}

const MAX_ENTRIES = 250
const store = new Map<string, CacheEntry<unknown>>()

export function getCached<T>(key: string): { value: T; storedAt: string } | null {
  const entry = store.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    store.delete(key)
    return null
  }
  // Refresh LRU recency
  store.delete(key)
  store.set(key, entry)
  return { value: entry.value as T, storedAt: entry.storedAt }
}

export function setCached<T>(key: string, value: T, ttlMs: number): string {
  if (store.size >= MAX_ENTRIES) {
    const oldestKey = store.keys().next().value
    if (oldestKey !== undefined) store.delete(oldestKey)
  }
  const storedAt = new Date().toISOString()
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
    storedAt,
  })
  return storedAt
}

export function clearCache(prefix?: string): number {
  if (!prefix) {
    const size = store.size
    store.clear()
    return size
  }
  let removed = 0
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key)
      removed++
    }
  }
  return removed
}
