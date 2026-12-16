import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'
import { db } from '../../src/db'
import { users } from '../../src/db/schema'
import { eq } from 'drizzle-orm'

const uniqueEmail = () =>
  `cat-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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
type Category = { id: string; slug: string; name: string; parentId: string | null }

describe('Categories — Phase 4', () => {
  let tokenAdmin = ''
  let tokenUser = ''
  let parentCatId = ''
  let childCatId = ''

  beforeAll(async () => {
    const emailAdmin = uniqueEmail()
    const emailUser = uniqueEmail()

    await Promise.all([
      req('/auth/register', jsonBody('POST', { email: emailAdmin, password: PASSWORD, name: 'Admin' })),
      req('/auth/register', jsonBody('POST', { email: emailUser, password: PASSWORD, name: 'User' })),
    ])

    const adminLogin = await req('/auth/login', jsonBody('POST', { email: emailAdmin, password: PASSWORD }))
    const adminData = (await adminLogin.json()) as { accessToken: string; user: AuthUser }
    await db.update(users).set({ role: 'admin' }).where(eq(users.id, adminData.user.id))

    const [loginAdmin, loginUser] = await Promise.all([
      req('/auth/login', jsonBody('POST', { email: emailAdmin, password: PASSWORD })),
      req('/auth/login', jsonBody('POST', { email: emailUser, password: PASSWORD })),
    ])

    const dataAdmin = (await loginAdmin.json()) as { accessToken: string }
    const dataUser = (await loginUser.json()) as { accessToken: string }
    tokenAdmin = dataAdmin.accessToken
    tokenUser = dataUser.accessToken
  }, 30_000)

  it('GET /categories → empty', async () => {
    const res = await req('/categories')
    expect(res.status).toBe(200)
    const data = (await res.json()) as { categories: Category[] }
    expect(Array.isArray(data.categories)).toBe(true)
  })

  it('POST /categories without admin → 403', async () => {
    const res = await req(
      '/categories',
      jsonBody('POST', { name: 'No Admin' }, { Authorization: `Bearer ${tokenUser}` })
    )
    expect(res.status).toBe(403)
  })

  it('POST /categories by admin → 201', async () => {
    const uniqueName = `Technology-${Date.now()}`
    const res = await req(
      '/categories',
      jsonBody('POST', { name: uniqueName }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as { category: Category }
    expect(data.category.slug.startsWith('technology')).toBe(true)
    parentCatId = data.category.id
  })

  it('POST /categories with parent → 201', async () => {
    const uniqueName = `Web Dev-${Date.now()}`
    const res = await req(
      '/categories',
      jsonBody(
        'POST',
        { name: uniqueName, parentId: parentCatId },
        { Authorization: `Bearer ${tokenAdmin}` }
      )
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as { category: Category }
    expect(data.category.parentId).toBe(parentCatId)
    childCatId = data.category.id
  })

  it('GET /categories → has items', async () => {
    const res = await req('/categories')
    expect(res.status).toBe(200)
    const data = (await res.json()) as { categories: Category[] }
    expect(data.categories.length).toBeGreaterThan(0)
  })

  it('PATCH /categories/:id without admin → 403', async () => {
    const res = await req(
      `/categories/${childCatId}`,
      jsonBody('PATCH', { name: 'X' }, { Authorization: `Bearer ${tokenUser}` })
    )
    expect(res.status).toBe(403)
  })

  it('PATCH /categories/:id by admin → 200', async () => {
    const res = await req(
      `/categories/${childCatId}`,
      jsonBody('PATCH', { name: 'Web Development' }, { Authorization: `Bearer ${tokenAdmin}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { category: Category }
    expect(data.category.name).toBe('Web Development')
  })

  it('DELETE /categories/:id without admin → 403', async () => {
    const res = await req(`/categories/${childCatId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenUser}` },
    })
    expect(res.status).toBe(403)
  })

  it('DELETE /categories/:id by admin → 200', async () => {
    const res = await req(`/categories/${childCatId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })
})