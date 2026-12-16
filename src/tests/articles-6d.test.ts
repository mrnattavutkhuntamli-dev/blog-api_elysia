import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'

// ---------- helpers (pattern เดียวกับ articles.test.ts) ----------
const uniqueEmail = () =>
  `article6d-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
const PASSWORD = 'supersecret123'

async function req(path: string, init: RequestInit = {}) {
  return app.handle(new Request(`http://localhost${path}`, init))
}

const jsonBody = (
  method: string,
  body: unknown,
  headers: Record<string, string> = {}
) => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

type AuthUser = { id: string; email: string; name: string; role: string }
type Article = {
  id: string
  slug: string
  title: string
  content?: string
  excerpt: string | null
  status: string
  authorId: string
  categoryId: string | null
  viewCount: number
  publishedAt: string | null
  isFeatured: boolean
  featuredUntil: string | null
  scheduledAt?: string | null
  commentCount?: number
}

// ---------- helper: สร้าง + publish article ----------
async function createAndPublish(
  token: string,
  overrides: Record<string, unknown> = {}
): Promise<Article> {
  const slug = `a6d-${uid()}`
  const createRes = await req(
    '/articles',
    jsonBody(
      'POST',
      {
        title: overrides.title ?? `Title ${slug}`,
        content: overrides.content ?? 'Body content',
        slug,
        ...overrides,
      },
      { Authorization: `Bearer ${token}` }
    )
  )
  const created = (await createRes.json()) as { article: Article }
  await req(`/articles/${created.article.slug}/publish`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  })
  return created.article
}

describe('Articles — Phase 6D (Enhancements)', () => {
  let tokenA = ''
  let tokenB = ''
  let userAId = ''
  let userBId = ''
  let categoryId = ''

  beforeAll(async () => {
    const emailA = uniqueEmail()
    const emailB = uniqueEmail()

    await Promise.all([
      req('/auth/register', jsonBody('POST', { email: emailA, password: PASSWORD, name: 'Author A' })),
      req('/auth/register', jsonBody('POST', { email: emailB, password: PASSWORD, name: 'Author B' })),
    ])

    const [loginA, loginB] = await Promise.all([
      req('/auth/login', jsonBody('POST', { email: emailA, password: PASSWORD })),
      req('/auth/login', jsonBody('POST', { email: emailB, password: PASSWORD })),
    ])

    const dataA = (await loginA.json()) as { accessToken: string; user: AuthUser }
    const dataB = (await loginB.json()) as { accessToken: string; user: AuthUser }
    tokenA = dataA.accessToken
    tokenB = dataB.accessToken
    userAId = dataA.user.id
    userBId = dataB.user.id

    // หา category ที่มีอยู่ (seed) — ถ้าไม่มีก็ข้าม
    const catRes = await req('/categories')
    if (catRes.status === 200) {
      const catData = (await catRes.json()) as { data?: Array<{ id: string }> } | Array<{ id: string }>
      const list = Array.isArray(catData) ? catData : catData.data ?? []
      const first = list[0]
      if (first) categoryId = first.id
    }
  }, 50_000)

  // ================================================================
  //  1. GET /articles/:slug — commentCount
  // ================================================================
  describe('1. GET /articles/:slug — commentCount', () => {
    it('returns commentCount = 0 when no comments', async () => {
      const article = await createAndPublish(tokenA)
      const res = await req(`/articles/${article.slug}`)
      expect(res.status).toBe(200)
      const data = (await res.json()) as { article: Article }
      expect(data.article.commentCount).toBe(0)
    })

    it('returns commentCount = N after N visible comments', async () => {
      const article = await createAndPublish(tokenA)
      for (let i = 0; i < 3; i++) {
        const cRes = await req(
          `/articles/${article.slug}/comments`,
          jsonBody(
            'POST',
            { content: `Comment ${i}` },
            { Authorization: `Bearer ${tokenA}` }
          )
        )
        expect(cRes.status).toBe(201)
      }
      const res = await req(`/articles/${article.slug}`)
      const data = (await res.json()) as { article: Article }
      expect(data.article.commentCount).toBe(3)
    }, 30_000)

    it('does not count hidden comments', async () => {
      const article = await createAndPublish(tokenA)
      const c1Res = await req(
        `/articles/${article.slug}/comments`,
        jsonBody('POST', { content: 'visible' }, { Authorization: `Bearer ${tokenA}` })
      )
      const c1 = (await c1Res.json()) as { comment: { id: string } }
      await req(
        `/articles/${article.slug}/comments`,
        jsonBody('POST', { content: 'to-hide' }, { Authorization: `Bearer ${tokenA}` })
      )

      const before = await req(`/articles/${article.slug}`)
      const beforeData = (await before.json()) as { article: Article }
      expect(beforeData.article.commentCount).toBe(2)

      const hideRes = await req(`/admin/comments/${c1.comment.id}/hide`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${tokenA}` },
      })
      if (hideRes.status === 200) {
        const after = await req(`/articles/${article.slug}`)
        const afterData = (await after.json()) as { article: Article }
        expect(afterData.article.commentCount).toBe(1)
      }
    }, 30_000)

    it('GET /articles (list) does NOT include commentCount', async () => {
      const res = await req('/articles?limit=5')
      expect(res.status).toBe(200)
      const data = (await res.json()) as { data: Array<Record<string, unknown>> }
      if (data.data.length > 0) {
        expect('commentCount' in data.data[0]!).toBe(false)
      }
    })
  })

  // ================================================================
  //  2. GET /articles/:slug/related
  // ================================================================
  describe('2. GET /articles/:slug/related', () => {
    it('returns related articles sharing tags (published only, excludes self)', async () => {
      const tagSlug = `tag-${uid()}`
      const tagRes = await req(
        '/tags',
        jsonBody(
          'POST',
          { name: `Tag ${tagSlug}`, slug: tagSlug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      expect([200, 201]).toContain(tagRes.status)
      const tagData = (await tagRes.json()) as { tag: { id: string; slug: string } }

      const main = await createAndPublish(tokenA, { title: 'Main Article' })
      const rel1 = await createAndPublish(tokenA, { title: 'Related 1' })
      const rel2 = await createAndPublish(tokenA, { title: 'Related 2' })
      const unrelated = await createAndPublish(tokenA, { title: 'Unrelated' })

      // ★ แก้: ส่ง tagIds (array) ไม่ใช่ tagId
      for (const slug of [main.slug, rel1.slug, rel2.slug]) {
        const attachRes = await req(
          `/articles/${slug}/tags`,
          jsonBody(
            'POST',
            { tagIds: [tagData.tag.id] },
            { Authorization: `Bearer ${tokenA}` }
          )
        )
        expect(attachRes.status).toBe(200)
      }

      const res = await req(`/articles/${main.slug}/related?limit=5`)
      expect(res.status).toBe(200)
      const data = (await res.json()) as { data: Article[] }
      expect(Array.isArray(data.data)).toBe(true)
      const slugs = data.data.map((a) => a.slug)
      expect(slugs).toContain(rel1.slug)
      expect(slugs).toContain(rel2.slug)
      expect(slugs).not.toContain(main.slug)
      expect(slugs).not.toContain(unrelated.slug)
    }, 30_000)  // ★ เพิ่ม timeout

    it('returns related by category when no tags', async () => {
      if (!categoryId) return
      const main = await createAndPublish(tokenA, {
        title: 'Main Cat',
        categoryId,
      })
      const rel = await createAndPublish(tokenA, {
        title: 'Rel Cat',
        categoryId,
      })

      const res = await req(`/articles/${main.slug}/related?limit=5`)
      expect(res.status).toBe(200)
      const data = (await res.json()) as { data: Article[] }
      const slugs = data.data.map((a) => a.slug)
      expect(slugs).toContain(rel.slug)
      expect(slugs).not.toContain(main.slug)
    })

    it('default limit = 5', async () => {
      const tagSlug = `tag-limit-${uid()}`
      const tagRes = await req(
        '/tags',
        jsonBody(
          'POST',
          { name: `Tag ${tagSlug}`, slug: tagSlug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      const tagData = (await tagRes.json()) as { tag: { id: string } }

      const main = await createAndPublish(tokenA, { title: 'Limit Main' })
      for (let i = 0; i < 7; i++) {
        const r = await createAndPublish(tokenA, { title: `Limit Rel ${i}` })
        // ★ แก้: tagIds (array)
        await req(
          `/articles/${main.slug}/tags`,
          jsonBody('POST', { tagIds: [tagData.tag.id] }, { Authorization: `Bearer ${tokenA}` })
        )
        await req(
          `/articles/${r.slug}/tags`,
          jsonBody('POST', { tagIds: [tagData.tag.id] }, { Authorization: `Bearer ${tokenA}` })
        )
      }

      const res = await req(`/articles/${main.slug}/related`)
      expect(res.status).toBe(200)
      const data = (await res.json()) as { data: Article[] }
      expect(data.data.length).toBeLessThanOrEqual(5)
    }, 60_000)

    it('unknown slug → 404', async () => {
      const res = await req('/articles/does-not-exist-6d/related')
      expect(res.status).toBe(404)
    })
  })

  // ================================================================
  //  3. GET /articles/popular
  // ================================================================
  describe('3. GET /articles/popular', () => {
    it('default range=7d returns array', async () => {
      const res = await req('/articles/popular')
      expect(res.status).toBe(200)
      const data = (await res.json()) as { data: Article[]; range: string }
      expect(Array.isArray(data.data)).toBe(true)
      expect(data.range).toBe('7d')
    })

    it('range=30d works', async () => {
      const res = await req('/articles/popular?range=30d')
      expect(res.status).toBe(200)
      const data = (await res.json()) as { range: string }
      expect(data.range).toBe('30d')
    })

    it('range=all uses viewCount', async () => {
      const res = await req('/articles/popular?range=all')
      expect(res.status).toBe(200)
      const data = (await res.json()) as { data: Article[]; range: string }
      expect(data.range).toBe('all')
      for (let i = 1; i < data.data.length; i++) {
        expect(data.data[i - 1]!.viewCount).toBeGreaterThanOrEqual(data.data[i]!.viewCount)
      }
    })

    it('invalid range falls back to 7d', async () => {
      const res = await req('/articles/popular?range=invalid')
      expect(res.status).toBe(200)
      const data = (await res.json()) as { range: string }
      expect(data.range).toBe('7d')
    })

    it('respects limit', async () => {
      const res = await req('/articles/popular?limit=2')
      expect(res.status).toBe(200)
      const data = (await res.json()) as { data: Article[] }
      expect(data.data.length).toBeLessThanOrEqual(2)
    })

    it('has no-store cache header', async () => {
      const res = await req('/articles/popular')
      expect(res.headers.get('cache-control')).toContain('no-store')
    })
  })

  // ================================================================
  //  4. PATCH /articles/:slug/schedule + lazy publish
  // ================================================================
  describe('4. PATCH /articles/:slug/schedule + lazy publish', () => {
    it('schedules a draft for the future → 200 + scheduledAt set', async () => {
      const slug = `sched-${uid()}`
      const createRes = await req(
        '/articles',
        jsonBody(
          'POST',
          { title: 'Scheduled', content: 'Body', slug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      expect(createRes.status).toBe(201)

      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
      const res = await req(
        `/articles/${slug}/schedule`,
        jsonBody('PATCH', { publishAt: future }, { Authorization: `Bearer ${tokenA}` })
      )
      expect(res.status).toBe(200)
      const data = (await res.json()) as { article: Article }
      expect(data.article.scheduledAt).toBeTruthy()
      expect(data.article.status).toBe('draft')
    })

    it('rejects past date → 400', async () => {
      const slug = `sched-past-${uid()}`
      await req(
        '/articles',
        jsonBody(
          'POST',
          { title: 'Past', content: 'Body', slug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      const past = new Date(Date.now() - 60 * 1000).toISOString()
      const res = await req(
        `/articles/${slug}/schedule`,
        jsonBody('PATCH', { publishAt: past }, { Authorization: `Bearer ${tokenA}` })
      )
      expect(res.status).toBe(400)
    })

    it('rejects schedule on already published → 409', async () => {
      const article = await createAndPublish(tokenA)
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
      const res = await req(
        `/articles/${article.slug}/schedule`,
        jsonBody('PATCH', { publishAt: future }, { Authorization: `Bearer ${tokenA}` })
      )
      expect(res.status).toBe(409)
    })

    it('non-owner cannot schedule → 403', async () => {
      const slug = `sched-nonowner-${uid()}`
      await req(
        '/articles',
        jsonBody(
          'POST',
          { title: 'NonOwner', content: 'Body', slug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
      const res = await req(
        `/articles/${slug}/schedule`,
        jsonBody('PATCH', { publishAt: future }, { Authorization: `Bearer ${tokenB}` })
      )
      expect(res.status).toBe(403)
    })

    it('lazy publish: draft with scheduledAt in past auto-publishes on list', async () => {
      const slug = `sched-lazy-${uid()}`
      const createRes = await req(
        '/articles',
        jsonBody(
          'POST',
          { title: 'Lazy', content: 'Body', slug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      const created = (await createRes.json()) as { article: Article }

      // ★ simulate "ถึงเวลาแล้ว" โดย update DB ตรงๆ
      const { db } = await import('../../src/db')
      const { articles } = await import('../../src/db/schema')
      const { eq } = await import('drizzle-orm')
      await db
        .update(articles)
        .set({ scheduledAt: new Date(Date.now() - 60 * 1000) })
        .where(eq(articles.id, created.article.id))

      // ★ เรียก GET /articles → lazy publish ควร trigger
      const listRes = await req('/articles?limit=50')
      expect(listRes.status).toBe(200)

      // ★ ตรวจว่า article ถูก publish แล้ว
      const detailRes = await req(`/articles/${slug}`)
      expect(detailRes.status).toBe(200)
      const detail = (await detailRes.json()) as { article: Article }
      expect(detail.article.status).toBe('published')
    }, 30_000)

    it('DELETE /articles/:slug/schedule clears scheduledAt', async () => {
      const slug = `sched-clear-${uid()}`
      await req(
        '/articles',
        jsonBody(
          'POST',
          { title: 'Clear', content: 'Body', slug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString()
      await req(
        `/articles/${slug}/schedule`,
        jsonBody('PATCH', { publishAt: future }, { Authorization: `Bearer ${tokenA}` })
      )
      const res = await req(`/articles/${slug}/schedule`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenA}` },
      })
      expect(res.status).toBe(200)
      const data = (await res.json()) as { article: Article }
      expect(data.article.scheduledAt).toBeNull()
    })
  })

  // ================================================================
  //  5. POST /articles/:slug/view
  // ================================================================
  describe('5. POST /articles/:slug/view', () => {
    it('logs a view (anonymous allowed) → 200 { recorded }', async () => {
      const article = await createAndPublish(tokenA)
      const res = await req(`/articles/${article.slug}/view`, { method: 'POST' })
      expect(res.status).toBe(200)
      const data = (await res.json()) as { recorded: boolean; reason?: string }
      expect(typeof data.recorded).toBe('boolean')
    })

    it('returns 404 for unknown slug', async () => {
      const res = await req('/articles/does-not-exist-xyz/view', { method: 'POST' })
      expect(res.status).toBe(404)
    })

    it('has no-store cache header', async () => {
      const article = await createAndPublish(tokenA)
      const res = await req(`/articles/${article.slug}/view`, { method: 'POST' })
      expect(res.headers.get('cache-control')).toContain('no-store')
    })

    it('dedup: 2 calls from same IP within 60s → 2nd recorded=false', async () => {
      const article = await createAndPublish(tokenA)
      const res1 = await req(`/articles/${article.slug}/view`, { method: 'POST' })
      const d1 = (await res1.json()) as { recorded: boolean; reason?: string }
      const res2 = await req(`/articles/${article.slug}/view`, { method: 'POST' })
      const d2 = (await res2.json()) as { recorded: boolean; reason?: string }

      expect(d2.recorded).toBe(false)
      if (d1.recorded) {
        expect(d2.reason).toBe('dedup')
      }
    })

    it('with auth → still works + userId recorded (no crash)', async () => {
      const article = await createAndPublish(tokenA)
      const res = await req(`/articles/${article.slug}/view`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
      })
      expect(res.status).toBe(200)
      const data = (await res.json()) as { recorded: boolean }
      expect(typeof data.recorded).toBe('boolean')
    })
  })
})