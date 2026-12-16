import { Elysia } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import {
  createArticleBodySchema,
  updateArticleBodySchema,
  listArticlesQuerySchema,
  featuredQuerySchema,
  slugParamSchema,
} from '../schemas/article.schema'
import { articleService } from '../services/article.service'
import { recordArticleView } from '../utils/record-view'

export const articleRoutes = new Elysia({ prefix: '/articles' })
  .use(authPlugin)

  // ---------- GET /articles ----------
  .get(
    '/',
    async ({ query }) => articleService.listPublished(query),
    { query: listArticlesQuerySchema }
  )

  // ---------- GET /articles/featured (★ ต้องมาก่อน /:slug) ----------
  .get(
    '/featured',
    async ({ query, set }) => {
      // ★ ห้าม cache — สุ่มใหม่ทุกครั้งที่ refresh
      set.headers['cache-control'] = 'no-store, no-cache, must-revalidate'
      set.headers['pragma'] = 'no-cache'
      return articleService.listFeatured(query)
    },
    { query: featuredQuerySchema }
  )

  // ---------- GET /articles/:slug ----------
  .get(
    '/:slug',
    async (ctx) => {
      const { params, user } = ctx as any
      const article = await articleService.getPublishedBySlug(params.slug)
      await recordArticleView(ctx, article.id, {
        userId: user?.sub ?? null,
      })
      return { article }
    },
    { params: slugParamSchema }
  )

  // ---------- Protected ----------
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
      .patch(
        '/:slug',
        async ({ params, body, user }) => {
          const article = await articleService.updateBySlug(params.slug, user!.sub, body)
          return { article }
        },
        { params: slugParamSchema, body: updateArticleBodySchema }
      )
      .delete(
        '/:slug',
        async ({ params, user }) => {
          const article = await articleService.archiveBySlug(params.slug, user!.sub)
          return { message: 'Article archived', article }
        },
        { params: slugParamSchema }
      )
      .patch(
        '/:slug/publish',
        async ({ params, user }) => {
          const article = await articleService.publishBySlug(params.slug, user!.sub)
          return { article }
        },
        { params: slugParamSchema }
      )
      .patch(
        '/:slug/unpublish',
        async ({ params, user }) => {
          const article = await articleService.unpublishBySlug(
            params.slug,
            user!.sub
          )
          return { article }
        },
        { params: slugParamSchema }
      )
  )