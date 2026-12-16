import { AppError } from '../plugins/error-handler'
import type {
  CreateArticleBody,
  UpdateArticleBody,
  ListArticlesQuery,
  FeaturedQuery,
  RelatedQuery,
  PopularQuery,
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
      | 'NOT_PUBLISHED'
      | 'SCHEDULE_INVALID',
    message: string
  ) {
    const statusMap = {
      ARTICLE_NOT_FOUND: 404,
      SLUG_TAKEN: 409,
      FORBIDDEN: 403,
      NOT_PUBLISHED: 404,
      SCHEDULE_INVALID: 400,
    } as const
    super(code, statusMap[code], message)
  }
}

export const articleService = {
  async listPublished(query: ListArticlesQuery) {
    // ★ Phase 6D — lazy publish ก่อน query
    await articleRepository.publishDueScheduled()

    const page = Math.max(1, Number(query.page) || 1)
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10))
    const offset = (page - 1) * limit

    let articleIdsByTag: Set<string> | undefined
    if (query.tag) {
      const ids = await tagRepository.findArticleIdsByTagSlug(query.tag)
      if (ids.length === 0) {
        return { data: [], pagination: { page, limit, total: 0, totalPages: 0 } }
      }
      articleIdsByTag = new Set(ids)
    }

    let categoryId: string | undefined
    if (query.category) {
      const cat = await categoryRepository.findBySlug(query.category)
      if (!cat) {
        return { data: [], pagination: { page, limit, total: 0, totalPages: 0 } }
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
      total = await articleRepository.countPublished({ authorId: query.author, categoryId })
    }

    return {
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    }
  },

  async listFeatured(query: FeaturedQuery) {
    // ★ Phase 6D — lazy publish ก่อน query
    await articleRepository.publishDueScheduled()

    const limit = Math.min(20, Math.max(1, Number(query.limit) || 5))
    let categoryId: string | undefined
    if (query.category) {
      const cat = await categoryRepository.findBySlug(query.category)
      if (!cat) return { data: [] }
      categoryId = cat.id
    }
    const items = await articleRepository.listFeaturedRandom({ limit, categoryId })
    return { data: items }
  },

  async getPublishedBySlug(slug: string) {
    // ★ Phase 6D — lazy publish ก่อน query
    await articleRepository.publishDueScheduled()

    const article = await articleRepository.findPublishedBySlug(slug)
    if (!article) throw new ArticleError('NOT_PUBLISHED', 'Article not found')
    return article
  },

  // ================================================================
  //  ★ Phase 6D — Article Enhancements
  // ================================================================

  /**
   * ★ นับคอมเมนต์ที่ไม่ถูกซ่อน (ใช้ใน GET /articles/:slug)
   */
  async getVisibleCommentCount(articleId: string): Promise<number> {
    return articleRepository.countVisibleComments(articleId)
  },

  /**
   * ★ Related articles
   */
  async getRelated(slug: string, query: RelatedQuery) {
    await articleRepository.publishDueScheduled()

    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    if (article.status !== 'published') {
      throw new ArticleError('NOT_PUBLISHED', 'Article not found')
    }

    const limit = Math.min(10, Math.max(1, Number(query.limit) || 5))
    const tagIds = await articleRepository.findTagIdsByArticle(article.id)

    const items = await articleRepository.findRelated({
      articleId: article.id,
      categoryId: article.categoryId,
      tagIds,
      limit,
    })
    return { data: items }
  },

  /**
   * ★ Popular articles
   */
  async listPopular(query: PopularQuery) {
    await articleRepository.publishDueScheduled()

    const rawRange = (query.range || '7d').toLowerCase()
    const range: '7d' | '30d' | 'all' =
      rawRange === '30d' ? '30d' : rawRange === 'all' ? 'all' : '7d'
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10))

    const items = await articleRepository.findPopular({ range, limit })
    return { data: items, range, limit }
  },

  /**
   * ★ ตั้งเวลา publish
   */
  async scheduleBySlug(slug: string, userId: string, publishAt: string) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only schedule your own articles')
    }
    if (article.status === 'published') {
      throw new AppError('ALREADY_PUBLISHED', 409, 'Article is already published')
    }

    const when = new Date(publishAt)
    if (Number.isNaN(when.getTime())) {
      throw new ArticleError('SCHEDULE_INVALID', 'Invalid publishAt')
    }
    if (when.getTime() <= Date.now()) {
      throw new ArticleError('SCHEDULE_INVALID', 'publishAt must be in the future')
    }

    return articleRepository.setScheduledAt(article.id, when)
  },

  /**
   * ★ ล้างเวลา schedule (clear)
   */
  async clearScheduleBySlug(slug: string, userId: string) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only edit your own articles')
    }
    return articleRepository.setScheduledAt(article.id, null)
  },

  // ================================================================
  //  (ของเดิม — Phase 0-6C)
  // ================================================================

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
      coverImageUrl: input.coverImageUrl,
      coverImageAlt: input.coverImageAlt,
      coverImageCredit: input.coverImageCredit,
      thumbnailUrl: input.thumbnailUrl,
      isFeatured: input.isFeatured,
      featuredUntil: input.featuredUntil ? new Date(input.featuredUntil) : undefined,
    })
  },

  async updateBySlug(slug: string, userId: string, input: UpdateArticleBody) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only edit your own articles')
    }

    return articleRepository.update(article.id, {
      ...input,
      featuredUntil:
        input.featuredUntil === undefined
          ? undefined
          : input.featuredUntil === null
            ? null
            : new Date(input.featuredUntil),
    })
  },

  async archiveBySlug(slug: string, userId: string) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only delete your own articles')
    }
    return articleRepository.archive(article.id)
  },

  async publishBySlug(slug: string, userId: string) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only publish your own articles')
    }
    if (article.status === 'published') {
      throw new AppError('ALREADY_PUBLISHED', 409, 'Article is already published')
    }
    return articleRepository.publish(article.id)
  },

  async unpublishBySlug(slug: string, userId: string) {
    const article = await articleRepository.findBySlugAnyStatus(slug)
    if (!article) {
      throw new ArticleError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new ArticleError('FORBIDDEN', 'You can only unpublish your own articles')
    }
    if (article.status !== 'published') {
      throw new AppError('NOT_PUBLISHED', 409, 'Article is not published')
    }
    return articleRepository.update(article.id, { status: 'draft' } as any)
  },
}