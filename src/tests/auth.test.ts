import { describe, it, expect } from 'bun:test'
import { app } from '../../src/index'

const uniqueEmail = () =>
  `test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`

const PASSWORD = 'supersecret123'

type User = { id: string; email: string; role: string }
type UserResponse = { user: User }
type ErrorResponse = { code: string }
type LoginResponse = UserResponse & { accessToken: string; tokenType: string }

async function req(path: string, init: RequestInit = {}) {
  return app.handle(new Request(`http://localhost${path}`, init))
}

const jsonPost = (body: unknown, headers: Record<string, string> = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

describe('Auth — Phase 1', () => {
  const email = uniqueEmail()
  let token = ''
  let userId = ''

  // ---------- Register ----------
  it('registers a new user → 201', async () => {
    const res = await req(
      '/auth/register',
      jsonPost({ email, password: PASSWORD, name: 'Alice' })
    )
    expect(res.status).toBe(201)
    const data = (await res.json()) as UserResponse
    expect(data.user.email).toBe(email.toLowerCase())
    expect(data.user.role).toBe('reader')
    expect(data.user.id).toMatch(/^[0-9a-f-]{36}$/i)
    userId = data.user.id
  })

  it('rejects duplicate email → 409', async () => {
    const res = await req(
      '/auth/register',
      jsonPost({ email, password: PASSWORD, name: 'Alice2' })
    )
    expect(res.status).toBe(409)
    const data = (await res.json()) as ErrorResponse
    expect(data.code).toBe('EMAIL_TAKEN')
  })

  it('rejects weak password → 422', async () => {
    const res = await req(
      '/auth/register',
      jsonPost({ email: uniqueEmail(), password: '123', name: 'Bob' })
    )
    // รับได้ทั้ง 400 และ 422 ขึ้นกับ Elysia version
    expect([400, 422]).toContain(res.status)
  })

  it('rejects invalid email format → 422', async () => {
    const res = await req(
      '/auth/register',
      jsonPost({ email: 'not-an-email', password: PASSWORD, name: 'X' })
    )
    expect([400, 422]).toContain(res.status)
  })

  // ---------- Login ----------
  it('logs in with correct credentials → 200', async () => {
    const res = await req(
      '/auth/login',
      jsonPost({ email, password: PASSWORD })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as LoginResponse
    expect(data.accessToken).toBeTruthy()
    expect(data.tokenType).toBe('Bearer')
    expect(data.user.id).toBe(userId)
    token = data.accessToken
  })

  it('rejects wrong password → 401', async () => {
    const res = await req(
      '/auth/login',
      jsonPost({ email, password: 'wrong-password' })
    )
    expect(res.status).toBe(401)
    const data = (await res.json()) as ErrorResponse
    expect(data.code).toBe('INVALID_CREDENTIALS')
  })

  it('rejects unknown email → 401', async () => {
    const res = await req(
      '/auth/login',
      jsonPost({ email: uniqueEmail(), password: PASSWORD })
    )
    expect(res.status).toBe(401)
  })

  // ---------- /auth/me ----------
  it('GET /auth/me without token → 401', async () => {
    const res = await req('/auth/me')
    expect(res.status).toBe(401)
  })

  it('GET /auth/me with bad token → 401', async () => {
    const res = await req('/auth/me', {
      headers: { Authorization: 'Bearer not-a-real-token' },
    })
    expect(res.status).toBe(401)
  })

  it('GET /auth/me with valid token → 200', async () => {
    const res = await req('/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as UserResponse
    expect(data.user.id).toBe(userId)
    expect(data.user.email).toBe(email.toLowerCase())
    expect(data.user.role).toBe('reader')
  })
})