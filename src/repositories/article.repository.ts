import {
  and,
  desc,
  eq,
  gt,
  ilike,
  or,
  sql,
  lte,
  ne,
  inArray,
  gte,
  isNotNull,
} from 'drizzle-orm'
import { db } from '../db'
import {
  articles,
  categories,
  users,
  comments,
  articleTags,
  articleViews,
} from '../db/schema'

export type ArticleWithAuthor = {
  id: string
  slug: string
  title: string
  excerpt: string | null
  status: 'draft' | 'published' | 'archived'
  authorId: string
  categoryId: string | null
  viewCount: number
  publishedAt: Date | null
  createdAt: Date
  updatedAt: Date
  authorName: string | null
  categoryName: string | null
  categorySlug: string | null
  coverImageUrl: string | null
  coverImageAlt: string | null
  coverImageCredit: string | null
  thumbnailUrl: string | null
  isFeatured: boolean
  featuredUntil: Date | null
}

export const articleRepository = {
  async slugExists(slug: string): Promise<boolean> {
    const [row] = await db
      .select({ id: articles.id })
      .from(articles)
      .where(eq(articles.slug, slug))
      .limit(1)
    return !!row
  },

  async findById(id: string) {
    const [row] = await db
      .select()
      .from(articles)
      .where(eq(articles.id, id))
      .limit(1)
    return row ?? null
  },

  async findBySlugAnyStatus(slug: string) {
    const [row] = await db
      .select()
      .from(articles)
      .where(eq(articles.slug, slug))
      .limit(1)
    return row ?? null
  },

  async findPublishedBySlug(slug: string) {
    const [row] = await db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        content: articles.content,
        excerpt: articles.excerpt,
        status: articles.status,
        authorId: articles.authorId,
        categoryId: articles.categoryId,
        viewCount: articles.viewCount,
        publishedAt: articles.publishedAt,
        createdAt: articles.createdAt,
        updatedAt: articles.updatedAt,
        authorName: users.name,
        categoryName: categories.name,
        categorySlug: categories.slug,
        coverImageUrl: articles.coverImageUrl,
        coverImageAlt: articles.coverImageAlt,
        coverImageCredit: articles.coverImageCredit,
        thumbnailUrl: articles.thumbnailUrl,
        isFeatured: articles.isFeatured,
        featuredUntil: articles.featuredUntil,
      })
      .from(articles)
      .leftJoin(users, eq(articles.authorId, users.id))
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .where(and(eq(articles.slug, slug), eq(articles.status, 'published')))
      .limit(1)
    return row ?? null
  },

  async listPublished(params: {
    limit: number
    offset: number
    authorId?: string
    categoryId?: string
    q?: string
  }): Promise<ArticleWithAuthor[]> {
    const conditions: any[] = [eq(articles.status, 'published')]

    if (params.authorId) conditions.push(eq(articles.authorId, params.authorId))
    if (params.categoryId) conditions.push(eq(articles.categoryId, params.categoryId))
    if (params.q) {
      const like = `%${params.q}%`
      conditions.push(or(ilike(articles.title, like), ilike(articles.content, like)))
    }

    return db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        excerpt: articles.excerpt,
        status: articles.status,
        authorId: articles.authorId,
        categoryId: articles.categoryId,
        viewCount: articles.viewCount,
        publishedAt: articles.publishedAt,
        createdAt: articles.createdAt,
        updatedAt: articles.updatedAt,
        authorName: users.name,
        categoryName: categories.name,
        categorySlug: categories.slug,
        coverImageUrl: articles.coverImageUrl,
        coverImageAlt: articles.coverImageAlt,
        coverImageCredit: articles.coverImageCredit,
        thumbnailUrl: articles.thumbnailUrl,
        isFeatured: articles.isFeatured,
        featuredUntil: articles.featuredUntil,
      })
      .from(articles)
      .leftJoin(users, eq(articles.authorId, users.id))
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(desc(articles.publishedAt))
      .limit(params.limit)
      .offset(params.offset)
  },

  async countPublished(params: {
    authorId?: string
    categoryId?: string
  }): Promise<number> {
    const conditions: any[] = [eq(articles.status, 'published')]
    if (params.authorId) conditions.push(eq(articles.authorId, params.authorId))
    if (params.categoryId) conditions.push(eq(articles.categoryId, params.categoryId))

    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(articles)
      .where(and(...conditions))
    return row?.count ?? 0
  },

  async listFeaturedRandom(params: {
    limit: number
    categoryId?: string
  }): Promise<ArticleWithAuthor[]> {
    const now = new Date()
    const conditions: any[] = [
      eq(articles.status, 'published'),
      eq(articles.isFeatured, true),
      or(sql`${articles.featuredUntil} IS NULL`, gt(articles.featuredUntil, now)),
    ]

    if (params.categoryId) {
      conditions.push(eq(articles.categoryId, params.categoryId))
    }

    return db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        excerpt: articles.excerpt,
        status: articles.status,
        authorId: articles.authorId,
        categoryId: articles.categoryId,
        viewCount: articles.viewCount,
        publishedAt: articles.publishedAt,
        createdAt: articles.createdAt,
        updatedAt: articles.updatedAt,
        authorName: users.name,
        categoryName: categories.name,
        categorySlug: categories.slug,
        coverImageUrl: articles.coverImageUrl,
        coverImageAlt: articles.coverImageAlt,
        coverImageCredit: articles.coverImageCredit,
        thumbnailUrl: articles.thumbnailUrl,
        isFeatured: articles.isFeatured,
        featuredUntil: articles.featuredUntil,
      })
      .from(articles)
      .leftJoin(users, eq(articles.authorId, users.id))
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(sql`RANDOM()`)
      .limit(params.limit)
  },

  async create(data: {
    title: string
    content: string
    excerpt?: string
    slug: string
    authorId: string
    categoryId?: string
    coverImageUrl?: string
    coverImageAlt?: string
    coverImageCredit?: string
    thumbnailUrl?: string
    isFeatured?: boolean
    featuredUntil?: Date
  }) {
    const [row] = await db
      .insert(articles)
      .values({
        title: data.title,
        content: data.content,
        excerpt: data.excerpt,
        slug: data.slug,
        authorId: data.authorId,
        categoryId: data.categoryId,
        coverImageUrl: data.coverImageUrl,
        coverImageAlt: data.coverImageAlt,
        coverImageCredit: data.coverImageCredit,
        thumbnailUrl: data.thumbnailUrl,
        isFeatured: data.isFeatured ?? false,
        featuredUntil: data.featuredUntil,
        status: 'draft',
      })
      .returning()
    return row
  },

  async update(
    id: string,
    data: {
      title?: string
      content?: string
      excerpt?: string
      categoryId?: string
      coverImageUrl?: string
      coverImageAlt?: string
      coverImageCredit?: string
      thumbnailUrl?: string
      isFeatured?: boolean
      featuredUntil?: Date | null
      status?: 'draft' | 'published' | 'archived'
    }
  ) {
    const [row] = await db
      .update(articles)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(articles.id, id))
      .returning()
    return row ?? null
  },

  async archive(id: string) {
    const [row] = await db
      .update(articles)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(articles.id, id))
      .returning()
    return row ?? null
  },

  async publish(id: string) {
    const [row] = await db
      .update(articles)
      .set({
        status: 'published',
        publishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(articles.id, id))
      .returning()
    return row ?? null
  },

  // ================================================================
  //  ★ Phase 6D — Article Enhancements
  // ================================================================

  /**
   * ★ นับคอมเมนต์ที่ไม่ถูกซ่อน (isHidden = false)
   */
  async countVisibleComments(articleId: string): Promise<number> {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(comments)
      .where(and(eq(comments.articleId, articleId), eq(comments.isHidden, false)))
    return row?.count ?? 0
  },

  /**
   * ★ ดึง tagIds ของ article (ใช้ใน related)
   */
  async findTagIdsByArticle(articleId: string): Promise<string[]> {
    const rows = await db
      .select({ tagId: articleTags.tagId })
      .from(articleTags)
      .where(eq(articleTags.articleId, articleId))
    return rows.map((r) => r.tagId)
  },

  /**
   * ★ Related articles — tag ร่วม + category
   * rank: tag_count desc → publishedAt desc
   * เฉพาะ published, ไม่รวมตัวเอง
   */
  async findRelated(params: {
    articleId: string
    categoryId: string | null
    tagIds: string[]
    limit: number
  }): Promise<ArticleWithAuthor[]> {
    // ไม่มีทั้ง tag และ category → ไม่มีเกณฑ์ related
    if (params.tagIds.length === 0 && !params.categoryId) return []

    // หา candidate articleId ที่มี tag ร่วม (ถ้ามี tagIds)
    let candidateIds: string[] | null = null
    if (params.tagIds.length > 0) {
      const rows = await db
        .select({ articleId: articleTags.articleId })
        .from(articleTags)
        .where(inArray(articleTags.tagId, params.tagIds))
        .groupBy(articleTags.articleId)
      candidateIds = rows
        .map((r) => r.articleId)
        .filter((id) => id !== params.articleId)
    }

    const conditions: any[] = [
      eq(articles.status, 'published'),
      ne(articles.id, params.articleId),
    ]

    if (candidateIds !== null) {
      // มี tagIds → ต้องมี tag ร่วม
      if (candidateIds.length === 0 && !params.categoryId) return []
      if (candidateIds.length > 0) {
        conditions.push(inArray(articles.id, candidateIds))
      } else if (params.categoryId) {
        conditions.push(eq(articles.categoryId, params.categoryId))
      }
    } else if (params.categoryId) {
      conditions.push(eq(articles.categoryId, params.categoryId))
    }

    // นับ tag ร่วมกับ article นี้ (raw SQL)
    const tagCountSql =
      params.tagIds.length > 0
        ? sql<number>`(
            SELECT COUNT(*)::int FROM article_tags at2
            WHERE at2.article_id = ${articles.id}
              AND at2.tag_id IN (${sql.join(
                params.tagIds.map((id) => sql`${id}::uuid`),
                sql`, `
              )})
          )`
        : sql<number>`0`

    return db
      .select({
        id: articles.id,
        slug: articles.slug,
        title: articles.title,
        excerpt: articles.excerpt,
        status: articles.status,
        authorId: articles.authorId,
        categoryId: articles.categoryId,
        viewCount: articles.viewCount,
        publishedAt: articles.publishedAt,
        createdAt: articles.createdAt,
        updatedAt: articles.updatedAt,
        authorName: users.name,
        categoryName: categories.name,
        categorySlug: categories.slug,
        coverImageUrl: articles.coverImageUrl,
        coverImageAlt: articles.coverImageAlt,
        coverImageCredit: articles.coverImageCredit,
        thumbnailUrl: articles.thumbnailUrl,
        isFeatured: articles.isFeatured,
        featuredUntil: articles.featuredUntil,
      })
      .from(articles)
      .leftJoin(users, eq(articles.authorId, users.id))
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(desc(tagCountSql), desc(articles.publishedAt))
      .limit(params.limit)
  },

  /**
   * ★ Popular articles
   *  range = '7d' | '30d' → COUNT(*) จาก article_views (raw SQL — ปลอดภัย)
   *  range = 'all'       → ใช้ articles.viewCount
   */
  async findPopular(params: {
    range: '7d' | '30d' | 'all'
    limit: number
  }): Promise<ArticleWithAuthor[]> {
    if (params.range === 'all') {
      return db
        .select({
          id: articles.id,
          slug: articles.slug,
          title: articles.title,
          excerpt: articles.excerpt,
          status: articles.status,
          authorId: articles.authorId,
          categoryId: articles.categoryId,
          viewCount: articles.viewCount,
          publishedAt: articles.publishedAt,
          createdAt: articles.createdAt,
          updatedAt: articles.updatedAt,
          authorName: users.name,
          categoryName: categories.name,
          categorySlug: categories.slug,
          coverImageUrl: articles.coverImageUrl,
          coverImageAlt: articles.coverImageAlt,
          coverImageCredit: articles.coverImageCredit,
          thumbnailUrl: articles.thumbnailUrl,
          isFeatured: articles.isFeatured,
          featuredUntil: articles.featuredUntil,
        })
        .from(articles)
        .leftJoin(users, eq(articles.authorId, users.id))
        .leftJoin(categories, eq(articles.categoryId, categories.id))
        .where(eq(articles.status, 'published'))
        .orderBy(desc(articles.viewCount), desc(articles.publishedAt))
        .limit(params.limit)
    }

    // 7d / 30d — raw SQL aggregate จาก article_views
    const days = params.range === '7d' ? 7 : 30
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

    const result = await db.execute(sql`
      SELECT
        a.id,
        a.slug,
        a.title,
        a.excerpt,
        a.status,
        a.author_id AS "authorId",
        a.category_id AS "categoryId",
        a.view_count AS "viewCount",
        a.published_at AS "publishedAt",
        a.created_at AS "createdAt",
        a.updated_at AS "updatedAt",
        u.name AS "authorName",
        c.name AS "categoryName",
        c.slug AS "categorySlug",
        a.cover_image_url AS "coverImageUrl",
        a.cover_image_alt AS "coverImageAlt",
        a.cover_image_credit AS "coverImageCredit",
        a.thumbnail_url AS "thumbnailUrl",
        a.is_featured AS "isFeatured",
        a.featured_until AS "featuredUntil"
      FROM articles a
      INNER JOIN (
        SELECT article_id, COUNT(*)::int AS cnt
        FROM article_views
        WHERE viewed_at >= ${since}
        GROUP BY article_id
      ) vc ON vc.article_id = a.id
      LEFT JOIN users u ON u.id = a.author_id
      LEFT JOIN categories c ON c.id = a.category_id
      WHERE a.status = 'published'
      ORDER BY vc.cnt DESC, a.published_at DESC
      LIMIT ${params.limit}
    `)

    // ★ Neon HTTP driver คืน { rows: [...] } — unwrap
    const rows = (result as any).rows ?? result
    return rows as unknown as ArticleWithAuthor[]
  },

  /**
   * ★ ตั้งเวลา publish
   */
  async setScheduledAt(id: string, scheduledAt: Date | null) {
    const [row] = await db
      .update(articles)
      .set({ scheduledAt, updatedAt: new Date() })
      .where(eq(articles.id, id))
      .returning()
    return row ?? null
  },

  /**
   * ★ Lazy publish — publish draft ที่ scheduledAt <= now
   * คืนจำนวนที่ publish ไป
   */
  async publishDueScheduled(): Promise<number> {
    const now = new Date()
    const due = await db
      .select({ id: articles.id })
      .from(articles)
      .where(
        and(
          eq(articles.status, 'draft'),
          isNotNull(articles.scheduledAt),
          lte(articles.scheduledAt, now)
        )
      )

    if (due.length === 0) return 0

    await db
      .update(articles)
      .set({ status: 'published', publishedAt: now, updatedAt: now })
      .where(
        inArray(
          articles.id,
          due.map((d) => d.id)
        )
      )

    return due.length
  },
}