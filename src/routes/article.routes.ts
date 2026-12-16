import { Elysia } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import {
  createArticleBodySchema,
  updateArticleBodySchema,
  listArticlesQuerySchema,
  featuredQuerySchema,
  slugParamSchema,
  // ★ Phase 6D
  relatedQuerySchema,
  popularQuerySchema,
  scheduleBodySchema,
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
      set.headers['cache-control'] = 'no-store, no-cache, must-revalidate'
      set.headers['pragma'] = 'no-cache'
      return articleService.listFeatured(query)
    },
    { query: featuredQuerySchema }
  )

  // ---------- ★ Phase 6D: GET /articles/popular (★ ต้องมาก่อน /:slug) ----------
  .get(
    '/popular',
    async ({ query, set }) => {
      set.headers['cache-control'] = 'no-store'
      return articleService.listPopular(query)
    },
    { query: popularQuerySchema }
  )

  // ---------- ★ Phase 6D: GET /articles/:slug/related ----------
  .get(
    '/:slug/related',
    async ({ params, query }) => articleService.getRelated(params.slug, query),
    { params: slugParamSchema, query: relatedQuerySchema }
  )

  // ---------- GET /articles/:slug ----------
  .get(
    '/:slug',
    async (ctx) => {
      const { params, user } = ctx as any
      const article = await articleService.getPublishedBySlug(params.slug)
      // ★ Phase 6D — เพิ่ม commentCount (เฉพาะ detail)
      const commentCount = await articleService.getVisibleCommentCount(article.id)
      await recordArticleView(ctx, article.id, {
        userId: user?.sub ?? null,
      })
      return { article: { ...article, commentCount } }
    },
    { params: slugParamSchema }
  )

  // ---------- ★ Phase 6D: POST /articles/:slug/view ----------
  .post(
    '/:slug/view',
    async (ctx) => {
      const { params, user, set } = ctx as any
      const article = await articleService.getPublishedBySlug(params.slug)
      const result = await recordArticleView(ctx, article.id, {
        userId: user?.sub ?? null,
      })
      set.headers['cache-control'] = 'no-store'
      return result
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
      // ---------- ★ Phase 6D: PATCH /articles/:slug/schedule ----------
      .patch(
        '/:slug/schedule',
        async ({ params, body, user }) => {
          const article = await articleService.scheduleBySlug(
            params.slug,
            user!.sub,
            body.publishAt
          )
          return { article }
        },
        { params: slugParamSchema, body: scheduleBodySchema }
      )
      // ---------- ★ Phase 6D: DELETE /articles/:slug/schedule (clear) ----------
      .delete(
        '/:slug/schedule',
        async ({ params, user }) => {
          const article = await articleService.clearScheduleBySlug(
            params.slug,
            user!.sub
          )
          return { article }
        },
        { params: slugParamSchema }
      )
  )