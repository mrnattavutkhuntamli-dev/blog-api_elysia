import { and, desc, eq, sql } from 'drizzle-orm'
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
}

export const articleRepository = {
  /** หา slug ว่ามีอยู่แล้วหรือไม่ */
  async slugExists(slug: string): Promise<boolean> {
    const [row] = await db
      .select({ id: articles.id })
      .from(articles)
      .where(eq(articles.slug, slug))
      .limit(1)
    return !!row
  },

  /** หา article จาก id (คืนเต็มรวม content) */
  async findById(id: string) {
    const [row] = await db
      .select()
      .from(articles)
      .where(eq(articles.id, id))
      .limit(1)
    return row ?? null
  },

  /** หา article จาก slug — เฉพาะ published (สำหรับ public) */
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
      })
      .from(articles)
      .leftJoin(users, eq(articles.authorId, users.id))
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .where(and(eq(articles.slug, slug), eq(articles.status, 'published')))
      .limit(1)
    return row ?? null
  },

  /** list บทความ published + pagination + filter */
  async listPublished(params: {
    limit: number
    offset: number
    authorId?: string
    categoryId?: string
  }): Promise<ArticleWithAuthor[]> {
    const conditions = [eq(articles.status, 'published')]
    if (params.authorId) conditions.push(eq(articles.authorId, params.authorId))
    if (params.categoryId) conditions.push(eq(articles.categoryId, params.categoryId))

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
      })
      .from(articles)
      .leftJoin(users, eq(articles.authorId, users.id))
      .leftJoin(categories, eq(articles.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(desc(articles.publishedAt))
      .limit(params.limit)
      .offset(params.offset)
  },

  /** นับ total สำหรับ pagination */
  async countPublished(params: { authorId?: string; categoryId?: string }): Promise<number> {
    const conditions = [eq(articles.status, 'published')]
    if (params.authorId) conditions.push(eq(articles.authorId, params.authorId))
    if (params.categoryId) conditions.push(eq(articles.categoryId, params.categoryId))

    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(articles)
      .where(and(...conditions))
    return row?.count ?? 0
  },

  /** สร้างบทความใหม่ */
  async create(data: {
    title: string
    content: string
    excerpt?: string
    slug: string
    authorId: string
    categoryId?: string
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
        status: 'draft',
      })
      .returning()
    return row
  },

  /** update บทความ (ไม่แตะ status / publishedAt) */
  async update(
    id: string,
    data: {
      title?: string
      content?: string
      excerpt?: string
      categoryId?: string
    }
  ) {
    const [row] = await db
      .update(articles)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(articles.id, id))
      .returning()
    return row ?? null
  },

  /** soft delete → archived */
  async archive(id: string) {
    const [row] = await db
      .update(articles)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(articles.id, id))
      .returning()
    return row ?? null
  },

  /** publish → published + publishedAt */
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