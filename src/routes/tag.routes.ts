import { Elysia, t } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import { requireRole } from '../plugins/require-role'
import {
  createTagBodySchema,
  attachTagsBodySchema,
} from '../schemas/tag.schema'
import { tagService } from '../services/tag.service'

const slugOnlyParamSchema = t.Object({
  slug: t.String({ minLength: 1 }),
})

const slugAndTagIdParamSchema = t.Object({
  slug: t.String({ minLength: 1 }),
  tagId: t.String({ format: 'uuid' }),
})

const tagIdParamSchema = t.Object({
  id: t.String({ format: 'uuid' }),
})

export const tagRoutes = new Elysia({ prefix: '/tags' })
  .use(authPlugin)
  .get('/', async () => ({ tags: await tagService.listAll() }))
  .group('', (app) =>
    app
      .use(requireAuth)
      .post(
        '/',
        async ({ body, status }) => {
          const tag = await tagService.create(body)
          return status(201, { tag })
        },
        { body: createTagBodySchema }
      )
  )
  // ★ admin only: update + delete
  .group('', (app) =>
    app
      .use(requireRole('admin'))
      .patch(
        '/:id',
        async ({ params, body }) => {
          const tag = await tagService.update(params.id, body)
          return { tag }
        },
        {
          params: tagIdParamSchema,
          body: t.Object({
            name: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
            slug: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
          }),
        }
      )
      .delete(
        '/:id',
        async ({ params }) => {
          return tagService.delete(params.id)
        },
        { params: tagIdParamSchema }
      )
  )

export const articleTagRoutes = new Elysia({ prefix: '/articles' })
  .use(authPlugin)
  .group('', (app) =>
    app
      .use(requireAuth)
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
          params: slugOnlyParamSchema,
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
        { params: slugAndTagIdParamSchema }
      )
      // ★ PUT — replace tags ทั้งหมด
      .put(
        '/:slug/tags',
        async ({ params, body, user }) => {
          return tagService.replaceArticleTags(
            params.slug,
            user!.sub,
            body.tagIds
          )
        },
        {
          params: slugOnlyParamSchema,
          body: attachTagsBodySchema,
        }
      )
  )