import { describe, expect, it } from "vitest"
import { getLLMSettings } from "./llm-config"

const names = (env: Record<string, string>) => getLLMSettings(env).providers.map((p) => p.provider)

describe("getLLMSettings", () => {
  it("returns nothing when no key is set", () => {
    expect(names({})).toEqual([])
    expect(names({ OPENAI_API_KEY: "", GOOGLE_MODEL_NAME: "gemini-2.5-flash" })).toEqual([])
  })

  it("reads the key and uses the default model", () => {
    expect(getLLMSettings({ GOOGLE_API_KEY: "test-key" }).providers).toEqual([
      { provider: "google", apiKey: "test-key", model: "gemini-2.5-flash", maxConcurrency: 1 },
    ])
  })

  it("tries providers in the configured order and ignores unknown ones", () => {
    const keys = { OPENAI_API_KEY: "a", GOOGLE_API_KEY: "b", MISTRAL_API_KEY: "c" }
    expect(names(keys)).toEqual(["openai", "google", "mistral"])
    expect(names({ ...keys, LLM_PROVIDERS: "mistral, unknown, google" })).toEqual(["mistral", "google"])
  })

  it("needs an address and a model, but no key, for a local server", () => {
    expect(names({ OPENAI_COMPATIBLE_BASE_URL: "http://localhost:11434/v1" })).toEqual([])
    expect(
      names({ OPENAI_COMPATIBLE_BASE_URL: "http://localhost:11434/v1", OPENAI_COMPATIBLE_MODEL_NAME: "llava" })
    ).toEqual(["openai_compatible"])
  })

  it.each([
    ["4", 4],
    ["2.9", 2],
    ["0", 1],
    ["-3", 1],
    ["abc", 1],
  ])("reads a concurrency of %s as %i", (value, expected) => {
    const { providers } = getLLMSettings({ OPENAI_API_KEY: "a", LLM_MAX_CONCURRENCY: value })
    expect(providers[0].maxConcurrency).toBe(expected)
  })
})
