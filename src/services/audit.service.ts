import { auditRepository } from '../repositories/audit.repository'

export const auditService = {
  async log(data: {
    userId?: string | null
    action: string
    resourceType: string
    resourceId?: string | null
    metadata?: Record<string, unknown>
    ipAddress?: string | null
    userAgent?: string | null
  }) {
    try {
      await auditRepository.create(data)
    } catch (err) {
      console.error('[auditService.log] failed:', err)
    }
  },

  async list(params: {
    page?: number
    limit?: number
    userId?: string
    action?: string
    resourceType?: string
    q?: string
    from?: Date
    to?: Date
  }) {
    const page = Math.max(1, params.page ?? 1)
    const limit = Math.min(100, Math.max(1, params.limit ?? 20))
    const offset = (page - 1) * limit

    const [items, total] = await Promise.all([
      auditRepository.list({ ...params, limit, offset }),
      auditRepository.count(params),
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
}