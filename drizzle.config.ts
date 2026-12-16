import { defineConfig } from 'drizzle-kit'

const databaseUrl = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error('Missing DATABASE_URL or DATABASE_URL_DIRECT')
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: databaseUrl,
  },
  verbose: true,
  strict: true,
})