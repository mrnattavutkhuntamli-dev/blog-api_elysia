import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'
import { db } from '../../src/db'
import { users } from '../../src/db/schema'
import { eq } from 'drizzle-orm'

const uniqueEmail = () =>
  `admin-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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
type SafeUser = {
  id: string
  email: string
  name: string
  role: string
  status: string
}

describe('Admin — Phase 6A', () => {
  let tokenAdmin = ''
  let tokenUser = ''
  let adminId = ''
  let testUserId = ''

  beforeAll(async () => {
    const emailAdmin = uniqueEmail()
    const emailUser = uniqueEmail()

    await Promise.all([
      req('/auth/register', jsonBody('POST', { email: emailAdmin, password: PASSWORD, name: 'Admin' })),
      req('/auth/register', jsonBody('POST', { email: emailUser, password: PASSWORD, name: 'Test User' })),
    ])

    const adminLogin = await req('/auth/login', jsonBody('POST', { email: emailAdmin, password: PASSWORD }))
    const adminData = (await adminLogin.json()) as { accessToken: string; user: AuthUser }
    adminId = adminData.user.id
    await db.update(users).set({ role: 'admin' }).where(eq(users.id, adminId))

    const [loginAdmin, loginUser] = await Promise.all([
      req('/auth/login', jsonBody('POST', { email: emailAdmin, password: PASSWORD })),
      req('/auth/login', jsonBody('POST', { email: emailUser, password: PASSWORD })),
    ])

    const dataAdmin = (await loginAdmin.json()) as { accessToken: string }
    const dataUser = (await loginUser.json()) as { accessToken: string; user: AuthUser }
    tokenAdmin = dataAdmin.accessToken
    tokenUser = dataUser.accessToken
    testUserId = dataUser.user.id
  }, 30_000)

  // ---------- GET /admin/users ----------
  it('GET /admin/users without admin → 403', async () => {
    const res = await req('/admin/users', { headers: { Authorization: `Bearer ${tokenUser}` } })
    expect(res.status).toBe(403)
  })

  it('GET /admin/users without token → 401', async () => {
    const res = await req('/admin/users')
    expect(res.status).toBe(401)
  })

  it('GET /admin/users → list users', async () => {
    const res = await req('/admin/users', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      data: SafeUser[]
      pagination: { total: number }
    }
    expect(Array.isArray(data.data)).toBe(true)
    expect(data.pagination.total).toBeGreaterThanOrEqual(2)
  })

  it('GET /admin/users?role=admin → filter', async () => {
    const res = await req('/admin/users?role=admin', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { data: SafeUser[] }
    expect(data.data.every((u) => u.role === 'admin')).toBe(true)
  })

  // ---------- PATCH /admin/users/:id ----------
  it('PATCH /admin/users/:id → update role', async () => {
    const res = await req(
      `/admin/users/${testUserId}`,
      jsonBody('PATCH', { role: 'author' }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { user: SafeUser }
    expect(data.user.role).toBe('author')
  })

  it('PATCH /admin/users/:id → ban user', async () => {
    const res = await req(
      `/admin/users/${testUserId}`,
      jsonBody('PATCH', { status: 'banned' }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { user: SafeUser }
    expect(data.user.status).toBe('banned')
  })

  it('PATCH /admin/users/:id (self) → 403', async () => {
    const res = await req(
      `/admin/users/${adminId}`,
      jsonBody('PATCH', { role: 'reader' }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    expect(res.status).toBe(403)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('CANNOT_MODIFY_SELF')
  })

  it('PATCH /admin/users/:id with invalid UUID → 422', async () => {
    const res = await req(
      '/admin/users/not-a-uuid',
      jsonBody('PATCH', { name: 'X' }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    expect([400, 422]).toContain(res.status)
  })

  // ---------- DELETE /admin/users/:id ----------
  it('DELETE /admin/users/:id → soft delete', async () => {
    const res = await req(`/admin/users/${testUserId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { user: SafeUser }
    expect(data.user.status).toBe('deleted')
  })

  it('DELETE /admin/users/:id (self) → 403', async () => {
    const res = await req(`/admin/users/${adminId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(403)
  })

  // ---------- GET /admin/stats ----------
  it('GET /admin/stats → returns overview', async () => {
    const res = await req('/admin/stats?range=7d', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      range: string
      users: number
      articles: { total: number; published: number; draft: number }
      comments: number
      views: number
    }
    expect(data.range).toBe('7d')
    expect(typeof data.users).toBe('number')
    expect(typeof data.articles.total).toBe('number')
    expect(typeof data.comments).toBe('number')
    expect(typeof data.views).toBe('number')
  })

  // ---------- GET /admin/comments ----------
  it('GET /admin/comments → list all comments', async () => {
    const res = await req('/admin/comments', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      data: Array<{ id: string; content: string }>
      pagination: { total: number }
    }
    expect(Array.isArray(data.data)).toBe(true)
  })

  it('GET /admin/comments?hidden=true → filter', async () => {
    const res = await req('/admin/comments?hidden=true', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  // ---------- GET /admin/logs ----------
  it('GET /admin/logs → list audit logs', async () => {
    const res = await req('/admin/logs', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      data: Array<{ action: string }>
      pagination: { total: number }
    }
    expect(Array.isArray(data.data)).toBe(true)
  })
})