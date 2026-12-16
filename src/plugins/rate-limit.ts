import { Elysia } from 'elysia'
import { getClientIP } from '../utils/ip'

type Bucket = {
  count: number
  resetAt: number
}

/**
 * In-memory rate limiter
 * - key = ip (หรือ ip + scope)
 * - sliding window: windowMs
 * - max: จำนวน request สูงสุดใน window
 * - ★ skip ทั้งหมดเมื่อ NODE_ENV=test (กัน test fail จาก quota ข้ามไฟล์)
 */
export function createRateLimit(opts: {
  windowMs: number
  max: number
  scope?: string
}) {
  const buckets = new Map<string, Bucket>()

  setInterval(() => {
    const now = Date.now()
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt < now) buckets.delete(key)
    }
  }, 60_000)

  // ★ ถ้าเป็น test → passthrough (ไม่นับ ไม่ block)
  const isTest = process.env.NODE_ENV === 'test' || process.env.BUN_ENV === 'test'

  return new Elysia({ name: `rate-limit-${opts.scope ?? 'default'}-${opts.max}` })
    .onBeforeHandle({ as: 'scoped' }, (ctx) => {
      const { status, set } = ctx
      const ip = getClientIP(ctx as any)
      const key = `${opts.scope ?? 'default'}:${ip}`
      const now = Date.now()

      let bucket = buckets.get(key)
      if (!bucket || bucket.resetAt < now) {
        bucket = { count: 0, resetAt: now + opts.windowMs }
        buckets.set(key, bucket)
      }

      // ★ ถ้า test → ตั้ง headers แต่ไม่ block
      if (!isTest) {
        bucket.count++
      }

      const remaining = Math.max(0, opts.max - bucket.count)
      const resetSec = Math.ceil((bucket.resetAt - now) / 1000)

      set.headers['x-ratelimit-limit'] = String(opts.max)
      set.headers['x-ratelimit-remaining'] = String(remaining)
      set.headers['x-ratelimit-reset'] = String(resetSec)

      if (!isTest && bucket.count > opts.max) {
        return status(429, {
          error: 'Too many requests',
          code: 'RATE_LIMITED',
          retryAfter: resetSec,
        })
      }
    })
}

export const loginRateLimit = createRateLimit({
  windowMs: 60_000,
  max: 5,
  scope: 'login',
})

export const registerRateLimit = createRateLimit({
  windowMs: 5 * 60_000,
  max: 3,
  scope: 'register',
})

export const apiRateLimit = createRateLimit({
  windowMs: 60_000,
  max: 60,
  scope: 'api',
})