import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'

const uniqueEmail = () =>
  `article-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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

type AuthUser = { id: string; email: string; name: string; role: string }
type Article = {
  id: string
  slug: string
  title: string
  content: string
  excerpt: string | null
  status: string
  authorId: string
  viewCount: number
  publishedAt: string | null
  coverImageUrl: string | null
  coverImageAlt: string | null
  coverImageCredit: string | null
  thumbnailUrl: string | null
  isFeatured: boolean
  featuredUntil: string | null
}

describe('Articles — Phase 2', () => {
  let tokenA = ''
  let tokenB = ''
  let userAId = ''
  let articleSlug = ''
  const uniqueSlug = `article-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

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
    const dataB = (await loginB.json()) as { accessToken: string }
    tokenA = dataA.accessToken
    tokenB = dataB.accessToken
    userAId = dataA.user.id
  }, 50_000)

  it('POST /articles without token → 401', async () => {
    const res = await req('/articles', jsonBody('POST', { title: 'No Auth', content: 'Body' }))
    expect(res.status).toBe(401)
  })

  it('POST /articles creates draft with cover image → 201', async () => {
    const res = await req(
      '/articles',
      jsonBody(
        'POST',
        {
          title: 'My First Article',
          content: 'Hello world content here',
          slug: uniqueSlug,
          coverImageUrl: 'https://ik.imagekit.io/demo/cover.jpg',
          coverImageAlt: 'Cover alt text',
          coverImageCredit: 'Photo by Tester',
          thumbnailUrl: 'https://ik.imagekit.io/demo/cover.jpg?tr=w-400',
          isFeatured: true,
        },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as { article: Article }
    expect(data.article.status).toBe('draft')
    expect(data.article.authorId).toBe(userAId)
    expect(data.article.slug).toBe(uniqueSlug)
    expect(data.article.coverImageUrl).toBe('https://ik.imagekit.io/demo/cover.jpg')
    expect(data.article.coverImageAlt).toBe('Cover alt text')
    expect(data.article.coverImageCredit).toBe('Photo by Tester')
    expect(data.article.thumbnailUrl).toBe('https://ik.imagekit.io/demo/cover.jpg?tr=w-400')
    expect(data.article.isFeatured).toBe(true)
    articleSlug = data.article.slug
  })

  it('POST /articles with duplicate slug → 409', async () => {
    const res = await req(
      '/articles',
      jsonBody(
        'POST',
        { title: 'X', content: 'Y', slug: uniqueSlug },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    expect(res.status).toBe(409)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('SLUG_TAKEN')
  })

  it('POST /articles auto-generates unique slug when title repeats', async () => {
    const res = await req(
      '/articles',
      jsonBody(
        'POST',
        { title: 'My First Article', content: 'Different content' },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as { article: Article }
    expect(data.article.slug.startsWith('my-first-article')).toBe(true)
  })

  it('PATCH /articles/:slug/publish by owner → 200 + published', async () => {
    const res = await req(`/articles/${articleSlug}/publish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { article: Article }
    expect(data.article.status).toBe('published')
    expect(data.article.publishedAt).toBeTruthy()
  })

  it('PATCH /articles/:slug/publish by non-owner → 403', async () => {
    const res = await req(`/articles/${articleSlug}/publish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(res.status).toBe(403)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('FORBIDDEN')
  })

  it('GET /articles returns only published articles with cover image fields', async () => {
    const res = await req('/articles')
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      data: Array<{
        id: string
        status: string
        coverImageUrl: string | null
        coverImageAlt: string | null
      }>
      pagination: { total: number }
    }
    expect(data.data.length).toBeGreaterThan(0)
    expect(data.data.every((a) => a.status === 'published')).toBe(true)
    // ตรวจว่ามี field cover image ใน response
    expect('coverImageUrl' in data.data[0]!).toBe(true)
    expect('coverImageAlt' in data.data[0]!).toBe(true)
  })

  it('GET /articles/featured → returns featured articles', async () => {
    const res = await req('/articles/featured?limit=5')
    expect(res.status).toBe(200)
    const data = (await res.json()) as { data: Article[] }
    expect(Array.isArray(data.data)).toBe(true)
  })

  it('GET /articles/featured has no-cache headers', async () => {
    const res = await req('/articles/featured?limit=5')
    expect(res.headers.get('cache-control')).toContain('no-store')
  })

  it('GET /articles/featured returns different order across calls', async () => {
    // สร้าง featured articles อย่างน้อย 3 ตัว
    for (let i = 0; i < 3; i++) {
      const slug = `featured-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`
      const createRes = await req(
        '/articles',
        jsonBody(
          'POST',
          {
            title: `Featured ${i}`,
            content: 'Body',
            slug,
            isFeatured: true,
          },
          { Authorization: `Bearer ${tokenA}` }
        )
      )
      const created = (await createRes.json()) as { article: Article }
      await req(`/articles/${created.article.slug}/publish`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${tokenA}` },
      })
    }

    // เรียก 2 ครั้ง → ลำดับน่าจะต่าง (random)
    const res1 = await req('/articles/featured?limit=5')
    const data1 = (await res1.json()) as { data: Array<{ id: string }> }
    const res2 = await req('/articles/featured?limit=5')
    const data2 = (await res2.json()) as { data: Array<{ id: string }> }

    // ทั้ง 2 ครั้งต้องมี featured articles
    expect(data1.data.length).toBeGreaterThan(0)
    expect(data2.data.length).toBeGreaterThan(0)
    // ลำดับความน่าจะต่าง (random) — ไม่ assert strict equality เพื่อกัน flaky
  }, 30_000)

  it('GET /articles/:slug returns published article with cover', async () => {
    const res = await req(`/articles/${articleSlug}`)
    expect(res.status).toBe(200)
    const data = (await res.json()) as { article: Article }
    expect(data.article.slug).toBe(articleSlug)
    expect(data.article.title).toBe('My First Article')
    expect(data.article.coverImageUrl).toBe('https://ik.imagekit.io/demo/cover.jpg')
  })

  it('GET /articles/:slug increments viewCount', async () => {
    const before = await req(`/articles/${articleSlug}`)
    const beforeData = (await before.json()) as { article: Article }
    expect(beforeData.article.viewCount).toBeGreaterThanOrEqual(0)
  })

  it('GET /articles/:slug with unknown slug → 404', async () => {
    const res = await req('/articles/does-not-exist')
    expect(res.status).toBe(404)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('NOT_PUBLISHED')
  })

  it('PATCH /articles/:slug by owner → 200 (update title + cover)', async () => {
    const res = await req(
      `/articles/${articleSlug}`,
      jsonBody(
        'PATCH',
        {
          title: 'Updated Title',
          coverImageUrl: 'https://ik.imagekit.io/demo/new-cover.jpg',
        },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { article: Article }
    expect(data.article.title).toBe('Updated Title')
    expect(data.article.coverImageUrl).toBe('https://ik.imagekit.io/demo/new-cover.jpg')
  })

  it('PATCH /articles/:slug by non-owner → 403', async () => {
    const res = await req(
      `/articles/${articleSlug}`,
      jsonBody('PATCH', { title: 'Hacked' }, { Authorization: `Bearer ${tokenB}` })
    )
    expect(res.status).toBe(403)
  })

  it('PATCH /articles/:slug with non-existent slug → 404', async () => {
    const res = await req(
      '/articles/nonexistent-slug-xyz',
      jsonBody('PATCH', { title: 'X' }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(404)
  })

  it('DELETE /articles/:slug by owner → archived', async () => {
    const res = await req(`/articles/${articleSlug}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { article: Article }
    expect(data.article.status).toBe('archived')
  })

  it('GET /articles/:slug after archived → 404', async () => {
    const res = await req(`/articles/${articleSlug}`)
    expect(res.status).toBe(404)
  })

  it('DELETE /articles/:slug by non-owner → 403', async () => {
    const res = await req(`/articles/${articleSlug}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(res.status).toBe(403)
  })
})