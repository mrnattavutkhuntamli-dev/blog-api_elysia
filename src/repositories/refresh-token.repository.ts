import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm'
import { db } from '../db'
import { refreshTokens } from '../db/schema'

export const refreshTokenRepository = {
  /** สร้าง refresh token ใหม่ (เก็บ hash) */
  async create(data: {
    userId: string
    tokenHash: string
    expiresAt: Date
    ipAddress?: string | null
    userAgent?: string | null
  }) {
    const [row] = await db
      .insert(refreshTokens)
      .values({
        userId: data.userId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        ipAddress: data.ipAddress ?? null,
        userAgent: data.userAgent ?? null,
      })
      .returning()

    if (!row) {
      throw new Error('Failed to create refresh token')
    }
    return row
  },

  /** หา refresh token ที่ยังใช้ได้ (ไม่ revoked + ไม่หมดอายุ) */
  async findValid(tokenHash: string) {
    const [row] = await db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, new Date())
        )
      )
      .limit(1)
    return row ?? null
  },

  /** revoke token (พร้อมระบุ replacedBy ถ้า rotate) */
  async revoke(id: string, replacedBy?: string) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date(), replacedBy: replacedBy ?? null })
      .where(eq(refreshTokens.id, id))
  },

  /** revoke ทุก token ของ user (logout-all) */
  async revokeAllForUser(userId: string) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)))
  },

  /** ลบ tokens ที่หมดอายุแล้ว (cleanup cron) */
  async deleteExpired() {
    await db.delete(refreshTokens).where(lt(refreshTokens.expiresAt, new Date()))
  },

  /** นับ tokens ที่ยังใช้ได้ของ user (สำหรับ debug) */
  async countActiveForUser(userId: string) {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.userId, userId),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, new Date())
        )
      )
    return row?.count ?? 0
  },
}