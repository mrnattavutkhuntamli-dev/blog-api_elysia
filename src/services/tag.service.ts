import { AppError } from '../plugins/error-handler'
import type { CreateTagBody } from '../schemas/tag.schema'
import { tagRepository } from '../repositories/tag.repository'
import { articleRepository } from '../repositories/article.repository'
import { uniqueSlug } from '../utils/slugify'

export class TagError extends AppError {
  constructor(
    code:
      | 'TAG_NOT_FOUND'
      | 'TAG_NAME_TAKEN'
      | 'TAG_SLUG_TAKEN'
      | 'FORBIDDEN'
      | 'INVALID_TAGS'
      | 'ARTICLE_NOT_FOUND',
    message: string
  ) {
    const statusMap = {
      TAG_NOT_FOUND: 404,
      TAG_NAME_TAKEN: 409,
      TAG_SLUG_TAKEN: 409,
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
        throw new TagError('TAG_SLUG_TAKEN', 'Tag slug already exists')
      }
      slug = input.slug
    } else {
      slug = await uniqueSlug(name, tagRepository.slugExists)
    }

    return tagRepository.create({ name, slug })
  },

  /** ★ update tag (name/slug) — admin only */
  async update(id: string, input: { name?: string; slug?: string }) {
    const existing = await tagRepository.findById(id)
    if (!existing) {
      throw new TagError('TAG_NOT_FOUND', 'Tag not found')
    }

    const updateData: { name?: string; slug?: string } = {}

    if (input.name !== undefined) {
      const name = input.name.trim()
      if (name !== existing.name && (await tagRepository.nameExists(name))) {
        throw new TagError('TAG_NAME_TAKEN', 'Tag name already exists')
      }
      updateData.name = name
    }

    if (input.slug !== undefined) {
      if (input.slug !== existing.slug && (await tagRepository.slugExists(input.slug))) {
        throw new TagError('TAG_SLUG_TAKEN', 'Tag slug already exists')
      }
      updateData.slug = input.slug
    }

    return tagRepository.update(id, updateData)
  },

  /** ★ delete tag (cascade article_tags) — admin only */
  async delete(id: string) {
    const existing = await tagRepository.findById(id)
    if (!existing) {
      throw new TagError('TAG_NOT_FOUND', 'Tag not found')
    }
    await tagRepository.delete(id)
    return { deleted: true }
  },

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

  /** ★ replace tags ทั้งหมด (PUT /articles/:slug/tags) */
  async replaceArticleTags(articleSlug: string, userId: string, tagIds: string[]) {
    const article = await articleRepository.findBySlugAnyStatus(articleSlug)
    if (!article) {
      throw new TagError('ARTICLE_NOT_FOUND', 'Article not found')
    }
    if (article.authorId !== userId) {
      throw new TagError('FORBIDDEN', 'You can only edit tags of your own articles')
    }

    if (tagIds.length > 0) {
      const existingIds = await tagRepository.findExistingIds(tagIds)
      if (existingIds.length !== tagIds.length) {
        throw new TagError('INVALID_TAGS', 'One or more tag IDs are invalid')
      }
    }

    await tagRepository.replaceArticleTags(article.id, tagIds)
    return { replaced: tagIds.length }
  },
}