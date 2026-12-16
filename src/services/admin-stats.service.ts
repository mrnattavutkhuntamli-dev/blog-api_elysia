import { eq, sql } from 'drizzle-orm'
import { db } from '../db'
import { users, articles, comments, articleViews } from '../db/schema'

export const adminStatsService = {
  async overview(range: '7d' | '30d' | '90d' | 'all' = '7d') {
    const interval = {
      '7d': '7 days',
      '30d': '30 days',
      '90d': '90 days',
      all: '100 years',
    }[range]

    const [usersCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)

    const [articlesCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(articles)

    const [publishedCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(articles)
      .where(eq(articles.status, 'published'))

    const [draftCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(articles)
      .where(eq(articles.status, 'draft'))

    const [commentsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(comments)

    const [viewsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(articleViews)
      .where(sql`${articleViews.viewedAt} > now() - interval '${sql.raw(interval)}'`)

    return {
      range,
      users: usersCount?.count ?? 0,
      articles: {
        total: articlesCount?.count ?? 0,
        published: publishedCount?.count ?? 0,
        draft: draftCount?.count ?? 0,
      },
      comments: commentsCount?.count ?? 0,
      views: viewsCount?.count ?? 0,
    }
  },
}