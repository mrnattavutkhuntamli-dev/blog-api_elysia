import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'
import { db } from '../../src/db'
import { users } from '../../src/db/schema'
import { eq } from 'drizzle-orm'

const uniqueEmail = () =>
  `content-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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
type Article = { id: string; slug: string; status: string }
type Tag = { id: string; name: string; slug: string }

describe('Content — Phase 6C', () => {
  let tokenA = ''
  let tokenAdmin = ''
  let tokenB = ''
  let adminId = ''
  let articleSlug = ''
  let tagId = ''
  const uniqueSlug = `content-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  beforeAll(async () => {
    const emailA = uniqueEmail()
    const emailB = uniqueEmail()
    const emailAdmin = uniqueEmail()

    await Promise.all([
      req('/auth/register', jsonBody('POST', { email: emailA, password: PASSWORD, name: 'A' })),
      req('/auth/register', jsonBody('POST', { email: emailB, password: PASSWORD, name: 'B' })),
      req('/auth/register', jsonBody('POST', { email: emailAdmin, password: PASSWORD, name: 'Admin' })),
    ])

    const adminLogin = await req('/auth/login', jsonBody('POST', { email: emailAdmin, password: PASSWORD }))
    const adminData = (await adminLogin.json()) as { user: AuthUser }
    adminId = adminData.user.id
    await db.update(users).set({ role: 'admin' }).where(eq(users.id, adminId))

    const [loginA, loginB, loginAdmin] = await Promise.all([
      req('/auth/login', jsonBody('POST', { email: emailA, password: PASSWORD })),
      req('/auth/login', jsonBody('POST', { email: emailB, password: PASSWORD })),
      req('/auth/login', jsonBody('POST', { email: emailAdmin, password: PASSWORD })),
    ])

    const dataA = (await loginA.json()) as { accessToken: string }
    const dataB = (await loginB.json()) as { accessToken: string }
    const dataAdmin = (await loginAdmin.json()) as { accessToken: string }
    tokenA = dataA.accessToken
    tokenB = dataB.accessToken
    tokenAdmin = dataAdmin.accessToken

    // create article + publish
    const createRes = await req(
      '/articles',
      jsonBody(
        'POST',
        { title: 'Content Test Article', content: 'Body', slug: uniqueSlug },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    const created = (await createRes.json()) as { article: Article }
    articleSlug = created.article.slug

    await req(`/articles/${articleSlug}/publish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    })

    // create tag
    const tagRes = await req(
      '/tags',
      jsonBody('POST', { name: `ContentTag-${Date.now()}` }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    const tag = (await tagRes.json()) as { tag: Tag }
    tagId = tag.tag.id
  }, 30_000)

  // ---------- PATCH /articles/:slug/unpublish ----------
  it('PATCH /articles/:slug/unpublish by owner → draft', async () => {
    const res = await req(`/articles/${articleSlug}/unpublish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { article: Article }
    expect(data.article.status).toBe('draft')
  })

  it('PATCH /articles/:slug/unpublish by non-owner → 403', async () => {
    const res = await req(`/articles/${articleSlug}/unpublish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(res.status).toBe(403)
  })

  it('PATCH /articles/:slug/unpublish on draft → 409', async () => {
    const res = await req(`/articles/${articleSlug}/unpublish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.status).toBe(409)
  })

  // republish for rest of tests
  beforeAll(async () => {
    await req(`/articles/${articleSlug}/publish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
  })

  // ---------- PATCH /tags/:id ----------
  it('PATCH /tags/:id without admin → 403', async () => {
    const res = await req(
      `/tags/${tagId}`,
      jsonBody('PATCH', { name: 'NewName' }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(403)
  })

  it('PATCH /tags/:id by admin → 200', async () => {
    const res = await req(
      `/tags/${tagId}`,
      jsonBody('PATCH', { name: `UpdatedTag-${Date.now()}` }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { tag: Tag }
    expect(data.tag.name.startsWith('UpdatedTag')).toBe(true)
  })

  // ---------- DELETE /tags/:id ----------
  it('DELETE /tags/:id without admin → 403', async () => {
    const res = await req(`/tags/${tagId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.status).toBe(403)
  })

  it('DELETE /tags/:id by admin → 200', async () => {
    // สร้าง tag ใหม่สำหรับลบ
    const tagRes = await req(
      '/tags',
      jsonBody('POST', { name: `ToDelete-${Date.now()}` }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    const tag = (await tagRes.json()) as { tag: Tag }

    const res = await req(`/tags/${tag.tag.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  // ---------- PUT /articles/:slug/tags (replace) ----------
  it('PUT /articles/:slug/tags by owner → replace', async () => {
    // create 2 tags
    const tag1Res = await req(
      '/tags',
      jsonBody('POST', { name: `ReplaceA-${Date.now()}` }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    const tag1 = (await tag1Res.json()) as { tag: Tag }
    const tag2Res = await req(
      '/tags',
      jsonBody('POST', { name: `ReplaceB-${Date.now()}` }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    const tag2 = (await tag2Res.json()) as { tag: Tag }

    // attach tag1
    await req(
      `/articles/${articleSlug}/tags`,
      jsonBody('POST', { tagIds: [tag1.tag.id] }, { Authorization: `Bearer ${tokenA}` })
    )

    // replace with tag2
    const res = await req(
      `/articles/${articleSlug}/tags`,
      jsonBody('PUT', { tagIds: [tag2.tag.id] }, { Authorization: `Bearer ${tokenA}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { replaced: number }
    expect(data.replaced).toBe(1)
  }, 30_000)

  it('PUT /articles/:slug/tags by non-owner → 403', async () => {
    const res = await req(
      `/articles/${articleSlug}/tags`,
      jsonBody('PUT', { tagIds: [tagId] }, { Authorization: `Bearer ${tokenB}` })
    )
    expect(res.status).toBe(403)
  })

  // ---------- Media ----------
  it('GET /media without token → 401', async () => {
    const res = await req('/media')
    expect(res.status).toBe(401)
  })

  it('GET /media → empty list', async () => {
    const res = await req('/media', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      data: unknown[]
      pagination: { total: number }
    }
    expect(Array.isArray(data.data)).toBe(true)
  })

  it('DELETE /media/:id non-existent → 404', async () => {
    const res = await req('/media/00000000-0000-0000-0000-000000000000', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(404)
  })
})