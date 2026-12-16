import { Elysia } from 'elysia'
import { jwt } from '@elysiajs/jwt'

export type AuthUser = {
  sub: string
  email: string
  role: 'reader' | 'author' | 'admin'
  name: string
  iat?: number
  exp?: number
}

export const authPlugin = new Elysia({ name: 'auth' })
  .use(
    jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET!,
      exp: '7d',
    })
  )
  .derive(
    { as: 'scoped' },
    async ({ jwt, headers }): Promise<{ user: AuthUser | null }> => {
      const authorization = headers['authorization']
      const token = authorization?.startsWith('Bearer ')
        ? authorization.slice(7).trim()
        : undefined

      if (!token) return { user: null }

      try {
        const payload = await jwt.verify(token)
        if (!payload) return { user: null }
        return { user: payload as AuthUser }
      } catch {
        return { user: null }
      }
    }
  )

/**
 * requireAuth — return 401 ตรงๆ ผ่าน onBeforeHandle (ไม่ throw)
 * ทำงานแน่นอนทุก Elysia version
 */
export const requireAuth = new Elysia({ name: 'require-auth' })
  .use(authPlugin)
  .onBeforeHandle({ as: 'scoped' }, ({ user, status }) => {
    if (!user) {
      return status(401, { error: 'Unauthorized', code: 'UNAUTHORIZED' })
    }
  })