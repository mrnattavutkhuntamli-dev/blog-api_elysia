import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'
import { db } from '../../src/db'
import { users } from '../../src/db/schema'
import { eq } from 'drizzle-orm'

const uniqueEmail = () =>
  `analytics-test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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

describe('Analytics — Phase 6J', () => {
  let tokenAdmin = ''
  let tokenUser = ''

  beforeAll(async () => {
    const emailAdmin = uniqueEmail()
    const emailUser = uniqueEmail()

    await Promise.all([
      req('/auth/register', jsonBody('POST', { email: emailAdmin, password: PASSWORD, name: 'Admin' })),
      req('/auth/register', jsonBody('POST', { email: emailUser, password: PASSWORD, name: 'User' })),
    ])

    const adminLogin = await req('/auth/login', jsonBody('POST', { email: emailAdmin, password: PASSWORD }))
    const adminData = (await adminLogin.json()) as { user: AuthUser }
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

  // ---------- Auth checks ----------
  it('GET /admin/analytics/views/timeseries without token → 401', async () => {
    const res = await req('/admin/analytics/views/timeseries')
    expect(res.status).toBe(401)
  })

  it('GET /admin/analytics/views/timeseries without admin → 403', async () => {
    const res = await req('/admin/analytics/views/timeseries', {
      headers: { Authorization: `Bearer ${tokenUser}` },
    })
    expect(res.status).toBe(403)
  })

  // ---------- Timeseries ----------
  it('GET /admin/analytics/views/timeseries?range=7d → data array', async () => {
    const res = await req('/admin/analytics/views/timeseries?range=7d', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      range: string
      granularity: string
      total: number
      data: Array<{ date: string; views: number; uniqueViewers: number }>
    }
    expect(data.range).toBe('7d')
    expect(data.granularity).toBe('day')
    expect(Array.isArray(data.data)).toBe(true)
  })

  it('GET /admin/analytics/views/timeseries?range=12m&granularity=month', async () => {
    const res = await req(
      '/admin/analytics/views/timeseries?range=12m&granularity=month',
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { granularity: string }
    expect(data.granularity).toBe('month')
  })

  // ---------- Summary (KPI) ----------
  it('GET /admin/analytics/views/summary → KPI + growth', async () => {
    const res = await req('/admin/analytics/views/summary', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      today: { views: number }
      thisWeek: { views: number }
      thisMonth: { views: number }
      growth: {
        todayVsYesterday: number
        thisWeekVsLastWeek: number
        thisMonthVsLastMonth: number
      }
    }
    expect(typeof data.today.views).toBe('number')
    expect(typeof data.growth.thisWeekVsLastWeek).toBe('number')
  })

  // ---------- Top articles ----------
  it('GET /admin/analytics/views/by-article → top list', async () => {
    const res = await req('/admin/analytics/views/by-article?range=7d&limit=5', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { data: Array<{ views: number }> }
    expect(Array.isArray(data.data)).toBe(true)
  })

  // ---------- Device / Browser / Country ----------
  it('GET /admin/analytics/views/by-device → breakdown + percentage', async () => {
    const res = await req('/admin/analytics/views/by-device', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { data: Array<{ device: string; percentage: number }> }
    expect(Array.isArray(data.data)).toBe(true)
  })

  it('GET /admin/analytics/views/by-browser → breakdown', async () => {
    const res = await req('/admin/analytics/views/by-browser', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  it('GET /admin/analytics/views/by-country → breakdown', async () => {
    const res = await req('/admin/analytics/views/by-country', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  // ---------- Articles stats ----------
  it('GET /admin/analytics/articles-by-category → breakdown', async () => {
    const res = await req('/admin/analytics/articles-by-category', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { data: Array<{ total: number }> }
    expect(Array.isArray(data.data)).toBe(true)
  })

  it('GET /admin/analytics/articles-by-tag → breakdown', async () => {
    const res = await req('/admin/analytics/articles-by-tag', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  it('GET /admin/analytics/articles-by-author → breakdown', async () => {
    const res = await req('/admin/analytics/articles-by-author?range=30d', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  it('GET /admin/analytics/articles-overview → summary', async () => {
    const res = await req('/admin/analytics/articles-overview', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as {
      total: number
      published: number
      draft: number
      archived: number
    }
    expect(typeof data.total).toBe('number')
  })

  // ---------- Reports ----------
  it('GET /admin/analytics/reports/comments?range=7d → report', async () => {
    const res = await req('/admin/analytics/reports/comments?range=7d', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { range: string; total: number }
    expect(data.range).toBe('7d')
  })

  it('GET /admin/analytics/reports/new-users?range=7d', async () => {
    const res = await req('/admin/analytics/reports/new-users?range=7d', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  it('GET /admin/analytics/reports/new-articles?range=30d', async () => {
    const res = await req('/admin/analytics/reports/new-articles?range=30d', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  it('GET /admin/analytics/reports/top-authors?range=30d', async () => {
    const res = await req('/admin/analytics/reports/top-authors?range=30d', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  // ---------- Export ----------
  it('GET /admin/analytics/reports/export?type=articles&format=json', async () => {
    const res = await req('/admin/analytics/reports/export?type=articles&format=json', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
  })

  it('GET /admin/analytics/reports/export?type=articles&format=csv → CSV', async () => {
    const res = await req('/admin/analytics/reports/export?type=articles&format=csv', {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/csv')
  })
})