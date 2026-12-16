import { asc, eq, sql } from 'drizzle-orm'
import { db } from '../db'
import { categories, articles } from '../db/schema'

export type CategoryRow = typeof categories.$inferSelect

export const categoryRepository = {
  async listAll(): Promise<CategoryRow[]> {
    return db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name))
  },

  async findById(id: string) {
    const [row] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1)
    return row ?? null
  },

  async findBySlug(slug: string) {
    const [row] = await db
      .select()
      .from(categories)
      .where(eq(categories.slug, slug))
      .limit(1)
    return row ?? null
  },

  async slugExists(slug: string): Promise<boolean> {
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, slug))
      .limit(1)
    return !!row
  },

  async create(data: {
    name: string
    slug: string
    description?: string
    parentId?: string
    sortOrder?: number
  }) {
    const [row] = await db
      .insert(categories)
      .values({
        name: data.name,
        slug: data.slug,
        description: data.description,
        parentId: data.parentId ?? null,
        sortOrder: data.sortOrder ?? 0,
      })
      .returning()
    return row
  },

  async update(
    id: string,
    data: {
      name?: string
      description?: string | null
      parentId?: string | null
      sortOrder?: number
    }
  ) {
    const [row] = await db
      .update(categories)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(categories.id, id))
      .returning()
    return row ?? null
  },

  async delete(id: string) {
    await db.delete(categories).where(eq(categories.id, id))
  },

  /** เช็คว่ามี children ไหม (ก่อนลบ) */
  async hasChildren(id: string): Promise<boolean> {
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.parentId, id))
      .limit(1)
    return !!row
  },

  /** เช็คว่ามี articles ผูกอยู่ไหม */
  async hasArticles(id: string): Promise<boolean> {
    const [row] = await db
      .select({ id: articles.id })
      .from(articles)
      .where(eq(articles.categoryId, id))
      .limit(1)
    return !!row
  },

  /** หา articleIds ใน category */
  async findArticleIdsInCategory(categoryId: string): Promise<string[]> {
    const rows = await db
      .select({ id: articles.id })
      .from(articles)
      .where(eq(articles.categoryId, categoryId))
    return rows.map((r) => r.id)
  },

  /**
   * ตรวจว่า candidateId เป็น descendant ของ ancestorId ไหม
   * (กัน cycle ตอนเปลี่ยน parent)
   */
  async isDescendantOf(candidateId: string, ancestorId: string): Promise<boolean> {
    if (candidateId === ancestorId) return true

    // ใช้ recursive CTE
    const result = await db.execute<{ id: string }>(sql`
      WITH RECURSIVE tree AS (
        SELECT id, parent_id FROM categories WHERE id = ${candidateId}
        UNION ALL
        SELECT c.id, c.parent_id FROM categories c
        INNER JOIN tree t ON c.id = t.parent_id
      )
      SELECT id FROM tree WHERE id = ${ancestorId} LIMIT 1
    `)
    return result.rows.length > 0
  },
}