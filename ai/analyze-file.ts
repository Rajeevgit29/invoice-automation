import { ActionState } from "@/lib/actions"
import { getCategories } from "@/models/categories"
import { DEFAULT_PROMPT_ANALYSE_NEW_FILE } from "@/models/defaults"
import { getFields } from "@/models/fields"
import { getProjects } from "@/models/projects"
import { getSettings } from "@/models/settings"
import { updateUser } from "@/models/users"
import { File, User } from "@/prisma/client"
import { AnalysisResult, analyzeTransaction } from "./analyze"
import { loadAttachmentsForAI } from "./attachments"
import { buildLLMPrompt } from "./prompt"
import { fieldsToJsonSchema } from "./schema"

/** Reads one file with the AI. Used by the review page and by the background worker. */
export async function analyzeFile(user: User, file: File): Promise<ActionState<AnalysisResult>> {
  const attachments = await loadAttachmentsForAI(user, file)

  const settings = await getSettings(user.id)
  const fields = await getFields(user.id)
  const categories = await getCategories(user.id)
  const projects = await getProjects(user.id)

  const prompt = buildLLMPrompt(
    settings.prompt_analyse_new_file || DEFAULT_PROMPT_ANALYSE_NEW_FILE,
    fields,
    categories,
    projects
  )

  const results = await analyzeTransaction(prompt, fieldsToJsonSchema(fields), attachments, file.id, user.id)

  if (results.data?.tokensUsed && results.data.tokensUsed > 0) {
    await updateUser(user.id, { aiBalance: { decrement: 1 } })
  }

  return results
}

export const isRateLimited = (result: ActionState<unknown>) =>
  !result.success && /\(HTTP 429\)/.test(result.error || "")
