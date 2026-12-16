import { Elysia } from 'elysia'
import { jwt } from '@elysiajs/jwt'
import { createHash } from 'crypto'
import { tokenBlacklistRepository } from '../repositories/token-blacklist.repository'

export type AuthUser = {
  sub: string
  email: string
  role: 'reader' | 'author' | 'admin'
  name: string
  iat?: number
  exp?: number
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export const authPlugin = new Elysia({ name: 'auth' })
  .use(
    jwt({
      name: 'jwt',
      secret: process.env.JWT_SECRET!,
      exp: '15m',   // ★ access token อายุสั้นลง (15 นาที)
    })
  )
  .derive(
    { as: 'scoped' },
    async ({ jwt, headers, request }): Promise<{ user: AuthUser | null }> => {
      const authorization = headers['authorization']
      const token = authorization?.startsWith('Bearer ')
        ? authorization.slice(7).trim()
        : undefined

      if (!token) return { user: null }

      try {
        // ★ ตรวจ blacklist ก่อน
        const hash = hashToken(token)
        const blocked = await tokenBlacklistRepository.isBlacklisted(hash)
        if (blocked) return { user: null }

        const payload = await jwt.verify(token)
        if (!payload) return { user: null }
        return { user: payload as AuthUser }
      } catch {
        return { user: null }
      }
    }
  )

export const requireAuth = new Elysia({ name: 'require-auth' })
  .use(authPlugin)
  .resolve({ as: 'scoped' }, ({ user, status }) => {
    if (!user) {
      return status(401, { error: 'Unauthorized', code: 'UNAUTHORIZED' })
    }
    return { user }
  })