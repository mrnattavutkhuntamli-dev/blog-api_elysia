import { t } from 'elysia'

export const createArticleBodySchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 300 }),
  content: t.String({ minLength: 1 }),
  excerpt: t.Optional(t.String({ maxLength: 500 })),
  slug: t.Optional(t.String({ minLength: 1, maxLength: 120 })),
  categoryId: t.Optional(t.String({ format: 'uuid' })),
  coverImageUrl: t.Optional(t.String({ maxLength: 500 })),
  coverImageAlt: t.Optional(t.String({ maxLength: 200 })),
  coverImageCredit: t.Optional(t.String({ maxLength: 200 })),
  thumbnailUrl: t.Optional(t.String({ maxLength: 500 })),
  isFeatured: t.Optional(t.Boolean()),
  featuredUntil: t.Optional(t.String({ format: 'date-time' })),
})

export const updateArticleBodySchema = t.Object({
  title: t.Optional(t.String({ minLength: 1, maxLength: 300 })),
  content: t.Optional(t.String({ minLength: 1 })),
  excerpt: t.Optional(t.String({ maxLength: 500 })),
  categoryId: t.Optional(t.String({ format: 'uuid' })),
  coverImageUrl: t.Optional(t.String({ maxLength: 500 })),
  coverImageAlt: t.Optional(t.String({ maxLength: 200 })),
  coverImageCredit: t.Optional(t.String({ maxLength: 200 })),
  thumbnailUrl: t.Optional(t.String({ maxLength: 500 })),
  isFeatured: t.Optional(t.Boolean()),
  featuredUntil: t.Optional(t.Nullable(t.String({ format: 'date-time' }))),
})

export const listArticlesQuerySchema = t.Object({
  page: t.Optional(t.String()),
  limit: t.Optional(t.String()),
  author: t.Optional(t.String()),
  category: t.Optional(t.String()),
  tag: t.Optional(t.String()),
  q: t.Optional(t.String({ minLength: 1, maxLength: 200 })),
})

export const featuredQuerySchema = t.Object({
  limit: t.Optional(t.String()),
  category: t.Optional(t.String()),
})

export const articleIdParamSchema = t.Object({
  id: t.String({ format: 'uuid' }),
})

export const slugParamSchema = t.Object({
  slug: t.String({ minLength: 1 }),
})

export const relatedQuerySchema = t.Object({
  limit: t.Optional(t.String()),
})


export const popularQuerySchema = t.Object({
  range: t.Optional(t.String()), // '7d' | '30d' | 'all'
  limit: t.Optional(t.String()),
})

export const scheduleBodySchema = t.Object({
  publishAt: t.String({ format: 'date-time' }),
})


export type CreateArticleBody = {
  title: string
  content: string
  excerpt?: string
  slug?: string
  categoryId?: string
  coverImageUrl?: string
  coverImageAlt?: string
  coverImageCredit?: string
  thumbnailUrl?: string
  isFeatured?: boolean
  featuredUntil?: string
}

export type UpdateArticleBody = {
  title?: string
  content?: string
  excerpt?: string
  categoryId?: string
  coverImageUrl?: string
  coverImageAlt?: string
  coverImageCredit?: string
  thumbnailUrl?: string
  isFeatured?: boolean
  featuredUntil?: string | null
}

export type ListArticlesQuery = {
  page?: string
  limit?: string
  author?: string
  category?: string
  tag?: string
  q?: string
}

export type FeaturedQuery = {
  limit?: string
  category?: string
}

export type RelatedQuery = {
  limit?: string
}

export type PopularQuery = {
  range?: string
  limit?: string
}

export type ScheduleBody = {
  publishAt: string
}