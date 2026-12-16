import { eq, lt } from 'drizzle-orm'
import { db } from '../db'
import { tokenBlacklist } from '../db/schema'

export const tokenBlacklistRepository = {
  /** เพิ่ม token เข้า blacklist */
  async add(data: {
    tokenHash: string
    userId?: string | null
    expiresAt: Date
    reason: string
  }) {
    await db
      .insert(tokenBlacklist)
      .values({
        tokenHash: data.tokenHash,
        userId: data.userId ?? null,
        expiresAt: data.expiresAt,
        reason: data.reason,
      })
      .onConflictDoNothing()
  },

  /** เช็คว่า token อยู่ใน blacklist ไหม */
  async isBlacklisted(tokenHash: string): Promise<boolean> {
    const [row] = await db
      .select({ id: tokenBlacklist.id })
      .from(tokenBlacklist)
      .where(eq(tokenBlacklist.tokenHash, tokenHash))
      .limit(1)
    return !!row
  },

  /** cleanup expired entries */
  async deleteExpired() {
    await db.delete(tokenBlacklist).where(lt(tokenBlacklist.expiresAt, new Date()))
  },
}