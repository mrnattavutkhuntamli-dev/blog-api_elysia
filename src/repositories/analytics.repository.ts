import { and, desc, eq, gte, lte, sql } from 'drizzle-orm'
import { db } from '../db'
import { articleViews, articles, categories, users, comments, articleTags, tags } from '../db/schema'

const INTERVALS: Record<string, string> = {
  '1d': '1 day',
  '7d': '7 days',
  '30d': '30 days',
  '90d': '90 days',
  '12m': '12 months',
  all: '100 years',
}

function intervalFor(range: string): string {
  return INTERVALS[range] ?? '7 days'
}

export const analyticsRepository = {
  // ---------- Views timeseries ----------
  async viewsTimeseries(params: { range: string; granularity: 'day' | 'week' | 'month' }) {
    const interval = intervalFor(params.range)
    const gran = params.granularity

    const result = await db.execute<{
      bucket: string
      views: number
      unique_viewers: number
    }>(sql`
      SELECT
        DATE_TRUNC(${gran}, viewed_at)::text AS bucket,
        COUNT(*)::int AS views,
        COUNT(DISTINCT COALESCE(user_id::text, ip_address))::int AS unique_viewers
      FROM article_views
      WHERE viewed_at > now() - interval '${sql.raw(interval)}'
      GROUP BY bucket
      ORDER BY bucket ASC
    `)

    const rows = Array.isArray(result) ? result : (result as any).rows ?? []
    return rows as Array<{ bucket: string; views: number; unique_viewers: number }>
  },

  // ---------- Views summary (KPI cards) ----------
  async viewsSummary() {
    const result = await db.execute<{
      today: number
      yesterday: number
      this_week: number
      last_week: number
      this_month: number
      last_month: number
    }>(sql`
      SELECT
        COUNT(*) FILTER (WHERE viewed_at >= CURRENT_DATE)::int AS today,
        COUNT(*) FILTER (WHERE viewed_at >= CURRENT_DATE - 1 AND viewed_at < CURRENT_DATE)::int AS yesterday,
        COUNT(*) FILTER (WHERE viewed_at >= DATE_TRUNC('week', now()))::int AS this_week,
        COUNT(*) FILTER (WHERE viewed_at >= DATE_TRUNC('week', now()) - interval '7 days'
                          AND viewed_at < DATE_TRUNC('week', now()))::int AS last_week,
        COUNT(*) FILTER (WHERE viewed_at >= DATE_TRUNC('month', now()))::int AS this_month,
        COUNT(*) FILTER (WHERE viewed_at >= DATE_TRUNC('month', now()) - interval '1 month'
                          AND viewed_at < DATE_TRUNC('month', now()))::int AS last_month
      FROM article_views
    `)
    const rows = Array.isArray(result) ? result : (result as any).rows ?? []
    return (rows[0] ?? {
      today: 0,
      yesterday: 0,
      this_week: 0,
      last_week: 0,
      this_month: 0,
      last_month: 0,
    }) as any
  },

  // ---------- Views by article (top articles) ----------
  async viewsByArticle(params: { range: string; limit: number }) {
    const interval = intervalFor(params.range)
    const result = await db.execute<{
      article_id: string
      slug: string
      title: string
      views: number
    }>(sql`
      SELECT
        a.id AS article_id,
        a.slug,
        a.title,
        COUNT(av.id)::int AS views
      FROM articles a
      LEFT JOIN article_views av ON av.article_id = a.id
        AND av.viewed_at > now() - interval '${sql.raw(interval)}'
      WHERE a.status = 'published'
      GROUP BY a.id, a.slug, a.title
      ORDER BY views DESC
      LIMIT ${params.limit}
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      article_id: string
      slug: string
      title: string
      views: number
    }>
  },

  // ---------- Views by device ----------
  async viewsByDevice(range: string) {
    const interval = intervalFor(range)
    const result = await db.execute<{
      device_type: string
      views: number
    }>(sql`
      SELECT
        COALESCE(device_type, 'unknown') AS device_type,
        COUNT(*)::int AS views
      FROM article_views
      WHERE viewed_at > now() - interval '${sql.raw(interval)}'
      GROUP BY device_type
      ORDER BY views DESC
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      device_type: string
      views: number
    }>
  },

  // ---------- Views by browser ----------
  async viewsByBrowser(range: string) {
    const interval = intervalFor(range)
    const result = await db.execute<{
      browser: string
      views: number
    }>(sql`
      SELECT
        COALESCE(browser, 'Unknown') AS browser,
        COUNT(*)::int AS views
      FROM article_views
      WHERE viewed_at > now() - interval '${sql.raw(interval)}'
      GROUP BY browser
      ORDER BY views DESC
      LIMIT 10
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      browser: string
      views: number
    }>
  },

  // ---------- Views by country ----------
  async viewsByCountry(range: string) {
    const interval = intervalFor(range)
    const result = await db.execute<{
      country: string
      views: number
    }>(sql`
      SELECT
        COALESCE(country, 'Unknown') AS country,
        COUNT(*)::int AS views
      FROM article_views
      WHERE viewed_at > now() - interval '${sql.raw(interval)}'
      GROUP BY country
      ORDER BY views DESC
      LIMIT 20
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      country: string
      views: number
    }>
  },

  // ---------- Articles by category ----------
  async articlesByCategory() {
    const result = await db.execute<{
      category_id: string | null
      category_name: string | null
      category_slug: string | null
      total: number
      published: number
      draft: number
      archived: number
    }>(sql`
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        c.slug AS category_slug,
        COUNT(a.id)::int AS total,
        COUNT(a.id) FILTER (WHERE a.status = 'published')::int AS published,
        COUNT(a.id) FILTER (WHERE a.status = 'draft')::int AS draft,
        COUNT(a.id) FILTER (WHERE a.status = 'archived')::int AS archived
      FROM categories c
      LEFT JOIN articles a ON a.category_id = c.id
      GROUP BY c.id, c.name, c.slug
      ORDER BY total DESC
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      category_id: string | null
      category_name: string | null
      category_slug: string | null
      total: number
      published: number
      draft: number
      archived: number
    }>
  },

  // ---------- Articles by tag ----------
  async articlesByTag() {
    const result = await db.execute<{
      tag_id: string
      tag_name: string
      tag_slug: string
      count: number
    }>(sql`
      SELECT
        t.id AS tag_id,
        t.name AS tag_name,
        t.slug AS tag_slug,
        COUNT(at.article_id)::int AS count
      FROM tags t
      LEFT JOIN article_tags at ON at.tag_id = t.id
      GROUP BY t.id, t.name, t.slug
      ORDER BY count DESC
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      tag_id: string
      tag_name: string
      tag_slug: string
      count: number
    }>
  },

  // ---------- Articles by author ----------
  async articlesByAuthor(range: string) {
    const interval = intervalFor(range)
    const result = await db.execute<{
      author_id: string
      name: string
      email: string
      total_articles: number
      published_articles: number
      total_views: number
    }>(sql`
      SELECT
        u.id AS author_id,
        u.name,
        u.email,
        COUNT(DISTINCT a.id)::int AS total_articles,
        COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'published')::int AS published_articles,
        COALESCE(SUM(a.view_count), 0)::int AS total_views
      FROM users u
      LEFT JOIN articles a ON a.author_id = u.id
      WHERE u.role IN ('author', 'admin')
      GROUP BY u.id, u.name, u.email
      ORDER BY total_articles DESC
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      author_id: string
      name: string
      email: string
      total_articles: number
      published_articles: number
      total_views: number
    }>
  },

  // ---------- Articles overview ----------
  async articlesOverview() {
    const result = await db.execute<{
      total: number
      published: number
      draft: number
      archived: number
    }>(sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'published')::int AS published,
        COUNT(*) FILTER (WHERE status = 'draft')::int AS draft,
        COUNT(*) FILTER (WHERE status = 'archived')::int AS archived
      FROM articles
    `)
    const rows = Array.isArray(result) ? result : (result as any).rows ?? []
    return rows[0] as { total: number; published: number; draft: number; archived: number }
  },

  // ---------- Reports: comments ----------
  async reportComments(params: { range: string; hidden?: boolean }) {
    const interval = intervalFor(params.range)
    const result = await db.execute<{
      total: number
      hidden: number
      visible: number
    }>(sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE is_hidden = true)::int AS hidden,
        COUNT(*) FILTER (WHERE is_hidden = false)::int AS visible
      FROM comments
      WHERE created_at > now() - interval '${sql.raw(interval)}'
    `)
    const rows = Array.isArray(result) ? result : (result as any).rows ?? []
    return rows[0] as { total: number; hidden: number; visible: number }
  },

  // ---------- Reports: new users ----------
  async reportNewUsers(range: string) {
    const interval = intervalFor(range)
    const result = await db.execute<{
      total: number
      this_week: number
      this_month: number
    }>(sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS this_week,
        COUNT(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS this_month
      FROM users
      WHERE created_at > now() - interval '${sql.raw(interval)}'
    `)
    const rows = Array.isArray(result) ? result : (result as any).rows ?? []
    return rows[0] as { total: number; this_week: number; this_month: number }
  },

  // ---------- Reports: new articles ----------
  async reportNewArticles(range: string) {
    const interval = intervalFor(range)
    const result = await db.execute<{
      total: number
      published: number
      draft: number
    }>(sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'published')::int AS published,
        COUNT(*) FILTER (WHERE status = 'draft')::int AS draft
      FROM articles
      WHERE created_at > now() - interval '${sql.raw(interval)}'
    `)
    const rows = Array.isArray(result) ? result : (result as any).rows ?? []
    return rows[0] as { total: number; published: number; draft: number }
  },

  // ---------- Reports: top authors ----------
  async reportTopAuthors(params: { range: string; limit: number }) {
    const interval = intervalFor(params.range)
    const result = await db.execute<{
      author_id: string
      name: string
      article_count: number
      total_views: number
    }>(sql`
      SELECT
        u.id AS author_id,
        u.name,
        COUNT(a.id)::int AS article_count,
        COALESCE(SUM(a.view_count), 0)::int AS total_views
      FROM users u
      INNER JOIN articles a ON a.author_id = u.id
      WHERE a.status = 'published'
        AND a.created_at > now() - interval '${sql.raw(interval)}'
      GROUP BY u.id, u.name
      ORDER BY total_views DESC
      LIMIT ${params.limit}
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as Array<{
      author_id: string
      name: string
      article_count: number
      total_views: number
    }>
  },

  // ---------- Export articles ----------
  async exportArticles(range: string) {
    const interval = intervalFor(range)
    const result = await db.execute<any>(sql`
      SELECT
        a.id, a.slug, a.title, a.excerpt, a.status,
        a.view_count, a.published_at, a.created_at,
        u.name AS author_name, c.name AS category_name
      FROM articles a
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN categories c ON c.id = a.category_id
      WHERE a.created_at > now() - interval '${sql.raw(interval)}'
      ORDER BY a.created_at DESC
    `)
    return (Array.isArray(result) ? result : (result as any).rows ?? []) as any[]
  },
}