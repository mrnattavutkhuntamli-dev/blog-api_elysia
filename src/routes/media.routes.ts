import { Elysia } from 'elysia'
import { imagekit } from '../plugins/imagekit'
import { requireAuth } from '../plugins/auth'

export const mediaRoutes = new Elysia({ prefix: '/media' })
  .use(requireAuth)
  .get('/upload-auth', () => {
    const authParams = imagekit.getAuthenticationParameters()
    return {
      ...authParams,
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY!,
      urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT!,
    }
  })