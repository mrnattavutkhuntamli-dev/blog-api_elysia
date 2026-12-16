import { AppError } from '../plugins/error-handler'
import type { CreateTagBody } from '../schemas/tag.schema'
import { tagRepository } from '../repositories/tag.repository'
import { articleRepository } from '../repositories/article.repository'
import { uniqueSlug } from '../utils/slugify'

export class TagError extends AppError {
  constructor(
    code: 'TAG_NOT_FOUND' | 'TAG_NAME_TAKEN' | 'FORBIDDEN' | 'INVALID_TAGS' | 'ARTICLE_NOT_FOUND',
    message: string
  ) {
    const statusMap = {
      TAG_NOT_FOUND: 404,
      TAG_NAME_TAKEN: 409,
      FORBIDDEN: 403,
      INVALID_TAGS: 400,
      ARTICLE_NOT_FOUND: 404,
    } as const
    super(code, statusMap[code], message)
  }
}

export const tagService = {
  async listAll() {
    return tagRepository.listAll()
  },

  async create(input: CreateTagBody) {
    const name = input.name.trim()
    if (await tagRepository.nameExists(name)) {
      throw new TagError('TAG_NAME_TAKEN', 'Tag name already exists')
    }

    let slug: string
    if (input.slug) {
      if (await tagRepository.slugExists(input.slug)) {
        throw new TagError('TAG_NAME_TAKEN', 'Tag slug already exists')
      }
      slug = input.slug
    } else {
      slug = await uniqueSlug(name, tagRepository.slugExists)
    }

    return tagRepository.create({ name, slug })
  },

  /** attach tags ให้ article (owner only) — รับ slug */
  async attachToArticleBySlug(articleSlug: string, userId: string, tagIds: string[]) {
    const article = await articleRepository.findBySlugAnyStatus(articleSlug)
    if (!article) {
      throw new TagError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new TagError('FORBIDDEN', 'You can only tag your own articles')
    }

    const existingIds = await tagRepository.findExistingIds(tagIds)
    if (existingIds.length !== tagIds.length) {
      throw new TagError('INVALID_TAGS', 'One or more tag IDs are invalid')
    }

    return tagRepository.attachToArticle(article.id, tagIds)
  },

  /** detach tag ออกจาก article — รับ slug */
  async detachFromArticleBySlug(articleSlug: string, userId: string, tagId: string) {
    const article = await articleRepository.findBySlugAnyStatus(articleSlug)
    if (!article) {
      throw new TagError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new TagError('FORBIDDEN', 'You can only edit tags of your own articles')
    }
    await tagRepository.detachFromArticle(article.id, tagId)
    return { detached: true }
  },
}