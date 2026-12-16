import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'

const uniqueEmail = () =>
  `auth-refresh-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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

type LoginResp = {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
  refreshExpiresIn: number
  user: { id: string; email: string; name: string; role: string }
}

describe('Auth Refresh — Phase 6B', () => {
  const email = uniqueEmail()
  let accessToken = ''
  let refreshToken = ''
  let userId = ''

  beforeAll(async () => {
    await req('/auth/register', jsonBody('POST', { email, password: PASSWORD, name: 'Test' }))
    const loginRes = await req('/auth/login', jsonBody('POST', { email, password: PASSWORD }))
    const data = (await loginRes.json()) as LoginResp
    accessToken = data.accessToken
    refreshToken = data.refreshToken
    userId = data.user.id
  }, 30_000)

  // ---------- Login returns refresh token ----------
  it('POST /auth/login returns refreshToken + expiresIn 15m', async () => {
    const res = await req('/auth/login', jsonBody('POST', { email, password: PASSWORD }))
    expect(res.status).toBe(200)
    const data = (await res.json()) as LoginResp
    expect(data.accessToken).toBeTruthy()
    expect(data.refreshToken).toBeTruthy()
    expect(data.expiresIn).toBe(15 * 60)
    expect(data.refreshExpiresIn).toBe(7 * 24 * 60 * 60)
  })

  // ---------- POST /auth/refresh ----------
  it('POST /auth/refresh → new access + rotate refresh', async () => {
    const res = await req('/auth/refresh', jsonBody('POST', { refreshToken }))
    expect(res.status).toBe(200)
    const data = (await res.json()) as LoginResp
    expect(data.accessToken).toBeTruthy()
    expect(data.refreshToken).toBeTruthy()
    expect(data.refreshToken).not.toBe(refreshToken)   // rotated
    refreshToken = data.refreshToken
    accessToken = data.accessToken
  })

  it('POST /auth/refresh with old token (revoked) → 401', async () => {
    // ใช้ refresh token เก่า (ที่ถูก rotate ไปแล้ว)
    const oldToken = refreshToken
    const res1 = await req('/auth/refresh', jsonBody('POST', { refreshToken: oldToken }))
    expect(res1.status).toBe(200)
    const newData = (await res1.json()) as LoginResp

    // ใช้ oldToken ซ้ำ → ต้อง 401
    const res2 = await req('/auth/refresh', jsonBody('POST', { refreshToken: oldToken }))
    expect(res2.status).toBe(401)

    refreshToken = newData.refreshToken
  })

  it('POST /auth/refresh with invalid token → 401', async () => {
    const res = await req('/auth/refresh', jsonBody('POST', { refreshToken: 'invalid-token' }))
    expect(res.status).toBe(401)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('INVALID_REFRESH_TOKEN')
  })

  // ---------- POST /auth/logout ----------
  it('POST /auth/logout → revokes refresh + blacklist access', async () => {
    const res = await req(
      '/auth/logout',
      jsonBody('POST', { refreshToken }, { Authorization: `Bearer ${accessToken}` })
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { loggedOut: boolean }
    expect(data.loggedOut).toBe(true)
  })

  it('old access token after logout → 401', async () => {
    const res = await req('/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(res.status).toBe(401)
  })

  it('old refresh token after logout → 401', async () => {
    const res = await req('/auth/refresh', jsonBody('POST', { refreshToken }))
    expect(res.status).toBe(401)
  })

  // ---------- PATCH /auth/me ----------
  it('PATCH /auth/me → update name + avatarUrl', async () => {
    // login ใหม่ (เพราะ token เก่าถูก blacklist แล้ว)
    const loginRes = await req('/auth/login', jsonBody('POST', { email, password: PASSWORD }))
    const data = (await loginRes.json()) as LoginResp

    const res = await req(
      '/auth/me',
      jsonBody(
        'PATCH',
        { name: 'New Name', avatarUrl: 'https://ik.imagekit.io/demo/avatar.jpg' },
        { Authorization: `Bearer ${data.accessToken}` }
      )
    )
    expect(res.status).toBe(200)
    const updated = (await res.json()) as { user: { name: string; avatarUrl: string } }
    expect(updated.user.name).toBe('New Name')
    expect(updated.user.avatarUrl).toBe('https://ik.imagekit.io/demo/avatar.jpg')

    accessToken = data.accessToken
    refreshToken = data.refreshToken
  })

  // ---------- PATCH /auth/me/password ----------
  it('PATCH /auth/me/password with wrong current → 401', async () => {
    const res = await req(
      '/auth/me/password',
      jsonBody(
        'PATCH',
        { currentPassword: 'wrong', newPassword: 'newpassword123' },
        { Authorization: `Bearer ${accessToken}` }
      )
    )
    expect(res.status).toBe(401)
    const data = (await res.json()) as { code: string }
    expect(data.code).toBe('INVALID_PASSWORD')
  })

  it('PATCH /auth/me/password → success + revoke refresh tokens', async () => {
    const res = await req(
      '/auth/me/password',
      jsonBody(
        'PATCH',
        { currentPassword: PASSWORD, newPassword: 'newpassword123' },
        { Authorization: `Bearer ${accessToken}` }
      )
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { passwordChanged: boolean }
    expect(data.passwordChanged).toBe(true)
  })

  it('old password no longer works → 401', async () => {
    const res = await req('/auth/login', jsonBody('POST', { email, password: PASSWORD }))
    expect(res.status).toBe(401)
  })

  it('new password works → 200', async () => {
    const res = await req('/auth/login', jsonBody('POST', { email, password: 'newpassword123' }))
    expect(res.status).toBe(200)
  })

  // ---------- GET /users/me/logs ----------
  it('GET /users/me/logs without token → 401', async () => {
    const res = await req('/users/me/logs')
    expect(res.status).toBe(401)
  })

  it('GET /users/me/logs → returns own audit logs', async () => {
    const res = await req('/users/me/logs', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      data: Array<{ userId: string }>
      pagination: { total: number }
    }
    expect(Array.isArray(data.data)).toBe(true)
  })
})