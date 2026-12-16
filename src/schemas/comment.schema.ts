import { t } from 'elysia'

export const createCommentBodySchema = t.Object({
  content: t.String({ minLength: 1, maxLength: 2000 }),
  parentId: t.Optional(t.String({ format: 'uuid' })),
})

export const commentIdParamSchema = t.Object({
  id: t.String({ format: 'uuid' }),
})

// Manual type
export type CreateCommentBody = {
  content: string
  parentId?: string
}