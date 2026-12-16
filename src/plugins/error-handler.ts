import { Elysia } from 'elysia'

export class AppError extends Error {
  constructor(
    public code: string,
    public statusCode: number,
    message: string
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export const errorHandler = new Elysia({ name: 'error-handler' })
  .onError({ as: 'global' }, ({ code, error, status, request }) => {
    // 1. Validation error จาก t.Object
    if (code === 'VALIDATION') {
      return status(422, {
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
      })
    }

    // 2. Route not found
    if (code === 'NOT_FOUND') {
      return status(404, {
        error: 'Route not found',
        code: 'NOT_FOUND',
        path: new URL(request.url).pathname,
      })
    }

    // 3. Business error (AppError subclass)
    if (error instanceof AppError) {
      return status(error.statusCode, {
        error: error.message,
        code: error.code,
      })
    }

    // 4. Unknown error
    console.error('[UNHANDLED ERROR]', {
      code,
      name: error instanceof Error ? error.name : 'unknown',
      message: error instanceof Error ? error.message : String(error),
      path: new URL(request.url).pathname,
    })

    return status(500, {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    })
  })