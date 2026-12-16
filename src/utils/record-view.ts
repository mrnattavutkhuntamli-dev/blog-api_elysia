import type { Context } from 'elysia'
import { sql } from 'drizzle-orm'
import { db } from '../db'
import { articleViews, articles } from '../db/schema'
import { parseUserAgent } from './ua-parser'
import { getClientIP } from './ip'

/**
 * Dedup in-memory: ป้องกันไม่ให้นับ view ซ้ำจาก ip เดียวกันใน 60 วินาที
 * key = `${ip}:${articleId}`, value = timestamp
 */
const recentViews = new Map<string, number>()
const DEDUP_WINDOW_MS = 60_000

// cleanup เป็นระยะ (กัน memory leak)
setInterval(() => {
  const now = Date.now()
  for (const [key, ts] of recentViews) {
    if (now - ts > DEDUP_WINDOW_MS) recentViews.delete(key)
  }
}, DEDUP_WINDOW_MS)

export async function recordArticleView(
  ctx: Context,
  articleId: string,
  options?: {
    userId?: string | null
    skipBots?: boolean
  }
): Promise<{ recorded: boolean; reason?: string }> {
  const { request } = ctx
  const ua = request.headers.get('user-agent')
  const parsed = parseUserAgent(ua)

  // 1. ข้าม bot (default)
  if (options?.skipBots !== false && parsed.deviceType === 'bot') {
    return { recorded: false, reason: 'bot' }
  }

  // 2. Dedup by IP + article (60 วินาที)
  const ip = getClientIP(ctx)
  const dedupKey = `${ip}:${articleId}`
  const now = Date.now()
  const last = recentViews.get(dedupKey)

  if (last && now - last < DEDUP_WINDOW_MS) {
    return { recorded: false, reason: 'dedup' }
  }
  recentViews.set(dedupKey, now)

  // 3. บันทึก view log
  try {
    await db.insert(articleViews).values({
      articleId,
      userId: options?.userId ?? null,
      ipAddress: ip,
      userAgent: ua,
      deviceType: parsed.deviceType,
      browser: parsed.browser,
      os: parsed.os,
      referrer: request.headers.get('referer'),
    })

    // 4. increment viewCount แบบ atomic
    await db
      .update(articles)
      .set({ viewCount: sql`${articles.viewCount} + 1` })
      .where(sql`${articles.id} = ${articleId}`)

    return { recorded: true }
  } catch (err) {
    // ไม่ให้ error ทำ route ล้ม — แค่ log
    console.error('[recordArticleView] failed:', err)
    return { recorded: false, reason: 'error' }
  }
}