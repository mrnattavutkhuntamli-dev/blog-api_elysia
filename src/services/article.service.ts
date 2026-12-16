import { AppError } from '../plugins/error-handler'
import type {
  CreateArticleBody,
  UpdateArticleBody,
  ListArticlesQuery,
} from '../schemas/article.schema'
import { articleRepository } from '../repositories/article.repository'
import { uniqueSlug } from '../utils/slugify'

export class ArticleError extends AppError {
  constructor(
    code:
      | 'ARTICLE_NOT_FOUND'
      | 'SLUG_TAKEN'
      | 'FORBIDDEN'
      | 'NOT_PUBLISHED',
    message: string
  ) {
    const statusMap = {
      ARTICLE_NOT_FOUND: 404,
      SLUG_TAKEN: 409,
      FORBIDDEN: 403,
      NOT_PUBLISHED: 404,
    } as const
    super(code, statusMap[code], message)
  }
}

export const articleService = {
  /** list public — เฉพาะ published */
  async listPublished(query: ListArticlesQuery) {
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10))
    const offset = (page - 1) * limit

    const [items, total] = await Promise.all([
      articleRepository.listPublished({
        limit,
        offset,
        authorId: query.author,
        categoryId: query.category, // หมายเหตุ: Phase 4 จะ map slug → id
      }),
      articleRepository.countPublished({
        authorId: query.author,
        categoryId: query.category,
      }),
    ])

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  },

  /** อ่านรายละเอียด (published only) — คืน article หรือ throw */
  async getPublishedBySlug(slug: string) {
    const article = await articleRepository.findPublishedBySlug(slug)
    if (!article) {
      throw new ArticleError('NOT_PUBLISHED', 'Article not found')
    }
    return article
  },

  /** สร้างบทความใหม่ (draft) */
  async create(userId: string, input: CreateArticleBody) {
    // 1. สร้าง slug (จากที่ส่งมา หรือ auto จาก title)
    let slug: string
    if (input.slug) {
      // ถ้า user ส่ง slug มาเอง → ต้องไม่ซ้ำ
      if (await articleRepository.slugExists(input.slug)) {
        throw new ArticleError('SLUG_TAKEN', 'Slug already exists')
      }
      slug = input.slug
    } else {
      // auto-generate + unique
      slug = await uniqueSlug(input.title, articleRepository.slugExists)
    }

    // 2. insert
    return articleRepository.create({
      title: input.title,
      content: input.content,
      excerpt: input.excerpt,
      slug,
      authorId: userId,
      categoryId: input.categoryId,
    })
  },

  /** แก้ไข (ต้องเป็นเจ้าของ) */
  async update(articleId: string, userId: string, input: UpdateArticleBody) {
    const article = await articleRepository.findById(articleId)
    if (!article) {
      throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only edit your own articles')
    }
    return articleRepository.update(articleId, input)
  },

  /** soft delete (ต้องเป็นเจ้าของ) */
  async archive(articleId: string, userId: string) {
    const article = await articleRepository.findById(articleId)
    if (!article) {
      throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only delete your own articles')
    }
    return articleRepository.archive(articleId)
  },

  /** publish (ต้องเป็นเจ้าของ) */
  async publish(articleId: string, userId: string) {
    const article = await articleRepository.findById(articleId)
    if (!article) {
      throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only publish your own articles')
    }
    if (article.status === 'published') {
      throw new AppError('ALREADY_PUBLISHED', 409, 'Article is already published')
    }
    return articleRepository.publish(articleId)
  },
}