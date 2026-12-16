/**
 * Simple in-memory LRU-ish cache with TTL
 * - Key = string (ใช้ URL + query เป็น key)
 * - TTL = milliseconds
 * - Auto-invalidate เมื่อถึง TTL
 */
type CacheEntry<T> = {
  value: T
  expiresAt: number
}

const store = new Map<string, CacheEntry<unknown>>()
const DEFAULT_TTL = 30_000 // 30 วินาที

// cleanup expired ทุก 60 วิ
setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store) {
    if (entry.expiresAt < now) store.delete(key)
  }
}, 60_000)

export const cache = {
  get<T>(key: string): T | null {
    const entry = store.get(key)
    if (!entry) return null
    if (entry.expiresAt < Date.now()) {
      store.delete(key)
      return null
    }
    return entry.value as T
  },

  set<T>(key: string, value: T, ttl = DEFAULT_TTL): void {
    store.set(key, { value, expiresAt: Date.now() + ttl })
  },

  /** ลบ key ที่ขึ้นต้นด้วย prefix */
  invalidatePrefix(prefix: string): number {
    let count = 0
    for (const key of store.keys()) {
      if (key.startsWith(prefix)) {
        store.delete(key)
        count++
      }
    }
    return count
  },

  clear(): void {
    store.clear()
  },

  stats() {
    return {
      size: store.size,
      keys: Array.from(store.keys()),
    }
  },
}