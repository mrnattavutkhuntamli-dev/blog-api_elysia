import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'
import { db } from '../../src/db'
import { users } from '../../src/db/schema'
import { eq } from 'drizzle-orm'

const uniqueEmail = () =>
  `comment-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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
type Comment = {
  id: string
  articleId: string
  userId: string
  parentId: string | null
  content: string
  isHidden: boolean
  replies?: Comment[]
}

describe('Comments — Phase 3', () => {
  let tokenA = ''
  let tokenB = ''
  let tokenAdmin = ''
  let userAId = ''
  let articleId = ''
  let articleSlug = ''

  beforeAll(async () => {
    // User A
    const emailA = uniqueEmail()
    await req(
      '/auth/register',
      jsonBody('POST', { email: emailA, password: PASSWORD, name: 'User A' })
    )
    const loginA = await req(
      '/auth/login',
      jsonBody('POST', { email: emailA, password: PASSWORD })
    )
    const dataA = (await loginA.json()) as {
      accessToken: string
      user: AuthUser
    }
    tokenA = dataA.accessToken
    userAId = dataA.user.id

    // User B
    const emailB = uniqueEmail()
    await req(
      '/auth/register',
      jsonBody('POST', { email: emailB, password: PASSWORD, name: 'User B' })
    )
    const loginB = await req(
      '/auth/login',
      jsonBody('POST', { email: emailB, password: PASSWORD })
    )
    const dataB = (await loginB.json()) as { accessToken: string }
    tokenB = dataB.accessToken

    // Admin
    const emailAdmin = uniqueEmail()
    const regAdmin = await req(
      '/auth/register',
      jsonBody('POST', { email: emailAdmin, password: PASSWORD, name: 'Admin' })
    )
    const regAdminData = (await regAdmin.json()) as { user: AuthUser }
    await db
      .update(users)
      .set({ role: 'admin' })
      .where(eq(users.id, regAdminData.user.id))
    const loginAdmin = await req(
      '/auth/login',
      jsonBody('POST', { email: emailAdmin, password: PASSWORD })
    )
    const dataAdmin = (await loginAdmin.json()) as { accessToken: string }
    tokenAdmin = dataAdmin.accessToken

    // Article + publish
    const createRes = await req(
      '/articles',
      jsonBody(
        'POST',
        { title: 'Article for Comments', content: 'Content here' },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    const created = (await createRes.json()) as { article: Article }
    articleId = created.article.id
    articleSlug = created.article.slug

    await req(`/articles/${articleId}/publish`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
  }, 30_000)

  it('GET /articles/:slug/comments → empty array', async () => {
    const res = await req(`/articles/${articleSlug}/comments`)
    expect(res.status).toBe(200)
    const data = (await res.json()) as { comments: Comment[] }
    expect(data.comments).toEqual([])
  })

  it('POST comment without token → 401', async () => {
    const res = await req(
      `/articles/${articleSlug}/comments`,
      jsonBody('POST', { content: 'No auth' })
    )
    expect(res.status).toBe(401)
  })

  it('POST comment → 201', async () => {
    const res = await req(
      `/articles/${articleSlug}/comments`,
      jsonBody(
        'POST',
        { content: 'First comment!' },
        { Authorization: `Bearer ${tokenB}` }
      )
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as { comment: Comment }
    expect(data.comment.content).toBe('First comment!')
    expect(data.comment.parentId).toBeNull()
    expect(data.comment.isHidden).toBe(false)
  })

  it('POST reply with parentId → nested in list', async () => {
    const listRes = await req(`/articles/${articleSlug}/comments`)
    const list = (await listRes.json()) as { comments: Comment[] }
    const parentId = list.comments[0].id

    const replyRes = await req(
      `/articles/${articleSlug}/comments`,
      jsonBody(
        'POST',
        { content: 'Reply to first!', parentId },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    expect(replyRes.status).toBe(201)

    const listRes2 = await req(`/articles/${articleSlug}/comments`)
    const list2 = (await listRes2.json()) as { comments: Comment[] }
    expect(list2.comments.length).toBe(1)
    expect(list2.comments[0].replies?.length).toBe(1)
    expect(list2.comments[0].replies?.[0].content).toBe('Reply to first!')
  })

  it('POST reply to non-existent parent → 400', async () => {
    const res = await req(
      `/articles/${articleSlug}/comments`,
      jsonBody(
        'POST',
        {
          content: 'Orphan reply',
          parentId: '00000000-0000-0000-0000-000000000000',
        },
        { Authorization: `Bearer ${tokenB}` }
      )
    )
    expect(res.status).toBe(400)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('INVALID_PARENT')
  })

  it('POST comment to non-published article → 404', async () => {
    const draftRes = await req(
      '/articles',
      jsonBody(
        'POST',
        { title: 'Draft Article', content: 'x' },
        { Authorization: `Bearer ${tokenA}` }
      )
    )
    const draft = (await draftRes.json()) as { article: Article }

    const res = await req(
      `/articles/${draft.article.slug}/comments`,
      jsonBody(
        'POST',
        { content: 'Should fail' },
        { Authorization: `Bearer ${tokenB}` }
      )
    )
    expect(res.status).toBe(404)
  })

  it('DELETE own comment → 200', async () => {
    const createRes = await req(
      `/articles/${articleSlug}/comments`,
      jsonBody(
        'POST',
        { content: 'To be deleted' },
        { Authorization: `Bearer ${tokenB}` }
      )
    )
    const created = (await createRes.json()) as { comment: Comment }

    const delRes = await req(`/comments/${created.comment.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    expect(delRes.status).toBe(200)
  })

  it('DELETE other user comment → 403', async () => {
    const createRes = await req(
      `/articles/${articleSlug}/comments`,
      jsonBody(
        'POST',
        { content: 'Owned by B' },
        { Authorization: `Bearer ${tokenB}` }
      )
    )
    const created = (await createRes.json()) as { comment: Comment }

    const delRes = await req(`/comments/${created.comment.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(delRes.status).toBe(403)
    const data = (await delRes.json()) as { code: string }
    expect(data.code).toBe('FORBIDDEN')
  })

  it('DELETE non-existent comment → 404', async () => {
    const res = await req(
      '/comments/00000000-0000-0000-0000-000000000000',
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenB}` },
      }
    )
    expect(res.status).toBe(404)
  })

  it('PATCH /admin/comments/:id/hide without admin → 403', async () => {
    const listRes = await req(`/articles/${articleSlug}/comments`)
    const list = (await listRes.json()) as { comments: Comment[] }
    const commentId = list.comments[0].id

    const res = await req(
      `/admin/comments/${commentId}/hide`,
      jsonBody(
        'PATCH',
        { hidden: true },
        { Authorization: `Bearer ${tokenB}` }
      )
    )
    expect(res.status).toBe(403)
  })

  it('PATCH /admin/comments/:id/hide by admin → 200', async () => {
    const listRes = await req(`/articles/${articleSlug}/comments`)
    const list = (await listRes.json()) as { comments: Comment[] }
    const commentId = list.comments[0].id

    const res = await req(
      `/admin/comments/${commentId}/hide`,
      jsonBody(
        'PATCH',
        { hidden: true },
        { Authorization: `Bearer ${tokenAdmin}` }
      )
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { comment: Comment }
    expect(data.comment.isHidden).toBe(true)
  })

  it('hidden comment ถูกซ่อนจาก public GET', async () => {
    const res = await req(`/articles/${articleSlug}/comments`)
    const data = (await res.json()) as { comments: Comment[] }
    expect(data.comments.length).toBe(1)
  })

  it('admin เห็น hidden comment ใน GET', async () => {
    const res = await req(`/articles/${articleSlug}/comments`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    const data = (await res.json()) as { comments: Comment[] }
    expect(data.comments.length).toBeGreaterThan(0)
    expect(data.comments[0].isHidden).toBe(true)
  })

  it('reply to hidden comment → 400', async () => {
    const listRes = await req(`/articles/${articleSlug}/comments`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    const list = (await listRes.json()) as { comments: Comment[] }
    const hiddenId = list.comments[0].id

    const res = await req(
      `/articles/${articleSlug}/comments`,
      jsonBody(
        'POST',
        { content: 'Reply to hidden', parentId: hiddenId },
        { Authorization: `Bearer ${tokenB}` }
      )
    )
    expect(res.status).toBe(400)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('INVALID_PARENT')
  })
})