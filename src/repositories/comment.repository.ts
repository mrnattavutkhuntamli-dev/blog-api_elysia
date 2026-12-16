import { asc, eq } from 'drizzle-orm'
import { db } from '../db'
import { comments, users } from '../db/schema'

export type CommentRow = {
  id: string
  articleId: string
  userId: string
  parentId: string | null
  content: string
  isHidden: boolean
  createdAt: Date
  userName: string | null
}

export type CommentNode = CommentRow & {
  replies: CommentNode[]
}

export const commentRepository = {
  async findById(id: string) {
    const [row] = await db
      .select()
      .from(comments)
      .where(eq(comments.id, id))
      .limit(1)
    return row ?? null
  },

  /** ★ ดึงทั้งหมด (ไม่ filter isHidden) — filter ใน buildCommentTree */
  async listByArticle(articleId: string): Promise<CommentRow[]> {
    return db
      .select({
        id: comments.id,
        articleId: comments.articleId,
        userId: comments.userId,
        parentId: comments.parentId,
        content: comments.content,
        isHidden: comments.isHidden,
        createdAt: comments.createdAt,
        userName: users.name,
      })
      .from(comments)
      .leftJoin(users, eq(comments.userId, users.id))
      .where(eq(comments.articleId, articleId))
      .orderBy(asc(comments.createdAt))
  },

  async create(data: {
    articleId: string
    userId: string
    parentId?: string | null
    content: string
  }) {
    const [row] = await db
      .insert(comments)
      .values({
        articleId: data.articleId,
        userId: data.userId,
        parentId: data.parentId ?? null,
        content: data.content,
      })
      .returning()
    return row
  },

  async delete(id: string) {
    await db.delete(comments).where(eq(comments.id, id))
  },

  async setHidden(id: string, hidden: boolean) {
    const [row] = await db
      .update(comments)
      .set({ isHidden: hidden })
      .where(eq(comments.id, id))
      .returning()
    return row ?? null
  },
}

/**
 * สร้าง nested tree + กรอง hidden + descendants ของ hidden (ถ้า includeHidden=false)
 */
export function buildCommentTree(
  rows: CommentRow[],
  includeHidden = false
): CommentNode[] {
  const map = new Map<string, CommentNode>()
  const roots: CommentNode[] = []

  // 1. สร้าง node ทั้งหมด
  for (const row of rows) {
    map.set(row.id, { ...row, replies: [] })
  }

  // 2. connect parent ↔ child
  for (const row of rows) {
    const node = map.get(row.id)!
    if (row.parentId && map.has(row.parentId)) {
      map.get(row.parentId)!.replies.push(node)
    } else {
      roots.push(node)
    }
  }

  if (includeHidden) return roots

  // 3. กรอง hidden + descendants (top-down)
  const hiddenIds = new Set<string>()

  const filterTree = (nodes: CommentNode[]): CommentNode[] => {
    const result: CommentNode[] = []
    for (const node of nodes) {
      const hasHiddenAncestor =
        node.parentId !== null && hiddenIds.has(node.parentId)

      if (node.isHidden || hasHiddenAncestor) {
        hiddenIds.add(node.id)
        filterTree(node.replies)   // ★ traverse children เพื่อ mark descendants
        continue
      }

      node.replies = filterTree(node.replies)
      result.push(node)
    }
    return result
  }

  return filterTree(roots)
}