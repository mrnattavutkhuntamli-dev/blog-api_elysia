import { t } from 'elysia'

export const createTagBodySchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 50 }),
  slug: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
})

export const attachTagsBodySchema = t.Object({
  tagIds: t.Array(t.String({ format: 'uuid' }), { minItems: 1, maxItems: 20 }),
})

// Manual type (แทน .static ของ Elysia v1.4.5 ที่คืน TObject)
export type CreateTagBody = {
  name: string
  slug?: string
}

export type AttachTagsBody = {
  tagIds: string[]
}