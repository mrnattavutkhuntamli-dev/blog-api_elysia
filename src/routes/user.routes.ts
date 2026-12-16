import { Elysia, t } from 'elysia'
import { requireAuth } from '../plugins/auth'
import { auditService } from '../services/audit.service'

export const userRoutes = new Elysia({ prefix: '/users' })
  .use(requireAuth)

  // ---------- GET /users/me/logs ----------
  .get(
    '/me/logs',
    async ({ user, query }) => {
      return auditService.list({
        page: Number(query.page) || 1,
        limit: Number(query.limit) || 20,
        userId: user!.sub,   // ★ filter เฉพาะ log ของตัวเอง
        action: query.action,
        resourceType: query.resourceType,
        q: query.q,
        from: query.from ? new Date(query.from) : undefined,
        to: query.to ? new Date(query.to) : undefined,
      })
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        action: t.Optional(t.String()),
        resourceType: t.Optional(t.String()),
        q: t.Optional(t.String()),
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
      }),
    }
  )