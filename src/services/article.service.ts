import { AppError } from '../plugins/error-handler'
import type {
  CreateArticleBody,
  UpdateArticleBody,
  ListArticlesQuery,
} from '../schemas/article.schema'
import { articleRepository } from '../repositories/article.repository'
import { tagRepository } from '../repositories/tag.repository'
import { categoryRepository } from '../repositories/category.repository'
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
  async listPublished(query: ListArticlesQuery) {
    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10))
    const offset = (page - 1) * limit

    let articleIdsByTag: Set<string> | undefined
    if (query.tag) {
      const ids = await tagRepository.findArticleIdsByTagSlug(query.tag)
      if (ids.length === 0) {
        return {
          data: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        }
      }
      articleIdsByTag = new Set(ids)
    }

    let categoryId: string | undefined
    if (query.category) {
      const cat = await categoryRepository.findBySlug(query.category)
      if (!cat) {
        return {
          data: [],
          pagination: { page, limit, total: 0, totalPages: 0 },
        }
      }
      categoryId = cat.id
    }

    const rawItems = await articleRepository.listPublished({
      limit: articleIdsByTag ? 1000 : limit,
      offset: articleIdsByTag ? 0 : offset,
      authorId: query.author,
      categoryId,
      q: query.q,
    })

    let items = rawItems
    if (articleIdsByTag) {
      items = rawItems.filter((a) => articleIdsByTag!.has(a.id))
      const start = offset
      items = items.slice(start, start + limit)
    }

    let total: number
    if (articleIdsByTag) {
      total = rawItems.filter((a) => articleIdsByTag!.has(a.id)).length
    } else {
      total = await articleRepository.countPublished({
        authorId: query.author,
        categoryId,
      })
    }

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

  async getPublishedBySlug(slug: string) {
    const article = await articleRepository.findPublishedBySlug(slug)
    if (!article) {
      throw new ArticleError('NOT_PUBLISHED', 'Article not found')
    }
    return article
  },

  async create(userId: string, input: CreateArticleBody) {
    let slug: string
    if (input.slug) {
      if (await articleRepository.slugExists(input.slug)) {
        throw new ArticleError('SLUG_TAKEN', 'Slug already exists')
      }
      slug = input.slug
    } else {
      slug = await uniqueSlug(input.title, articleRepository.slugExists)
    }

    return articleRepository.create({
      title: input.title,
      content: input.content,
      excerpt: input.excerpt,
      slug,
      authorId: userId,
      categoryId: input.categoryId,
    })
  },

  /** ★ update by slug */
  async updateBySlug(slug: string, userId: string, input: UpdateArticleBody) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) {
      throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only edit your own articles')
    }
    return articleRepository.update(article.id, input)
  },

  /** ★ archive by slug */
  async archiveBySlug(slug: string, userId: string) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) {
      throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only delete your own articles')
    }
    return articleRepository.archive(article.id)
  },

  /** ★ publish by slug */
  async publishBySlug(slug: string, userId: string) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) {
      throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only publish your own articles')
    }
    if (article.status === 'published') {
      throw new AppError('ALREADY_PUBLISHED', 409, 'Article is already published')
    }
    return articleRepository.publish(article.id)
  },
}