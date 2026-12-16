import { and, desc, eq, ilike, or, sql } from 'drizzle-orm'
import { db } from '../db'
import { users } from '../db/schema'

export type SafeUser = {
  id: string
  email: string
  name: string
  role: 'reader' | 'author' | 'admin'
  status: 'active' | 'banned' | 'deleted'
  avatarUrl: string | null
  createdAt: Date
}

export const userRepository = {
  findByEmail(email: string) {
    return db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
      .then((rows) => rows[0] ?? null)
  },

  findSafeById(id: string) {
    return db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        status: users.status,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1)
      .then((rows) => rows[0] ?? null)
  },

  findIdByEmail(email: string) {
    return db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
      .then((rows) => rows[0] ?? null)
  },

  async create(data: {
    email: string
    passwordHash: string
    name: string
    role?: 'reader' | 'author' | 'admin'
  }): Promise<SafeUser> {
    const [row] = await db
      .insert(users)
      .values({
        email: data.email,
        passwordHash: data.passwordHash,
        name: data.name,
        role: data.role ?? 'reader',
      })
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        status: users.status,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
      })

    if (!row) {
      throw new Error('Failed to create user')
    }
    return row
  },

  async listAll(params: {
    limit: number
    offset: number
    role?: 'reader' | 'author' | 'admin'
    status?: 'active' | 'banned' | 'deleted'
    q?: string
  }): Promise<SafeUser[]> {
    const conditions: any[] = []
    if (params.role) conditions.push(eq(users.role, params.role))
    if (params.status) conditions.push(eq(users.status, params.status))
    if (params.q) {
      const like = `%${params.q}%`
      conditions.push(or(ilike(users.email, like), ilike(users.name, like)))
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    return db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        status: users.status,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(params.limit)
      .offset(params.offset)
  },

  async countAll(params: {
    role?: 'reader' | 'author' | 'admin'
    status?: 'active' | 'banned' | 'deleted'
    q?: string
  }): Promise<number> {
    const conditions: any[] = []
    if (params.role) conditions.push(eq(users.role, params.role))
    if (params.status) conditions.push(eq(users.status, params.status))
    if (params.q) {
      const like = `%${params.q}%`
      conditions.push(or(ilike(users.email, like), ilike(users.name, like)))
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(where)
    return row?.count ?? 0
  },

  async update(
    id: string,
    data: {
      name?: string
      role?: 'reader' | 'author' | 'admin'
      status?: 'active' | 'banned' | 'deleted'
      avatarUrl?: string | null
    }
  ): Promise<SafeUser | null> {
    const [row] = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        status: users.status,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
      })
    return row ?? null
  },

  async softDelete(id: string): Promise<SafeUser | null> {
    const [row] = await db
      .update(users)
      .set({ status: 'deleted', updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        status: users.status,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
      })
    return row ?? null
  },

  async updatePassword(id: string, passwordHash: string) {
    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, id))
  },
}