import { articleRepository } from '../repositories/article.repository'
import { categoryRepository } from '../repositories/category.repository'

/**
 * ★ Phase 6E — SEO / Feed
 * สร้าง XML สำหรับ RSS / Sitemap / News Sitemap
 */

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000'
const SITE_TITLE = process.env.SITE_TITLE || 'Blog API'
const SITE_DESCRIPTION = process.env.SITE_DESCRIPTION || 'Blog API — articles, tutorials, and news'

/**
 * ★ XML escape — กัน injection + malformed XML
 */
export function escapeXml(str: string | null | undefined): string {
  if (!str) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * ★ แปลง Date → RFC 822 (RSS 2.0 ต้องการ)
 * เช่น "Mon, 15 Dec 2025 10:30:00 GMT"
 */
function toRfc822(date: Date | string | null): string {
  if (!date) return new Date().toUTCString()
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toUTCString()
}

/**
 * ★ แปลง Date → W3C Datetime (Sitemap ต้องการ)
 * เช่น "2025-12-15T10:30:00.000Z"
 */
function toW3CDatetime(date: Date | string | null): string {
  if (!date) return new Date().toISOString()
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toISOString()
}

export const feedService = {
  /**
   * ★ RSS 2.0 Feed
   * - 20 latest published articles
   * - เรียง publishedAt desc
   */
  async generateRss(): Promise<string> {
    // ★ lazy publish ก่อน (Phase 6D)
    await articleRepository.publishDueScheduled()

    const items = await articleRepository.listPublished({
      limit: 20,
      offset: 0,
    })

    const now = new Date().toUTCString()

    const itemsXml = items
      .map((article) => {
        const link = `${BASE_URL}/articles/${article.slug}`
        const pubDate = toRfc822(article.publishedAt)
        const description = escapeXml(article.excerpt || article.title)
        const category = article.categoryName
          ? `<category>${escapeXml(article.categoryName)}</category>`
          : ''

        return `    <item>
      <title>${escapeXml(article.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${description}</description>
      ${category}
    </item>`
      })
      .join('\n')

    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_TITLE)}</title>
    <link>${escapeXml(BASE_URL)}</link>
    <description>${escapeXml(SITE_DESCRIPTION)}</description>
    <language>th</language>
    <lastBuildDate>${now}</lastBuildDate>
    <atom:link href="${escapeXml(BASE_URL)}/feed.xml" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>`
  },

  /**
   * ★ Sitemap XML
   * - homepage
   * - published articles (1000 latest)
   * - categories
   */
  async generateSitemap(): Promise<string> {
    // ★ lazy publish ก่อน
    await articleRepository.publishDueScheduled()

    const articles = await articleRepository.listPublished({
      limit: 1000,
      offset: 0,
    })

    const categories = await categoryRepository.listAll()

    const now = toW3CDatetime(new Date())

    const staticUrls = [
      `  <url>
    <loc>${escapeXml(BASE_URL)}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`,
      `  <url>
    <loc>${escapeXml(BASE_URL)}/articles</loc>
    <lastmod>${now}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`,
    ].join('\n')

    const articleUrls = articles
      .map((a) => {
        const lastmod = toW3CDatetime(a.updatedAt || a.publishedAt)
        return `  <url>
    <loc>${escapeXml(`${BASE_URL}/articles/${a.slug}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`
      })
      .join('\n')

    const categoryUrls = categories
      .map((c) => {
        const lastmod = toW3CDatetime(c.updatedAt)
        return `  <url>
    <loc>${escapeXml(`${BASE_URL}/categories/${c.slug}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`
      })
      .join('\n')

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticUrls}
${articleUrls}
${categoryUrls}
</urlset>`
  },

  /**
   * ★ Google News Sitemap
   * - เฉพาะ published ใน 48 ชม. หลังสุด
   * - สูงสุด 1000 รายการ
   * - รูปแบบ: https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
   */
  async generateNewsSitemap(): Promise<string> {
    // ★ lazy publish ก่อน
    await articleRepository.publishDueScheduled()

    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000) // 48 ชม.

    const articles = await articleRepository.listPublished({
      limit: 1000,
      offset: 0,
    })

    // ★ filter เฉพาะ publishedAt >= cutoff
    const recent = articles.filter((a) => {
      if (!a.publishedAt) return false
      const pubDate = typeof a.publishedAt === 'string' ? new Date(a.publishedAt) : a.publishedAt
      return pubDate.getTime() >= cutoff.getTime()
    })

    const urls = recent
      .map((a) => {
        const pubDate = toW3CDatetime(a.publishedAt)
        return `  <url>
    <loc>${escapeXml(`${BASE_URL}/articles/${a.slug}`)}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapeXml(SITE_TITLE)}</news:name>
        <news:language>th</news:language>
      </news:publication>
      <news:publication_date>${pubDate}</news:publication_date>
      <news:title>${escapeXml(a.title)}</news:title>
    </news:news>
  </url>`
      })
      .join('\n')

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls}
</urlset>`
  },
}