import { Elysia, t } from 'elysia'
import { imagekit } from '../plugins/imagekit'
import { requireAuth } from '../plugins/auth'
import { mediaService } from '../services/media.service'

export const mediaRoutes = new Elysia({ prefix: '/media' })
  .use(requireAuth)

  // ---------- GET /media/upload-auth ----------
  .get('/upload-auth', () => {
    const authParams = imagekit.getAuthenticationParameters()
    return {
      ...authParams,
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY!,
      urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT!,
    }
  })

  // ---------- GET /media ----------
  .get(
    '/',
    async ({ query }) => {
      return mediaService.list({
        page: Number(query.page) || 1,
        limit: Number(query.limit) || 20,
        q: query.q,
        type: query.type,
        from: query.from ? new Date(query.from) : undefined,
        to: query.to ? new Date(query.to) : undefined,
        uploadedBy: query.uploadedBy,
      })
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        q: t.Optional(t.String()),
        type: t.Optional(t.String()),
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
        uploadedBy: t.Optional(t.String({ format: 'uuid' })),
      }),
    }
  )

  // ---------- DELETE /media/:id ----------
  .delete(
    '/:id',
    async ({ params, user }) => {
      return mediaService.delete(params.id, user!.sub, user!.role)
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
    }
  )