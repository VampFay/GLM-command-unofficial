import { defineConfig } from 'drizzle-kit';

const url = process.env.DATABASE_URL ?? 'postgres://glm:glm@localhost:5432/glm_command';

export default defineConfig({
  schema: './src/db/schema/*.ts',
  out: './db/migrations',
  dialect: 'postgresql',
  dbCredentials: { url },
  verbose: true,
  strict: true,
});
