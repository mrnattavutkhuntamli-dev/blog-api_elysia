import { Elysia, t } from 'elysia'
import { requireRole } from '../plugins/require-role'
import { userService } from '../services/user.service'
import { auditService } from '../services/audit.service'
import { adminStatsService } from '../services/admin-stats.service'
import { db } from '../db'
import { comments, articles, users } from '../db/schema'
import { and, desc, eq, sql } from 'drizzle-orm'

export const adminRoutes = new Elysia({ prefix: '/admin' })
  .use(requireRole('admin'))

  // ---------- GET /admin/users ----------
  .get(
    '/users',
    async ({ query }) => {
      return userService.list({
        page: Number(query.page) || 1,
        limit: Number(query.limit) || 20,
        role: query.role as any,
        status: query.status as any,
        q: query.q,
      })
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        role: t.Optional(t.String()),
        status: t.Optional(t.String()),
        q: t.Optional(t.String()),
      }),
    }
  )

  // ---------- PATCH /admin/users/:id ----------
  .patch(
    '/users/:id',
    async ({ params, body, user, request }) => {
      const updated = await userService.update(params.id, user!.sub, {
        name: body.name,
        role: body.role as 'reader' | 'author' | 'admin' | undefined,
        status: body.status as 'active' | 'banned' | 'deleted' | undefined,
      })
      await auditService.log({
        userId: user!.sub,
        action: 'user.update',
        resourceType: 'user',
        resourceId: params.id,
        metadata: body,
        ipAddress: (request.headers.get('x-forwarded-for') ?? '').split(',')[0] || null,
        userAgent: request.headers.get('user-agent'),
      })
      return { user: updated }
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
        role: t.Optional(t.String()),
        status: t.Optional(t.String()),
      }),
    }
  )

  // ---------- DELETE /admin/users/:id ----------
  .delete(
    '/users/:id',
    async ({ params, user, request }) => {
      const deleted = await userService.delete(params.id, user!.sub)
      await auditService.log({
        userId: user!.sub,
        action: 'user.delete',
        resourceType: 'user',
        resourceId: params.id,
        ipAddress: (request.headers.get('x-forwarded-for') ?? '').split(',')[0] || null,
        userAgent: request.headers.get('user-agent'),
      })
      return { user: deleted }
    },
    { params: t.Object({ id: t.String({ format: 'uuid' }) }) }
  )

  // ---------- GET /admin/comments ----------
  .get(
    '/comments',
    async ({ query }) => {
      const page = Math.max(1, Number(query.page) || 1)
      const limit = Math.min(100, Math.max(1, Number(query.limit) || 20))
      const offset = (page - 1) * limit

      const conditions: any[] = []
      if (query.hidden === 'true') conditions.push(eq(comments.isHidden, true))
      if (query.hidden === 'false') conditions.push(eq(comments.isHidden, false))
      if (query.userId) conditions.push(eq(comments.userId, query.userId as string))

      const where = conditions.length > 0 ? and(...conditions) : undefined

      const items = await db
        .select({
          id: comments.id,
          articleId: comments.articleId,
          articleSlug: articles.slug,
          articleTitle: articles.title,
          userId: comments.userId,
          userName: users.name,
          parentId: comments.parentId,
          content: comments.content,
          isHidden: comments.isHidden,
          createdAt: comments.createdAt,
        })
        .from(comments)
        .leftJoin(articles, eq(comments.articleId, articles.id))
        .leftJoin(users, eq(comments.userId, users.id))
        .where(where)
        .orderBy(desc(comments.createdAt))
        .limit(limit)
        .offset(offset)

      const [totalRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(comments)
        .where(where)

      return {
        data: items,
        pagination: {
          page,
          limit,
          total: totalRow?.count ?? 0,
          totalPages: Math.ceil((totalRow?.count ?? 0) / limit),
        },
      }
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        hidden: t.Optional(t.String()),
        userId: t.Optional(t.String()),
        articleSlug: t.Optional(t.String()),
        q: t.Optional(t.String()),
        sort: t.Optional(t.String()),
      }),
    }
  )

  // ---------- GET /admin/stats ----------
  .get(
    '/stats',
    async ({ query }) => {
      const range = (query.range ?? '7d') as '7d' | '30d' | '90d' | 'all'
      return adminStatsService.overview(range)
    },
    {
      query: t.Object({ range: t.Optional(t.String()) }),
    }
  )

  // ---------- GET /admin/logs ----------
  .get(
    '/logs',
    async ({ query }) => {
      return auditService.list({
        page: Number(query.page) || 1,
        limit: Number(query.limit) || 20,
        userId: query.userId,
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
        userId: t.Optional(t.String()),
        action: t.Optional(t.String()),
        resourceType: t.Optional(t.String()),
        q: t.Optional(t.String()),
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
      }),
    }
  )