import { AppError } from '../plugins/error-handler'
import type { CreateCommentBody } from '../schemas/comment.schema'
import {
  commentRepository,
  buildCommentTree,
  type CommentNode,
} from '../repositories/comment.repository'
import { articleRepository } from '../repositories/article.repository'

export class CommentError extends AppError {
  constructor(
    code:
      | 'COMMENT_NOT_FOUND'
      | 'ARTICLE_NOT_PUBLISHED'
      | 'FORBIDDEN'
      | 'INVALID_PARENT',
    message: string
  ) {
    const statusMap = {
      COMMENT_NOT_FOUND: 404,
      ARTICLE_NOT_PUBLISHED: 404,
      FORBIDDEN: 403,
      INVALID_PARENT: 400,
    } as const
    super(code, statusMap[code], message)
  }
}

export const commentService = {
  async listByArticle(
    articleId: string,
    includeHidden = false
  ): Promise<CommentNode[]> {
    const article = await articleRepository.findById(articleId)
    if (!article || article.status !== 'published') {
      throw new CommentError(
        'ARTICLE_NOT_PUBLISHED',
        'Article not found or not published'
      )
    }
    // ★ listByArticle ไม่รับ includeHidden แล้ว — ดึงทั้งหมด
    const rows = await commentRepository.listByArticle(articleId)
    return buildCommentTree(rows, includeHidden)
  },

  async listByArticleSlug(
    slug: string,
    includeHidden = false
  ): Promise<CommentNode[]> {
    const article = await articleRepository.findPublishedBySlug(slug)
    if (!article) {
      throw new CommentError(
        'ARTICLE_NOT_PUBLISHED',
        'Article not found or not published'
      )
    }
    const rows = await commentRepository.listByArticle(article.id)
    return buildCommentTree(rows, includeHidden)
  },

  async create(articleId: string, userId: string, input: CreateCommentBody) {
    const article = await articleRepository.findById(articleId)
    if (!article || article.status !== 'published') {
      throw new CommentError(
        'ARTICLE_NOT_PUBLISHED',
        'Article not found or not published'
      )
    }

    if (input.parentId) {
      const parent = await commentRepository.findById(input.parentId)
      if (!parent) {
        throw new CommentError('INVALID_PARENT', 'Parent comment not found')
      }
      if (parent.articleId !== articleId) {
        throw new CommentError(
          'INVALID_PARENT',
          'Parent comment belongs to another article'
        )
      }
      if (parent.isHidden) {
        throw new CommentError(
          'INVALID_PARENT',
          'Cannot reply to a hidden comment'
        )
      }
    }

    return commentRepository.create({
      articleId,
      userId,
      parentId: input.parentId ?? null,
      content: input.content.trim(),
    })
  },

  async createBySlug(slug: string, userId: string, input: CreateCommentBody) {
    const article = await articleRepository.findPublishedBySlug(slug)
    if (!article) {
      throw new CommentError(
        'ARTICLE_NOT_PUBLISHED',
        'Article not found or not published'
      )
    }
    return this.create(article.id, userId, input)
  },

  async delete(commentId: string, userId: string) {
    const comment = await commentRepository.findById(commentId)
    if (!comment) {
      throw new CommentError('COMMENT_NOT_FOUND', 'Comment not found')
    }
    if (comment.userId !== userId) {
      throw new CommentError(
        'FORBIDDEN',
        'You can only delete your own comments'
      )
    }
    await commentRepository.delete(commentId)
    return { deleted: true }
  },

  async setHidden(commentId: string, hidden: boolean) {
    const comment = await commentRepository.findById(commentId)
    if (!comment) {
      throw new CommentError('COMMENT_NOT_FOUND', 'Comment not found')
    }
    return commentRepository.setHidden(commentId, hidden)
  },
}