import { AppError } from '../plugins/error-handler'
import { userRepository } from '../repositories/user.repository'

export class UserError extends AppError {
  constructor(
    code: 'USER_NOT_FOUND' | 'INVALID_ROLE' | 'CANNOT_MODIFY_SELF',
    message: string
  ) {
    const statusMap = {
      USER_NOT_FOUND: 404,
      INVALID_ROLE: 400,
      CANNOT_MODIFY_SELF: 403,
    } as const
    super(code, statusMap[code], message)
  }
}

export const userService = {
  async list(params: {
    page?: number
    limit?: number
    role?: 'reader' | 'author' | 'admin'
    status?: 'active' | 'banned' | 'deleted'
    q?: string
  }) {
    const page = Math.max(1, params.page ?? 1)
    const limit = Math.min(100, Math.max(1, params.limit ?? 20))
    const offset = (page - 1) * limit

    const [items, total] = await Promise.all([
      userRepository.listAll({ ...params, limit, offset }),
      userRepository.countAll(params),
    ])

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  },

  async update(
    id: string,
    adminId: string,
    data: {
      name?: string
      role?: 'reader' | 'author' | 'admin'
      status?: 'active' | 'banned' | 'deleted'
    }
  ) {
    if (id === adminId) {
      throw new UserError('CANNOT_MODIFY_SELF', 'Cannot modify your own role/status')
    }

    const existing = await userRepository.findSafeById(id)
    if (!existing) {
      throw new UserError('USER_NOT_FOUND', 'User not found')
    }

    return userRepository.update(id, data)
  },

  async delete(id: string, adminId: string) {
    if (id === adminId) {
      throw new UserError('CANNOT_MODIFY_SELF', 'Cannot delete your own account')
    }

    const existing = await userRepository.findSafeById(id)
    if (!existing) {
      throw new UserError('USER_NOT_FOUND', 'User not found')
    }

    return userRepository.softDelete(id)
  },
}