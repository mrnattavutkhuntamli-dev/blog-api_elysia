import { Elysia, t } from 'elysia'
import { authPlugin, requireAuth } from '../plugins/auth'
import {
  registerBodySchema,
  loginBodySchema,
  refreshBodySchema,
  updateProfileBodySchema,
  changePasswordBodySchema,
} from '../schemas/auth.schema'
import { authService } from '../services/auth.service'
import { getClientIP } from '../utils/ip'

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
    async ({ body, jwt, request }) => {
      const result = await authService.login(body)
      const accessToken = await jwt.sign(result.payloadForJwt)

      // ★ สร้าง refresh token
      const refreshToken = await authService.issueRefreshToken({
        userId: result.user.id,
        ipAddress: getClientIP({ request } as any),
        userAgent: request.headers.get('user-agent'),
      })

      return {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresIn: 15 * 60,          // 15 นาที
        refreshExpiresIn: 7 * 24 * 60 * 60,  // 7 วัน
        user: result.user,
      }
    },
    { body: loginBodySchema }
  )

  // ---------- POST /auth/refresh ----------
  .post(
    '/refresh',
    async ({ body, jwt, request }) => {
      const result = await authService.refresh(body)
      const accessToken = await jwt.sign(result.payloadForJwt)

      // ★ rotate refresh token
      const newRefreshToken = await authService.rotateRefreshToken(
        body.refreshToken,
        {
          ipAddress: getClientIP({ request } as any),
          userAgent: request.headers.get('user-agent'),
        }
      )

      return {
        accessToken,
        refreshToken: newRefreshToken,
        tokenType: 'Bearer',
        expiresIn: 15 * 60,
        refreshExpiresIn: 7 * 24 * 60 * 60,
        user: result.user,
      }
    },
    { body: refreshBodySchema }
  )

  // ---------- POST /auth/logout ----------
  .post(
    '/logout',
    async ({ user, request, body }) => {
      const auth = request.headers.get('authorization')
      const accessToken = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : undefined
      return authService.logout({
        userId: user!.sub,
        refreshToken: (body as any)?.refreshToken,
        accessToken,
      })
    },
    {
      body: t.Optional(
        t.Object({
          refreshToken: t.Optional(t.String()),
        })
      ),
    }
  )

  // ---------- POST /auth/logout-all ----------
  .post(
    '/logout-all',
    async ({ user, request }) => {
      const auth = request.headers.get('authorization')
      const accessToken = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : undefined
      return authService.logoutAll({ userId: user!.sub, accessToken })
    }
  )

  // ---------- GET /auth/me (protected) ----------
  .group('/me', (app) =>
    app
      .use(requireAuth)
      .get('/', async ({ user }) => {
        const profile = await authService.getProfile(user!.sub)
        return { user: profile }
      })
      .patch(
        '/',
        async ({ body, user }) => {
          const updated = await authService.updateProfile(user!.sub, body)
          return { user: updated }
        },
        { body: updateProfileBodySchema }
      )
      .patch(
        '/password',
        async ({ body, user }) => {
          return authService.changePassword(user!.sub, body)
        },
        { body: changePasswordBodySchema }
      )
  )