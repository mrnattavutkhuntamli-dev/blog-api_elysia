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
  author: t.Optional(t.String()),
  category: t.Optional(t.String()),
  tag: t.Optional(t.String()),
  q: t.Optional(t.String({ minLength: 1, maxLength: 200 })),
})

export const articleIdParamSchema = t.Object({
  id: t.String({ format: 'uuid' }),
})

export const slugParamSchema = t.Object({
  slug: t.String({ minLength: 1 }),
})

export type CreateArticleBody = {
  title: string
  content: string
  excerpt?: string
  slug?: string
  categoryId?: string
}

export type UpdateArticleBody = {
  title?: string
  content?: string
  excerpt?: string
  categoryId?: string
}

export type ListArticlesQuery = {
  page?: string
  limit?: string
  author?: string
  category?: string
  tag?: string
  q?: string
}