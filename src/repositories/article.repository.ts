import { and, desc, eq, gt, ilike, or, sql } from 'drizzle-orm'
import { db } from '../db'
import { articles, categories, users } from '../db/schema'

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

  /**
   * ★ Featured random — สุ่มข่าวแนะนำ
   * เงื่อนไข:
   *  - status = 'published'
   *  - isFeatured = true
   *  - (featuredUntil IS NULL OR featuredUntil > now())
   * - สุ่มด้วย ORDER BY RANDOM()
   */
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
      status?: 'draft' | 'published' | 'archived'    // ★ เพิ่ม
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
}