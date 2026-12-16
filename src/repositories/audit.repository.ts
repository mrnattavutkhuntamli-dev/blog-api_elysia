import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm'
import { db } from '../db'
import { auditLogs, users } from '../db/schema'

export type AuditLogRow = {
  id: string
  userId: string | null
  userName: string | null
  action: string
  resourceType: string
  resourceId: string | null
  metadata: Record<string, unknown> | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: Date
}

export const auditRepository = {
  async create(data: {
    userId?: string | null
    action: string
    resourceType: string
    resourceId?: string | null
    metadata?: Record<string, unknown>
    ipAddress?: string | null
    userAgent?: string | null
  }) {
    const [row] = await db
      .insert(auditLogs)
      .values({
        userId: data.userId ?? null,
        action: data.action,
        resourceType: data.resourceType,
        resourceId: data.resourceId ?? null,
        metadata: data.metadata,
        ipAddress: data.ipAddress ?? null,
        userAgent: data.userAgent ?? null,
      })
      .returning()
    return row
  },

  async list(params: {
    limit: number
    offset: number
    userId?: string
    action?: string
    resourceType?: string
    q?: string
    from?: Date
    to?: Date
  }): Promise<AuditLogRow[]> {
    const conditions: any[] = []

    if (params.userId) conditions.push(eq(auditLogs.userId, params.userId))
    if (params.action) conditions.push(eq(auditLogs.action, params.action))
    if (params.resourceType) conditions.push(eq(auditLogs.resourceType, params.resourceType))
    if (params.from) conditions.push(gte(auditLogs.createdAt, params.from))
    if (params.to) conditions.push(lte(auditLogs.createdAt, params.to))
    if (params.q) {
      const like = `%${params.q}%`
      conditions.push(
        or(ilike(auditLogs.action, like), ilike(auditLogs.resourceType, like))
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    return db
      .select({
        id: auditLogs.id,
        userId: auditLogs.userId,
        userName: users.name,
        action: auditLogs.action,
        resourceType: auditLogs.resourceType,
        resourceId: auditLogs.resourceId,
        metadata: auditLogs.metadata,
        ipAddress: auditLogs.ipAddress,
        userAgent: auditLogs.userAgent,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(params.limit)
      .offset(params.offset)
  },

  async count(params: {
    userId?: string
    action?: string
    resourceType?: string
    q?: string
    from?: Date
    to?: Date
  }): Promise<number> {
    const conditions: any[] = []
    if (params.userId) conditions.push(eq(auditLogs.userId, params.userId))
    if (params.action) conditions.push(eq(auditLogs.action, params.action))
    if (params.resourceType) conditions.push(eq(auditLogs.resourceType, params.resourceType))
    if (params.from) conditions.push(gte(auditLogs.createdAt, params.from))
    if (params.to) conditions.push(lte(auditLogs.createdAt, params.to))
    if (params.q) {
      const like = `%${params.q}%`
      conditions.push(
        or(ilike(auditLogs.action, like), ilike(auditLogs.resourceType, like))
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(where)

    return row?.count ?? 0
  },
}