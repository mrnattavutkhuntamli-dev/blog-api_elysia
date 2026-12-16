import { t } from 'elysia'

export const createArticleBodySchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 300 }),
  content: t.String({ minLength: 1 }),
  excerpt: t.Optional(t.String({ maxLength: 500 })),
  slug: t.Optional(t.String({ minLength: 1, maxLength: 120 })),
  categoryId: t.Optional(t.String({ format: 'uuid' })),
})

export const updateArticleBodySchema = t.Object({
  title: t.Optional(t.String({ minLength: 1, maxLength: 300 })),
  content: t.Optional(t.String({ minLength: 1 })),
  excerpt: t.Optional(t.String({ maxLength: 500 })),
  categoryId: t.Optional(t.String({ format: 'uuid' })),
})

export const listArticlesQuerySchema = t.Object({
  page: t.Optional(t.String()),
  limit: t.Optional(t.String()),
  author: t.Optional(t.String()),      // authorId (uuid)
  category: t.Optional(t.String()),    // category slug
  tag: t.Optional(t.String()),         // tag slug (Phase 4)
})

export const articleIdParamSchema = t.Object({
  id: t.String({ format: 'uuid' }),
})

export const slugParamSchema = t.Object({
  slug: t.String({ minLength: 1 }),
})

export type CreateArticleBody = typeof createArticleBodySchema.static
export type UpdateArticleBody = typeof updateArticleBodySchema.static
export type ListArticlesQuery = typeof listArticlesQuerySchema.static