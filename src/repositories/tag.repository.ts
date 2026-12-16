import { and, eq, inArray } from 'drizzle-orm'
import { db } from '../db'
import { tags, articleTags } from '../db/schema'

export const tagRepository = {
  async listAll() {
    return db.select().from(tags).orderBy(tags.name)
  },

  async findById(id: string) {
    const [row] = await db.select().from(tags).where(eq(tags.id, id)).limit(1)
    return row ?? null
  },

  async findBySlug(slug: string) {
    const [row] = await db.select().from(tags).where(eq(tags.slug, slug)).limit(1)
    return row ?? null
  },

  async slugExists(slug: string): Promise<boolean> {
    const [row] = await db
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.slug, slug))
      .limit(1)
    return !!row
  },

  async nameExists(name: string): Promise<boolean> {
    const [row] = await db
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.name, name))
      .limit(1)
    return !!row
  },

  async create(data: { name: string; slug: string }) {
    const [row] = await db.insert(tags).values(data).returning()
    return row
  },

  /** ตรวจว่า tagIds มีจริงทั้งหมดไหม */
  async findExistingIds(ids: string[]): Promise<string[]> {
    if (ids.length === 0) return []
    const rows = await db
      .select({ id: tags.id })
      .from(tags)
      .where(inArray(tags.id, ids))
    return rows.map((r) => r.id)
  },

  /** attach tags ให้ article (idempotent) */
  async attachToArticle(articleId: string, tagIds: string[]) {
    if (tagIds.length === 0) return []
    const values = tagIds.map((tagId) => ({ articleId, tagId }))
    const inserted = await db
      .insert(articleTags)
      .values(values)
      .onConflictDoNothing()
      .returning()
    return inserted
  },

  /** detach tag เดียว */
  async detachFromArticle(articleId: string, tagId: string) {
    await db
      .delete(articleTags)
      .where(and(eq(articleTags.articleId, articleId), eq(articleTags.tagId, tagId)))
  },

  /** ดึง tags ทั้งหมดของ article */
  async findByArticle(articleId: string) {
    return db
      .select({
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
      })
      .from(articleTags)
      .innerJoin(tags, eq(articleTags.tagId, tags.id))
      .where(eq(articleTags.articleId, articleId))
  },

  /** ดึง articleIds ทั้งหมดที่มี tag slug นี้ */
  async findArticleIdsByTagSlug(slug: string): Promise<string[]> {
    const rows = await db
      .select({ articleId: articleTags.articleId })
      .from(articleTags)
      .innerJoin(tags, eq(articleTags.tagId, tags.id))
      .where(eq(tags.slug, slug))
    return rows.map((r) => r.articleId)
  },

    async update(id: string, data: { name?: string; slug?: string }) {
    const [row] = await db
      .update(tags)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(tags.id, id))
      .returning()
    return row ?? null
  },

  async delete(id: string) {
    await db.delete(tags).where(eq(tags.id, id))
  },

  /** replace tags ทั้งหมดของ article */
  async replaceArticleTags(articleId: string, tagIds: string[]) {
    // 1. ลบทั้งหมดก่อน
    await db.delete(articleTags).where(eq(articleTags.articleId, articleId))
    // 2. insert ใหม่
    if (tagIds.length > 0) {
      const values = tagIds.map((tagId) => ({ articleId, tagId }))
      await db.insert(articleTags).values(values).onConflictDoNothing()
    }
  },
}