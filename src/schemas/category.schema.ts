import { t } from 'elysia'

export const createCategoryBodySchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 100 }),
  slug: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
  description: t.Optional(t.String({ maxLength: 500 })),
  parentId: t.Optional(t.String({ format: 'uuid' })),
  sortOrder: t.Optional(t.Number({ minimum: 0 })),
})

export const updateCategoryBodySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
  description: t.Optional(t.String({ maxLength: 500 })),
  parentId: t.Optional(t.Nullable(t.String({ format: 'uuid' }))),
  sortOrder: t.Optional(t.Number({ minimum: 0 })),
})

// Manual type
export type CreateCategoryBody = {
  name: string
  slug?: string
  description?: string
  parentId?: string
  sortOrder?: number
}

export type UpdateCategoryBody = {
  name?: string
  description?: string
  parentId?: string | null
  sortOrder?: number
}