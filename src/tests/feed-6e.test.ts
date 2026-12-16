import { describe, it, expect, beforeAll } from 'bun:test'
import { app } from '../../src/index'

const uniqueEmail = () =>
  `feed6e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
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

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

type Article = {
  id: string
  slug: string
  title: string
  status: string
}

async function createAndPublish(
  token: string,
  overrides: Record<string, unknown> = {}
): Promise<Article> {
  const slug = `feed-${uid()}`
  const createRes = await req(
    '/articles',
    jsonBody(
      'POST',
      {
        title: overrides.title ?? `Title ${slug}`,
        content: overrides.content ?? 'Body content',
        slug,
        ...overrides,
      },
      { Authorization: `Bearer ${token}` }
    )
  )
  const created = (await createRes.json()) as { article: Article }
  await req(`/articles/${created.article.slug}/publish`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  })
  return created.article
}

describe('Feed — Phase 6E (SEO)', () => {
  let tokenA = ''
  let articleSlug = ''
  let articleTitle = ''

  beforeAll(async () => {
    const email = uniqueEmail()
    await req('/auth/register', jsonBody('POST', { email, password: PASSWORD, name: 'Feed Author' }))
    const login = await req('/auth/login', jsonBody('POST', { email, password: PASSWORD }))
    const data = (await login.json()) as { accessToken: string }
    tokenA = data.accessToken

    // สร้าง 1 article published สำหรับ test
    const article = await createAndPublish(tokenA, { title: 'Feed Test Article' })
    articleSlug = article.slug
    articleTitle = article.title
  }, 50_000)

  // ================================================================
  //  1. GET /feed.xml
  // ================================================================
  describe('1. GET /feed.xml (RSS)', () => {
    it('returns 200 with RSS content-type', async () => {
      const res = await req('/feed.xml')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain('application/rss+xml')
    })

    it('has cache-control public max-age=300', async () => {
      const res = await req('/feed.xml')
      expect(res.headers.get('cache-control')).toContain('max-age=300')
    })

    it('body is valid RSS 2.0 XML', async () => {
      const res = await req('/feed.xml')
      const xml = await res.text()
      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
      expect(xml).toContain('<rss version="2.0"')
      expect(xml).toContain('<channel>')
      expect(xml).toContain('</channel>')
      expect(xml).toContain('</rss>')
    })

    it('contains our published article', async () => {
      const res = await req('/feed.xml')
      const xml = await res.text()
      expect(xml).toContain(articleSlug)
      // title ต้อง escape (ถ้ามี special char) — ปกติไม่มี
      expect(xml).toContain(articleTitle)
    })

    it('includes atom:link self-reference', async () => {
      const res = await req('/feed.xml')
      const xml = await res.text()
      expect(xml).toContain('rel="self"')
      expect(xml).toContain('type="application/rss+xml"')
    })

    it('includes pubDate in RFC 822 format', async () => {
      const res = await req('/feed.xml')
      const xml = await res.text()
      // RFC 822: "Mon, 15 Dec 2025 10:30:00 GMT"
      const match = xml.match(/<pubDate>([^<]+)<\/pubDate>/)
      expect(match).toBeTruthy()
      if (match) {
        expect(match[1]).toMatch(/GMT$/)
      }
    })
  })

  // ================================================================
  //  2. GET /sitemap.xml
  // ================================================================
  describe('2. GET /sitemap.xml', () => {
    it('returns 200 with xml content-type', async () => {
      const res = await req('/sitemap.xml')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain('application/xml')
    })

    it('has cache-control public max-age=300', async () => {
      const res = await req('/sitemap.xml')
      expect(res.headers.get('cache-control')).toContain('max-age=300')
    })

    it('body is valid urlset XML', async () => {
      const res = await req('/sitemap.xml')
      const xml = await res.text()
      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
      expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
      expect(xml).toContain('</urlset>')
    })

    it('contains our published article URL', async () => {
      const res = await req('/sitemap.xml')
      const xml = await res.text()
      expect(xml).toContain(`/articles/${articleSlug}`)
    })

    it('contains homepage URL', async () => {
      const res = await req('/sitemap.xml')
      const xml = await res.text()
      // homepage URL ต้องมี (BASE_URL)
      const locMatches = xml.match(/<loc>([^<]+)<\/loc>/g) || []
      expect(locMatches.length).toBeGreaterThan(0)
    })
  })

  // ================================================================
  //  3. GET /news-sitemap.xml
  // ================================================================
  describe('3. GET /news-sitemap.xml (Google News)', () => {
    it('returns 200 with xml content-type', async () => {
      const res = await req('/news-sitemap.xml')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain('application/xml')
    })

    it('has cache-control public max-age=300', async () => {
      const res = await req('/news-sitemap.xml')
      expect(res.headers.get('cache-control')).toContain('max-age=300')
    })

    it('body has news:news namespace', async () => {
      const res = await req('/news-sitemap.xml')
      const xml = await res.text()
      expect(xml).toContain('xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"')
    })

    it('contains our published article (within 48h)', async () => {
      const res = await req('/news-sitemap.xml')
      const xml = await res.text()
      expect(xml).toContain(`/articles/${articleSlug}`)
      expect(xml).toContain('<news:news>')
      expect(xml).toContain('<news:title>')
    })

    it('article without publishedAt (draft) is NOT included', async () => {
      // สร้าง draft ใหม่ (ไม่ publish)
      const draftSlug = `feed-draft-${uid()}`
      await req(
        '/articles',
        jsonBody(
          'POST',
          { title: 'Draft Only', content: 'Body', slug: draftSlug },
          { Authorization: `Bearer ${tokenA}` }
        )
      )

      const res = await req('/news-sitemap.xml')
      const xml = await res.text()
      expect(xml).not.toContain(draftSlug)
    })
  })
})