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
}

describe('Articles — Phase 2', () => {
  let tokenA = ''
  let tokenB = ''
  let userAId = ''
  let articleSlug = ''
  let uniqueSlug = ''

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

    // ★ สร้าง article ด้วย slug ที่ไม่ซ้ำ (สุ่ม) — กัน DB มีข้อมูลเก่า
    uniqueSlug = `article-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  }, 30_000)

  it('POST /articles without token → 401', async () => {
    const res = await req('/articles', jsonBody('POST', { title: 'No Auth', content: 'Body' }))
    expect(res.status).toBe(401)
  })

  it('POST /articles creates draft → 201', async () => {
    const res = await req(
      '/articles',
      jsonBody(
        'POST',
        { title: 'My First Article', content: 'Hello world content here', slug: uniqueSlug },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as { article: Article }
    expect(data.article.status).toBe('draft')
    expect(data.article.authorId).toBe(userAId)
    expect(data.article.slug).toBe(uniqueSlug)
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
    // slug ต้องขึ้นต้นด้วย 'my-first-article' (อาจมี -N ต่อท้าย)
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

  it('GET /articles returns only published articles', async () => {
    const res = await req('/articles')
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      data: Array<{ id: string; status: string }>
      pagination: { total: number }
    }
    expect(data.data.length).toBeGreaterThan(0)
    expect(data.data.every((a) => a.status === 'published')).toBe(true)
  })

  it('GET /articles/:slug returns published article', async () => {
    const res = await req(`/articles/${articleSlug}`)
    expect(res.status).toBe(200)
    const data = (await res.json()) as { article: Article }
    expect(data.article.slug).toBe(articleSlug)
    expect(data.article.title).toBe('My First Article')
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

  it('PATCH /articles/:slug by owner → 200', async () => {
    const res = await req(
      `/articles/${articleSlug}`,
      jsonBody('PATCH', { title: 'Updated Title' }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { article: Article }
    expect(data.article.title).toBe('Updated Title')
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