import { Elysia, t } from 'elysia'
import { requireRole } from '../plugins/require-role'
import { analyticsService } from '../services/analytics.service'

const rangeQuery = t.Optional(t.String())
const granularityQuery = t.Optional(t.String())

export const analyticsRoutes = new Elysia({ prefix: '/admin/analytics' })
  .use(requireRole('admin'))

  // ---------- Views Timeseries (สำหรับกราฟ) ----------
  .get(
    '/views/timeseries',
    async ({ query }) => {
      const range = query.range ?? '7d'
      const defaultGran =
        range === '12m' ? 'month' : range === '30d' ? 'week' : 'day'
      const granularity = (query.granularity ?? defaultGran) as
        | 'day'
        | 'week'
        | 'month'
      return analyticsService.viewsTimeseries({ range, granularity })
    },
    {
      query: t.Object({
        range: rangeQuery,
        granularity: granularityQuery,
      }),
    }
  )

  // ---------- Views Summary (KPI) ----------
  .get('/views/summary', async () => analyticsService.viewsSummary())

  // ---------- Top Articles ----------
  .get(
    '/views/by-article',
    async ({ query }) =>
      analyticsService.viewsByArticle({
        range: query.range ?? '7d',
        limit: Math.min(50, Number(query.limit) || 10),
      }),
    {
      query: t.Object({
        range: rangeQuery,
        limit: t.Optional(t.String()),
      }),
    }
  )

  // ---------- Views by Device ----------
  .get(
    '/views/by-device',
    async ({ query }) =>
      analyticsService.viewsByDevice(query.range ?? '7d'),
    { query: t.Object({ range: rangeQuery }) }
  )

  // ---------- Views by Browser ----------
  .get(
    '/views/by-browser',
    async ({ query }) =>
      analyticsService.viewsByBrowser(query.range ?? '7d'),
    { query: t.Object({ range: rangeQuery }) }
  )

  // ---------- Views by Country ----------
  .get(
    '/views/by-country',
    async ({ query }) =>
      analyticsService.viewsByCountry(query.range ?? '7d'),
    { query: t.Object({ range: rangeQuery }) }
  )

  // ---------- Articles by Category ----------
  .get('/articles-by-category', async () => analyticsService.articlesByCategory())

  // ---------- Articles by Tag ----------
  .get('/articles-by-tag', async () => analyticsService.articlesByTag())

  // ---------- Articles by Author ----------
  .get(
    '/articles-by-author',
    async ({ query }) =>
      analyticsService.articlesByAuthor(query.range ?? '30d'),
    { query: t.Object({ range: rangeQuery }) }
  )

  // ---------- Articles Overview ----------
  .get('/articles-overview', async () => analyticsService.articlesOverview())

  // ---------- Reports: Comments ----------
  .get(
    '/reports/comments',
    async ({ query }) =>
      analyticsService.reportComments({
        range: query.range ?? '7d',
        hidden: query.hidden === 'true' ? true : undefined,
      }),
    {
      query: t.Object({
        range: rangeQuery,
        hidden: t.Optional(t.String()),
      }),
    }
  )

  // ---------- Reports: New Users ----------
  .get(
    '/reports/new-users',
    async ({ query }) => analyticsService.reportNewUsers(query.range ?? '7d'),
    { query: t.Object({ range: rangeQuery }) }
  )

  // ---------- Reports: New Articles ----------
  .get(
    '/reports/new-articles',
    async ({ query }) =>
      analyticsService.reportNewArticles(query.range ?? '7d'),
    { query: t.Object({ range: rangeQuery }) }
  )

  // ---------- Reports: Top Authors ----------
  .get(
    '/reports/top-authors',
    async ({ query }) =>
      analyticsService.reportTopAuthors({
        range: query.range ?? '30d',
        limit: Math.min(50, Number(query.limit) || 10),
      }),
    {
      query: t.Object({
        range: rangeQuery,
        limit: t.Optional(t.String()),
      }),
    }
  )

  // ---------- Export ----------
  .get(
    '/reports/export',
    async ({ query, set }) => {
      const result = await analyticsService.exportData({
        type: query.type ?? 'articles',
        format: (query.format ?? 'json') as 'csv' | 'json',
        range: query.range ?? '30d',
      })

      if (result.format === 'csv') {
        set.headers['content-type'] = 'text/csv'
        set.headers['content-disposition'] = `attachment; filename="${result.filename}"`
        return result.data
      }

      return result
    },
    {
      query: t.Object({
        type: t.Optional(t.String()),
        format: t.Optional(t.String()),
        range: rangeQuery,
      }),
    }
  )