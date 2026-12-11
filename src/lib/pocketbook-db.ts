import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { CachedApiRecord, PocketbookBookmark } from './types'

interface KStatDbSchema extends DBSchema {
  api_cache: {
    key: string
    value: CachedApiRecord
  }
  bookmarks: {
    key: string
    value: PocketbookBookmark
  }
}

const DB_NAME = 'k-stat-pulse-db'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<KStatDbSchema>> | null = null

function getDb(): Promise<IDBPDatabase<KStatDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<KStatDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('api_cache')) {
          db.createObjectStore('api_cache', { keyPath: 'cacheKey' })
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          db.createObjectStore('bookmarks', { keyPath: 'id' })
        }
      },
    })
  }
  return dbPromise
}

/**
 * Saves ONLY verified live official API responses into IndexedDB for offline PWA viewing.
 */
export async function saveLiveResponseToPocketbook(record: CachedApiRecord): Promise<void> {
  try {
    const db = await getDb()
    await db.put('api_cache', record)
  } catch {
    // Ignore storage quota / private-browsing errors cleanly
  }
}

export async function readCachedApiResponse<T>(cacheKey: string): Promise<(CachedApiRecord & { payload: T }) | null> {
  try {
    const db = await getDb()
    const rec = await db.get('api_cache', cacheKey)
    if (!rec) return null
    return rec as CachedApiRecord & { payload: T }
  } catch {
    return null
  }
}

export async function listAllCachedApiRecords(): Promise<CachedApiRecord[]> {
  try {
    const db = await getDb()
    const all = await db.getAll('api_cache')
    return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  } catch {
    return []
  }
}

export async function clearOfflineApiCache(): Promise<void> {
  try {
    const db = await getDb()
    await db.clear('api_cache')
  } catch {
    // noop
  }
}

export async function listBookmarks(): Promise<PocketbookBookmark[]> {
  try {
    const db = await getDb()
    const all = await db.getAll('bookmarks')
    return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  } catch {
    return []
  }
}

export async function upsertBookmark(bookmark: PocketbookBookmark): Promise<void> {
  const db = await getDb()
  await db.put('bookmarks', bookmark)
}

export async function removeBookmark(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('bookmarks', id)
}
