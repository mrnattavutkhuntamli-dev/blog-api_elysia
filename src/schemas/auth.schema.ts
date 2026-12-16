import { t } from 'elysia'

export const registerBodySchema = t.Object({
  email: t.String({ format: 'email', minLength: 5, maxLength: 255 }),
  password: t.String({ minLength: 8, maxLength: 72 }),
  name: t.String({ minLength: 1, maxLength: 100 }),
})

export const loginBodySchema = t.Object({
  email: t.String({ format: 'email' }),
  password: t.String({ minLength: 1 }),
})

// Manual types
export type RegisterBody = {
  email: string
  password: string
  name: string
}

export type LoginBody = {
  email: string
  password: string
}