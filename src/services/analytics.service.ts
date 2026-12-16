import { analyticsRepository } from '../repositories/analytics.repository'

function calcGrowth(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0
  return Math.round(((current - previous) / previous) * 100 * 10) / 10
}

export const analyticsService = {
  // ---------- View timeseries ----------
  async viewsTimeseries(params: { range: string; granularity: 'day' | 'week' | 'month' }) {
    const rows = await analyticsRepository.viewsTimeseries(params)
    const data = rows.map((r) => ({
      date: r.bucket,
      views: r.views,
      uniqueViewers: r.unique_viewers,
    }))

    const total = data.reduce((sum, d) => sum + d.views, 0)
    return {
      range: params.range,
      granularity: params.granularity,
      total,
      data,
    }
  },

  // ---------- Views summary (KPI) ----------
  async viewsSummary() {
    const s = await analyticsRepository.viewsSummary()
    return {
      today: { views: s.today },
      yesterday: { views: s.yesterday },
      thisWeek: { views: s.this_week },
      lastWeek: { views: s.last_week },
      thisMonth: { views: s.this_month },
      lastMonth: { views: s.last_month },
      growth: {
        todayVsYesterday: calcGrowth(s.today, s.yesterday),
        thisWeekVsLastWeek: calcGrowth(s.this_week, s.last_week),
        thisMonthVsLastMonth: calcGrowth(s.this_month, s.last_month),
      },
    }
  },

  // ---------- Top articles ----------
  async viewsByArticle(params: { range: string; limit: number }) {
    const rows = await analyticsRepository.viewsByArticle(params)
    return {
      range: params.range,
      data: rows.map((r) => ({
        articleId: r.article_id,
        slug: r.slug,
        title: r.title,
        views: r.views,
      })),
    }
  },

  // ---------- Views by device ----------
  async viewsByDevice(range: string) {
    const rows = await analyticsRepository.viewsByDevice(range)
    const total = rows.reduce((s, r) => s + r.views, 0)
    return {
      range,
      total,
      data: rows.map((r) => ({
        device: r.device_type,
        views: r.views,
        percentage: total > 0 ? Math.round((r.views / total) * 100 * 10) / 10 : 0,
      })),
    }
  },

  // ---------- Views by browser ----------
  async viewsByBrowser(range: string) {
    const rows = await analyticsRepository.viewsByBrowser(range)
    const total = rows.reduce((s, r) => s + r.views, 0)
    return {
      range,
      total,
      data: rows.map((r) => ({
        browser: r.browser,
        views: r.views,
        percentage: total > 0 ? Math.round((r.views / total) * 100 * 10) / 10 : 0,
      })),
    }
  },

  // ---------- Views by country ----------
  async viewsByCountry(range: string) {
    const rows = await analyticsRepository.viewsByCountry(range)
    const total = rows.reduce((s, r) => s + r.views, 0)
    return {
      range,
      total,
      data: rows.map((r) => ({
        country: r.country,
        views: r.views,
        percentage: total > 0 ? Math.round((r.views / total) * 100 * 10) / 10 : 0,
      })),
    }
  },

  // ---------- Articles by category ----------
  async articlesByCategory() {
    const rows = await analyticsRepository.articlesByCategory()
    return {
      data: rows.map((r) => ({
        categoryId: r.category_id,
        name: r.category_name,
        slug: r.category_slug,
        total: r.total,
        published: r.published,
        draft: r.draft,
        archived: r.archived,
      })),
    }
  },

  // ---------- Articles by tag ----------
  async articlesByTag() {
    const rows = await analyticsRepository.articlesByTag()
    return {
      data: rows.map((r) => ({
        tagId: r.tag_id,
        name: r.tag_name,
        slug: r.tag_slug,
        count: r.count,
      })),
    }
  },

  // ---------- Articles by author ----------
  async articlesByAuthor(range: string) {
    const rows = await analyticsRepository.articlesByAuthor(range)
    return {
      range,
      data: rows.map((r) => ({
        authorId: r.author_id,
        name: r.name,
        email: r.email,
        totalArticles: r.total_articles,
        publishedArticles: r.published_articles,
        totalViews: r.total_views,
      })),
    }
  },

  // ---------- Articles overview ----------
  async articlesOverview() {
    const o = await analyticsRepository.articlesOverview()
    return {
      total: o.total,
      published: o.published,
      draft: o.draft,
      archived: o.archived,
    }
  },

  // ---------- Reports: comments ----------
  async reportComments(params: { range: string; hidden?: boolean }) {
    const c = await analyticsRepository.reportComments(params)
    return { range: params.range, ...c }
  },

  // ---------- Reports: new users ----------
  async reportNewUsers(range: string) {
    const u = await analyticsRepository.reportNewUsers(range)
    return { range, ...u }
  },

  // ---------- Reports: new articles ----------
  async reportNewArticles(range: string) {
    const a = await analyticsRepository.reportNewArticles(range)
    return { range, ...a }
  },

  // ---------- Reports: top authors ----------
  async reportTopAuthors(params: { range: string; limit: number }) {
    const rows = await analyticsRepository.reportTopAuthors(params)
    return {
      range: params.range,
      data: rows.map((r) => ({
        authorId: r.author_id,
        name: r.name,
        articleCount: r.article_count,
        totalViews: r.total_views,
      })),
    }
  },

  // ---------- Export ----------
  async exportData(params: { type: string; format: 'csv' | 'json'; range: string }) {
    if (params.type === 'articles') {
      const data = await analyticsRepository.exportArticles(params.range)
      if (params.format === 'json') return { format: 'json', data }
      const headers = Object.keys(data[0] ?? {})
      const csv = [
        headers.join(','),
        ...data.map((row) =>
          headers.map((h) => {
            const v = row[h]
            if (v === null || v === undefined) return ''
            if (typeof v === 'string' && (v.includes(',') || v.includes('"')))
              return `"${v.replace(/"/g, '""')}"`
            return String(v)
          }).join(',')
        ),
      ].join('\n')
      return { format: 'csv', data: csv, filename: `articles-${params.range}.csv` }
    }
    return { format: params.format, data: [] }
  },
}