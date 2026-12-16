import type { LLMConfig, LLMProvider, LLMSettings } from "@/ai/providers/llmProvider"

/**
 * AI providers are configured only through environment variables on the server.
 * Never import this file from a client component or pass its result to one: it contains API keys.
 */

const DEFAULT_PROVIDER_ORDER = "openai,google,mistral,openai_compatible"

type Env = Record<string, string | undefined>

function readProvider(provider: string, env: Env): Omit<LLMConfig, "maxConcurrency"> | null {
  switch (provider) {
    case "openai":
      return { provider, apiKey: env.OPENAI_API_KEY || "", model: env.OPENAI_MODEL_NAME || "gpt-4o-mini" }
    case "google":
      return { provider, apiKey: env.GOOGLE_API_KEY || "", model: env.GOOGLE_MODEL_NAME || "gemini-2.5-flash" }
    case "mistral":
      return { provider, apiKey: env.MISTRAL_API_KEY || "", model: env.MISTRAL_MODEL_NAME || "mistral-medium-latest" }
    case "openai_compatible":
      return {
        provider,
        apiKey: env.OPENAI_COMPATIBLE_API_KEY || "",
        model: env.OPENAI_COMPATIBLE_MODEL_NAME || "",
        baseUrl: env.OPENAI_COMPATIBLE_BASE_URL || "",
      }
    default:
      return null
  }
}

// Local servers usually need no key, only an address and a model
const isConfigured = (config: Omit<LLMConfig, "maxConcurrency">) =>
  config.provider === ("openai_compatible" satisfies LLMProvider)
    ? Boolean(config.baseUrl && config.model)
    : Boolean(config.apiKey)

/** Returns the configured providers in the order they should be tried. */
export function getLLMSettings(env: Env = process.env): LLMSettings {
  const maxConcurrency = Math.max(1, Math.floor(Number(env.LLM_MAX_CONCURRENCY)) || 1)

  const providers = (env.LLM_PROVIDERS || DEFAULT_PROVIDER_ORDER)
    .split(",")
    .map((provider) => readProvider(provider.trim(), env))
    .filter((config) => config !== null)
    .filter(isConfigured)
    .map((config) => ({ ...config, maxConcurrency }))

  return { providers }
}

export const isLLMConfigured = () => getLLMSettings().providers.length > 0

/** Max analyses at the same time. Falls back to 1 (one by one). */
export const getAnalyzeConcurrency = () => getLLMSettings().providers[0]?.maxConcurrency ?? 1
