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

export const refreshBodySchema = t.Object({
  refreshToken: t.String({ minLength: 1 }),
})

export const updateProfileBodySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
  avatarUrl: t.Optional(t.Nullable(t.String({ maxLength: 500 }))),
})

export const changePasswordBodySchema = t.Object({
  currentPassword: t.String({ minLength: 1 }),
  newPassword: t.String({ minLength: 8, maxLength: 72 }),
})

export type RegisterBody = {
  email: string
  password: string
  name: string
}

export type LoginBody = {
  email: string
  password: string
}

export type RefreshBody = {
  refreshToken: string
}

export type UpdateProfileBody = {
  name?: string
  avatarUrl?: string | null
}

export type ChangePasswordBody = {
  currentPassword: string
  newPassword: string
}