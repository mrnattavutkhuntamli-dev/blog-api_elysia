import { Elysia } from 'elysia'
import { authPlugin, type AuthUser } from './auth'
import { AppError } from './error-handler'


export function requireRole(...allowed: AuthUser['role'][]) {
  return new Elysia({ name: `require-role-${allowed.join('-')}` })
    .use(authPlugin)
    .resolve({ as: 'scoped' }, ({ user }) => {
     if (!user) {
        throw new AppError('UNAUTHORIZED', 401, 'Unauthorized')
      }
      if (!allowed.includes(user.role)) {
        throw new AppError('FORBIDDEN', 403, 'Forbidden')
      }
      return { user }
    })
    .onError({ as: 'global' }, ({ error, status }) => {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        return status(401, { error: 'Unauthorized', code: 'UNAUTHORIZED' })
      }
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        return status(403, { error: 'Forbidden', code: 'FORBIDDEN' })
      }
    })
}