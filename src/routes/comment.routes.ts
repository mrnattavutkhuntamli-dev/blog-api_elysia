import { Elysia, t } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import { requireRole } from '../plugins/require-role'
import {
  createCommentBodySchema,
  commentIdParamSchema,
} from '../schemas/comment.schema'
import { commentService } from '../services/comment.service'

/**
 * Article-scoped comment routes — ใช้ :slug ให้ตรงกับ article.routes.ts
 * (กัน Elysia router collision ระหว่าง :slug กับ :articleId)
 */
export const articleCommentRoutes = new Elysia({ prefix: '/articles' })
  .use(authPlugin)

  // ---------- GET /articles/:slug/comments ----------
  .get('/:slug/comments', async ({ params, user }) => {
    const isAdmin = user?.role === 'admin'
    const comments = await commentService.listByArticleSlug(
      params.slug,
      isAdmin
    )
    return { comments }
  })

  // ---------- POST /articles/:slug/comments ----------
  .group('', (app) =>
    app.use(requireAuth).post(
      '/:slug/comments',
      async ({ params, body, user, status }) => {
        const comment = await commentService.createBySlug(
          params.slug,
          user!.sub,
          body
        )
        return status(201, { comment })
      },
      { body: createCommentBodySchema }
    )
  )

/**
 * Comment-scoped routes — DELETE /comments/:id
 */
export const commentRoutes = new Elysia({ prefix: '/comments' })
  .use(authPlugin)
  .group('', (app) =>
    app.use(requireAuth).delete(
      '/:id',
      async ({ params, user }) => {
        return commentService.delete(params.id, user!.sub)
      },
      { params: commentIdParamSchema }
    )
  )

/**
 * Admin moderation — PATCH /admin/comments/:id/hide
 */
export const adminCommentRoutes = new Elysia({ prefix: '/admin/comments' })
  .use(authPlugin)
  .use(requireRole('admin'))
  .patch(
    '/:id/hide',
    async ({ params, body }) => {
      const updated = await commentService.setHidden(params.id, body.hidden)
      return { comment: updated }
    },
    {
      params: commentIdParamSchema,
      body: t.Object({ hidden: t.Boolean() }),
    }
  )