import { AppError } from '../plugins/error-handler'
import type { RegisterBody, LoginBody } from '../schemas/auth.schema'
import { userRepository, type SafeUser } from '../repositories/user.repository'

export class AuthError extends AppError {
  constructor(
    code: 'EMAIL_TAKEN' | 'INVALID_CREDENTIALS' | 'USER_NOT_FOUND',
    message: string
  ) {
    const statusMap = {
      EMAIL_TAKEN: 409,
      INVALID_CREDENTIALS: 401,
      USER_NOT_FOUND: 404,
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

export const authService = {
  async register(input: RegisterBody): Promise<SafeUser> {
    const email = input.email.toLowerCase()

    const existing = await userRepository.findIdByEmail(email)
    if (existing) {
      throw new AuthError('EMAIL_TAKEN', 'Email already exists')
    }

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
    if (!user) {
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid credentials')
    }

    const ok = await Bun.password.verify(input.password, user.passwordHash)
    if (!ok) {
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid credentials')
    }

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

  async getProfile(userId: string): Promise<SafeUser> {
    const row = await userRepository.findSafeById(userId)
    if (!row) {
      throw new AuthError('USER_NOT_FOUND', 'User not found')
    }
    return row
  },
}