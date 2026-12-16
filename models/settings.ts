import { prisma } from "@/lib/db"
import { cache } from "react"

export type SettingsMap = Record<string, string>

/**
 * TaxHacker used to store these in the database and send them to the browser.
 * They now live in the server environment (see lib/llm-config.ts), so old rows are never read or written.
 */
const SERVER_ONLY_SETTINGS = new Set([
  "openai_api_key",
  "openai_model_name",
  "google_api_key",
  "google_model_name",
  "mistral_api_key",
  "mistral_model_name",
  "openai_compatible_api_key",
  "openai_compatible_model_name",
  "openai_compatible_base_url",
  "openai_max_concurrency",
  "google_max_concurrency",
  "mistral_max_concurrency",
  "openai_compatible_max_concurrency",
  "llm_providers",
])

export const getSettings = cache(async (userId: string): Promise<SettingsMap> => {
  const settings = await prisma.setting.findMany({
    where: { userId },
  })

  const map = settings.reduce((acc, setting) => {
    if (SERVER_ONLY_SETTINGS.has(setting.code)) return acc
    acc[setting.code] = setting.value || ""
    return acc
  }, {} as SettingsMap)

  return map
})

export const updateSettings = cache(async (userId: string, code: string, value: string | undefined) => {
  if (SERVER_ONLY_SETTINGS.has(code)) return null

  return await prisma.setting.upsert({
    where: { userId_code: { code, userId } },
    update: { value },
    create: {
      code,
      value,
      name: code,
      userId,
    },
  })
})
