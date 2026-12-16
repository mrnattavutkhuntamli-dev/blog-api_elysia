import { Elysia } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import { registerBodySchema, loginBodySchema } from '../schemas/auth.schema'
import { authService } from '../services/auth.service'

export const authRoutes = new Elysia({ prefix: '/auth' })
  .use(authPlugin)

  // ---------- POST /auth/register ----------
  .post(
    '/register',
    async ({ body, status }) => {
      const user = await authService.register(body)
      return status(201, { user })
    },
    { body: registerBodySchema }
  )

  // ---------- POST /auth/login ----------
  .post(
    '/login',
    async ({ body, jwt }) => {
      const result = await authService.login(body)
      const accessToken = await jwt.sign(result.payloadForJwt)
      return {
        accessToken,
        tokenType: 'Bearer',
        expiresIn: 7 * 24 * 60 * 60,
        user: result.user,
      }
    },
    { body: loginBodySchema }
  )

  // ---------- GET /auth/me (protected) ----------
  .group('/me', (app) =>
    app.use(requireAuth).get('/', async ({ user }) => {
      // requireAuth รับประกันว่า user ไม่ null
      const profile = await authService.getProfile(user!.sub)
      return { user: profile }
    })
  )