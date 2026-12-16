import { existsSync } from "node:fs"
import path from "node:path"
import { defineConfig } from "prisma/config"

// The Prisma CLI doesn't read .env by itself. Variables that are already set (Docker, CI) take priority.
if (existsSync(".env")) process.loadEnvFile(".env")

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
  },
  datasource: {
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "postgresql://localhost:5432/taxhacker",
  },
})
