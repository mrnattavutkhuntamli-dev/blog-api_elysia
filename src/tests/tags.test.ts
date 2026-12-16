import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'

const uniqueEmail = () =>
  `tag-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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
type Article = { id: string; slug: string }
type Tag = { id: string; name: string; slug: string }

describe('Tags — Phase 4', () => {
  let tokenA = ''
  let tokenB = ''
  let articleSlug = ''
  let tagId = ''

  beforeAll(async () => {
    const emailA = uniqueEmail()
    const emailB = uniqueEmail()

    await Promise.all([
      req('/auth/register', jsonBody('POST', { email: emailA, password: PASSWORD, name: 'A' })),
      req('/auth/register', jsonBody('POST', { email: emailB, password: PASSWORD, name: 'B' })),
    ])

    const [loginA, loginB] = await Promise.all([
      req('/auth/login', jsonBody('POST', { email: emailA, password: PASSWORD })),
      req('/auth/login', jsonBody('POST', { email: emailB, password: PASSWORD })),
    ])

    const dataA = (await loginA.json()) as { accessToken: string; user: AuthUser }
    const dataB = (await loginB.json()) as { accessToken: string }
    tokenA = dataA.accessToken
    tokenB = dataB.accessToken

    const uniqueSlug = `tag-article-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const createRes = await req(
      '/articles',
      jsonBody(
        'POST',
        { title: 'Tagged Article', content: 'Body', slug: uniqueSlug },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    const created = (await createRes.json()) as { article: Article }
    articleSlug = created.article.slug

    await req(`/articles/${articleSlug}/publish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
  }, 30_000)

  it('GET /tags → array', async () => {
    const res = await req('/tags')
    expect(res.status).toBe(200)
    const data = (await res.json()) as { tags: Tag[] }
    expect(Array.isArray(data.tags)).toBe(true)
  })

  it('POST /tags without token → 401', async () => {
    const res = await req('/tags', jsonBody('POST', { name: 'No Auth' }))
    expect(res.status).toBe(401)
  })

  it('POST /tags → 201 + auto-slug', async () => {
    const uniqueName = `JavaScript-${Date.now()}`
    const res = await req(
      '/tags',
      jsonBody('POST', { name: uniqueName }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as { tag: Tag }
    expect(data.tag.name).toBe(uniqueName)
    expect(data.tag.slug.startsWith('javascript')).toBe(true)
    tagId = data.tag.id
  })

  it('POST /tags duplicate → 409', async () => {
    const listRes = await req('/tags')
    const list = (await listRes.json()) as { tags: Tag[] }
    const existing = list.tags[0]!

    const res = await req(
      '/tags',
      jsonBody('POST', { name: existing.name }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(409)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('TAG_NAME_TAKEN')
  })

  it('POST /articles/:slug/tags by owner → 200', async () => {
    const res = await req(
      `/articles/${articleSlug}/tags`,
      jsonBody('POST', { tagIds: [tagId] }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { attached: number }
    expect(data.attached).toBe(1)
  })

  it('POST /articles/:slug/tags by non-owner → 403', async () => {
    const res = await req(
      `/articles/${articleSlug}/tags`,
      jsonBody('POST', { tagIds: [tagId] }, { Authorization: `Bearer ${tokenB}` })
    )
    expect(res.status).toBe(403)
  })

  it('POST /articles/:slug/tags invalid tag → 400', async () => {
    const res = await req(
      `/articles/${articleSlug}/tags`,
      jsonBody(
        'POST',
        { tagIds: ['00000000-0000-0000-0000-000000000000'] },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    expect(res.status).toBe(400)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('INVALID_TAGS')
  })

  it('POST /articles/:slug/tags idempotent → attached 0', async () => {
    const res = await req(
      `/articles/${articleSlug}/tags`,
      jsonBody('POST', { tagIds: [tagId] }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { attached: number }
    expect(data.attached).toBe(0)
  })

  it('DELETE /articles/:slug/tags/:tagId by owner → 200', async () => {
    const res = await req(`/articles/${articleSlug}/tags/${tagId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.status).toBe(200)
  })

  it('DELETE /articles/:slug/tags/:tagId by non-owner → 403', async () => {
    const res = await req(`/articles/${articleSlug}/tags/${tagId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(res.status).toBe(403)
  })
})