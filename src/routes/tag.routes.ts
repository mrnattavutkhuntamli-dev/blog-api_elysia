import { Elysia, t } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import {
  createTagBodySchema,
  attachTagsBodySchema,
} from '../schemas/tag.schema'
import { tagService } from '../services/tag.service'

const articleSlugTagParamSchema = t.Object({
  slug: t.String({ minLength: 1 }),
  tagId: t.String({ format: 'uuid' }),
})

export const tagRoutes = new Elysia({ prefix: '/tags' })
  .use(authPlugin)
  .get('/', async () => ({ tags: await tagService.listAll() }))
  .group('', (app) =>
    app.use(requireAuth).post(
      '/',
      async ({ body, status }) => {
        const tag = await tagService.create(body)
        return status(201, { tag })
      },
      { body: createTagBodySchema }
    )
  )

export const articleTagRoutes = new Elysia({ prefix: '/articles' })
  .use(authPlugin)
  .group('', (app) =>
    app
      .use(requireAuth)
      // ★ ใช้ :slug แทน :id — กัน collision กับ /articles/:slug
      .post(
        '/:slug/tags',
        async ({ params, body, user }) => {
          const result = await tagService.attachToArticleBySlug(
            params.slug,
            user!.sub,
            body.tagIds
          )
          return { attached: result.length }
        },
        {
          params: articleSlugTagParamSchema.pick
            ? t.Object({ slug: t.String({ minLength: 1 }) })
            : t.Object({ slug: t.String({ minLength: 1 }) }),
          body: attachTagsBodySchema,
        }
      )
      .delete(
        '/:slug/tags/:tagId',
        async ({ params, user }) => {
          return tagService.detachFromArticleBySlug(
            params.slug,
            user!.sub,
            params.tagId
          )
        },
        { params: articleSlugTagParamSchema }
      )
  )