"use server"

import { ActionState } from "@/lib/actions"
import { isLLMConfigured, getLLMSettings } from "@/lib/llm-config"
import { updateFile } from "@/models/files"
import { AnalyzeAttachment } from "./attachments"
import { requestLLM } from "./providers/llmProvider"

export type AnalysisResult = {
  output: Record<string, string>
  tokensUsed: number
}

export async function analyzeTransaction(
  prompt: string,
  schema: Record<string, unknown>,
  attachments: AnalyzeAttachment[],
  fileId: string,
  userId: string
): Promise<ActionState<AnalysisResult>> {
  if (!isLLMConfigured()) {
    console.error("No AI provider is configured. Set an API key in .env and restart the server.")
    return { success: false, error: "Automatic reading isn't available right now. You can enter the details by hand." }
  }

  try {
    const response = await requestLLM(getLLMSettings(), {
      prompt,
      schema,
      attachments,
    })

    if (response.error) {
      throw new Error(response.error)
    }

    const result = response.output
    const tokensUsed = response.tokensUsed || 0

    console.log("LLM response:", result)
    console.log("LLM tokens used:", tokensUsed)

    await updateFile(fileId, userId, { cachedParseResult: result })

    return {
      success: true,
      data: {
        output: result,
        tokensUsed: tokensUsed,
      },
    }
  } catch (error) {
    // Provider errors can contain part of the API key, so the full message stays in the server log
    console.error("AI Analysis error:", error)
    const isRateLimited = error instanceof Error && error.message.includes("(HTTP 429)")
    return {
      success: false,
      error: isRateLimited
        ? "Too many invoices at once (HTTP 429). Please try again in a minute."
        : "This file couldn't be read automatically. Try again, or enter the details by hand.",
    }
  }
}
