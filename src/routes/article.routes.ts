import { Elysia } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import {
  createArticleBodySchema,
  updateArticleBodySchema,
  listArticlesQuerySchema,
  articleIdParamSchema,
  slugParamSchema,
} from '../schemas/article.schema'
import { articleService } from '../services/article.service'
import { recordArticleView } from '../utils/record-view'

export const articleRoutes = new Elysia({ prefix: '/articles' })
  .use(authPlugin) // optional auth — user = null ถ้าไม่ login

  // ---------- GET /articles ----------
  .get(
    '/',
    async ({ query }) => {
      return articleService.listPublished(query)
    },
    { query: listArticlesQuerySchema }
  )

  // ---------- GET /articles/:slug (public + record view) ----------
  .get(
    '/:slug',
    async (ctx) => {
      const { params, user } = ctx as any
      const article = await articleService.getPublishedBySlug(params.slug)

      // บันทึก view log (anonymous ได้)
      await recordArticleView(ctx, article.id, {
        userId: user?.sub ?? null,
      })

      return { article }
    },
    { params: slugParamSchema }
  )

  // ---------- POST /articles (protected) ----------
  .group('', (app) =>
    app
      .use(requireAuth)
      .post(
        '/',
        async ({ body, user, status }) => {
          const article = await articleService.create(user!.sub, body)
          return status(201, { article })
        },
        { body: createArticleBodySchema }
      )

      // ---------- PATCH /articles/:id ----------
      .patch(
        '/:id',
        async ({ params, body, user }) => {
          const article = await articleService.update(params.id, user!.sub, body)
          return { article }
        },
        {
          params: articleIdParamSchema,
          body: updateArticleBodySchema,
        }
      )

      // ---------- DELETE /articles/:id (soft delete) ----------
      .delete(
        '/:id',
        async ({ params, user }) => {
          const article = await articleService.archive(params.id, user!.sub)
          return { message: 'Article archived', article }
        },
        { params: articleIdParamSchema }
      )

      // ---------- PATCH /articles/:id/publish ----------
      .patch(
        '/:id/publish',
        async ({ params, user }) => {
          const article = await articleService.publish(params.id, user!.sub)
          return { article }
        },
        { params: articleIdParamSchema }
      )
  )