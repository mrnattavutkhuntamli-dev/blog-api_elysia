import { randomBytes } from 'crypto'
import { AppError } from '../plugins/error-handler'
import { hashToken } from '../plugins/auth'
import type {
  RegisterBody,
  LoginBody,
  RefreshBody,
  UpdateProfileBody,
  ChangePasswordBody,
} from '../schemas/auth.schema'
import { userRepository, type SafeUser } from '../repositories/user.repository'
import { refreshTokenRepository } from '../repositories/refresh-token.repository'
import { tokenBlacklistRepository } from '../repositories/token-blacklist.repository'

const ACCESS_TOKEN_EXPIRES_IN = 15 * 60           // 15 นาที
const REFRESH_TOKEN_EXPIRES_IN = 7 * 24 * 60 * 60 // 7 วัน

export class AuthError extends AppError {
  constructor(
    code:
      | 'EMAIL_TAKEN'
      | 'INVALID_CREDENTIALS'
      | 'USER_NOT_FOUND'
      | 'INVALID_REFRESH_TOKEN'
      | 'INVALID_PASSWORD',
    message: string
  ) {
    const statusMap = {
      EMAIL_TAKEN: 409,
      INVALID_CREDENTIALS: 401,
      USER_NOT_FOUND: 404,
      INVALID_REFRESH_TOKEN: 401,
      INVALID_PASSWORD: 401,
    } as const
    super(code, statusMap[code], message)
  }
}

export type LoginResult = {
  user: SafeUser
  payloadForJwt: {
    sub: string
    email: string
    name: string
    role: SafeUser['role']
  }
}

export type RefreshResult = {
  user: SafeUser
  payloadForJwt: {
    sub: string
    email: string
    name: string
    role: SafeUser['role']
  }
}

export const authService = {
  async register(input: RegisterBody): Promise<SafeUser> {
    const email = input.email.toLowerCase()
    const existing = await userRepository.findIdByEmail(email)
    if (existing) throw new AuthError('EMAIL_TAKEN', 'Email already exists')

    const passwordHash = await Bun.password.hash(input.password, {
      algorithm: 'bcrypt',
      cost: 10,
    })

    return userRepository.create({
      email,
      passwordHash,
      name: input.name.trim(),
    })
  },

  async login(input: LoginBody): Promise<LoginResult> {
    const email = input.email.toLowerCase()
    const user = await userRepository.findByEmail(email)
    if (!user) throw new AuthError('INVALID_CREDENTIALS', 'Invalid credentials')

    const ok = await Bun.password.verify(input.password, user.passwordHash)
    if (!ok) throw new AuthError('INVALID_CREDENTIALS', 'Invalid credentials')

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
      },
      payloadForJwt: {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    }
  },

  async issueRefreshToken(data: {
    userId: string
    ipAddress?: string | null
    userAgent?: string | null
  }): Promise<string> {
    const raw = randomBytes(48).toString('hex')
    const tokenHash = hashToken(raw)
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRES_IN * 1000)

    await refreshTokenRepository.create({
      userId: data.userId,
      tokenHash,
      expiresAt,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
    })

    return raw
  },

  async refresh(input: RefreshBody): Promise<RefreshResult> {
    const tokenHash = hashToken(input.refreshToken)
    const stored = await refreshTokenRepository.findValid(tokenHash)
    if (!stored) {
      throw new AuthError('INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token')
    }

    const user = await userRepository.findSafeById(stored.userId)
    if (!user) {
      throw new AuthError('USER_NOT_FOUND', 'User not found')
    }

    if (user.status !== 'active') {
      throw new AuthError('INVALID_CREDENTIALS', 'Account is not active')
    }

    return {
      user,
      payloadForJwt: {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    }
  },

  async rotateRefreshToken(oldRaw: string, data: {
    ipAddress?: string | null
    userAgent?: string | null
  }): Promise<string> {
    const oldHash = hashToken(oldRaw)
    const stored = await refreshTokenRepository.findValid(oldHash)
    if (!stored) {
      throw new AuthError('INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token')
    }

    const newRaw = randomBytes(48).toString('hex')
    const newHash = hashToken(newRaw)
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRES_IN * 1000)

    // ★ สร้างใหม่ — TypeScript รู้แน่นอนว่า created มีค่า (ไม่ undefined)
    const created = await refreshTokenRepository.create({
      userId: stored.userId,
      tokenHash: newHash,
      expiresAt,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
    })

    // ★ revoke เก่า (ใช้ created.id ได้เลย)
    await refreshTokenRepository.revoke(stored.id, created.id)

    return newRaw
  },

  async logout(data: {
    userId: string
    refreshToken?: string
    accessToken?: string
  }) {
    if (data.refreshToken) {
      const hash = hashToken(data.refreshToken)
      const stored = await refreshTokenRepository.findValid(hash)
      if (stored) {
        await refreshTokenRepository.revoke(stored.id)
      }
    }

    if (data.accessToken) {
      const hash = hashToken(data.accessToken)
      const expiresAt = new Date(Date.now() + ACCESS_TOKEN_EXPIRES_IN * 1000)
      await tokenBlacklistRepository.add({
        tokenHash: hash,
        userId: data.userId,
        expiresAt,
        reason: 'logout',
      })
    }

    return { loggedOut: true }
  },

  async logoutAll(data: { userId: string; accessToken?: string }) {
    await refreshTokenRepository.revokeAllForUser(data.userId)

    if (data.accessToken) {
      const hash = hashToken(data.accessToken)
      const expiresAt = new Date(Date.now() + ACCESS_TOKEN_EXPIRES_IN * 1000)
      await tokenBlacklistRepository.add({
        tokenHash: hash,
        userId: data.userId,
        expiresAt,
        reason: 'logout-all',
      })
    }

    return { loggedOutAll: true }
  },

  async updateProfile(userId: string, input: UpdateProfileBody): Promise<SafeUser> {
    const user = await userRepository.findSafeById(userId)
    if (!user) throw new AuthError('USER_NOT_FOUND', 'User not found')

    const updated = await userRepository.update(userId, {
      name: input.name,
      avatarUrl: input.avatarUrl,
    })
    if (!updated) throw new AuthError('USER_NOT_FOUND', 'User not found')
    return updated
  },

  async changePassword(userId: string, input: ChangePasswordBody) {
    const userSafe = await userRepository.findSafeById(userId)
    if (!userSafe) throw new AuthError('USER_NOT_FOUND', 'User not found')

    const user = await userRepository.findByEmail(userSafe.email)
    if (!user) throw new AuthError('USER_NOT_FOUND', 'User not found')

    const ok = await Bun.password.verify(input.currentPassword, user.passwordHash)
    if (!ok) throw new AuthError('INVALID_PASSWORD', 'Current password is incorrect')

    const newHash = await Bun.password.hash(input.newPassword, {
      algorithm: 'bcrypt',
      cost: 10,
    })

    await userRepository.updatePassword(userId, newHash)
    await refreshTokenRepository.revokeAllForUser(userId)

    return { passwordChanged: true }
  },

  async getProfile(userId: string): Promise<SafeUser> {
    const row = await userRepository.findSafeById(userId)
    if (!row) throw new AuthError('USER_NOT_FOUND', 'User not found')
    return row
  },
}