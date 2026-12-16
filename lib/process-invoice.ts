import { analyzeFile, isRateLimited } from "@/ai/analyze-file"
import { transactionFormSchema } from "@/forms/transactions"
import { prisma } from "@/lib/db"
import { reviewInvoice } from "@/lib/invoice-review"
import { PROCESSING_STATUS, ProcessingStatus } from "@/lib/invoice-status"
import { isAiBalanceExhausted, isSubscriptionExpired } from "@/lib/plan-limits"
import { saveFileAsTransaction } from "@/lib/save-transaction"
import { getCategories } from "@/models/categories"
import { getFileById } from "@/models/files"
import { getProjects } from "@/models/projects"
import { getSettings, SettingsMap } from "@/models/settings"
import { findDuplicateTransaction } from "@/models/transactions"
import { getUserById } from "@/models/users"
import { InvoiceJob } from "./invoice-queue"

/** The AI provider asked us to slow down. The queue tries again later. */
export class RateLimitedError extends Error {}

export type ProcessOutcome = "saved" | "needs_review" | "failed" | "skipped"

const UNREADABLE = "This file couldn't be read automatically. Try again, or enter the details by hand."

/**
 * Moves a file to a new status, but only if it's still in one of the expected ones.
 * The check and the change are a single UPDATE, so a person and the worker can't both take the same file.
 */
export async function moveFile(
  { fileId, userId }: InvoiceJob,
  from: (ProcessingStatus | null)[],
  to: ProcessingStatus,
  note: string | null = null
): Promise<boolean> {
  const { count } = await prisma.file.updateMany({
    where: {
      id: fileId,
      userId,
      isReviewed: false,
      OR: from.map((processingStatus) => ({ processingStatus })),
    },
    data: { processingStatus: to, processingNote: note },
  })
  return count === 1
}

/** Turns the AI's answer into the same values the review form would submit. */
export function toFormValues(
  output: Record<string, unknown>,
  settings: SettingsMap,
  filename: string,
  knownCodes: { categories: string[]; projects: string[] }
): Record<string, unknown> {
  const answered = Object.fromEntries(
    Object.entries(output).filter(([, value]) => value !== null && value !== undefined && value !== "")
  )

  const values: Record<string, unknown> = {
    name: filename,
    type: settings.default_type,
    currencyCode: settings.default_currency,
    ...answered,
  }

  // The AI can invent a code, and the database would reject the whole invoice
  const pickCode = (value: unknown, fallback: string, codes: string[]) =>
    codes.find((code) => code === value) ?? codes.find((code) => code === fallback)
  values.categoryCode = pickCode(answered.categoryCode, settings.default_category, knownCodes.categories)
  values.projectCode = pickCode(answered.projectCode, settings.default_project, knownCodes.projects)

  return values
}

const toFormStrings = (values: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(values)
      .filter(([, value]) => value !== null && value !== undefined)
      .map(([key, value]) => [key, typeof value === "object" ? JSON.stringify(value) : String(value)])
  )

/**
 * Reads, checks and saves one invoice without a browser.
 * Anything that isn't certain is left for a person, exactly like on the review page.
 */
export async function processInvoice(job: InvoiceJob): Promise<ProcessOutcome> {
  const { queued, processing, saving, needsReview, failed } = PROCESSING_STATUS

  // "processing" is allowed because a job can run again after the worker was restarted halfway
  if (!(await moveFile(job, [null, queued, processing], processing))) return "skipped"

  const stop = async (to: typeof needsReview | typeof failed, note: string | null): Promise<ProcessOutcome> =>
    (await moveFile(job, [processing], to, note)) ? to : "skipped"

  const user = await getUserById(job.userId)
  const file = await getFileById(job.fileId, job.userId)
  if (!user || !file) return "skipped"

  if (isAiBalanceExhausted(user) || isSubscriptionExpired(user)) {
    return stop(failed, "Your plan doesn't allow more automatic reading. You can enter the details by hand.")
  }

  let result
  try {
    result = await analyzeFile(user, file)
  } catch (error) {
    console.error(`Couldn't prepare file ${file.id}:`, error)
    return stop(failed, UNREADABLE)
  }

  if (isRateLimited(result)) {
    await moveFile(job, [processing], queued)
    throw new RateLimitedError(result.error ?? "Rate limited")
  }
  if (!result.success || !result.data) return stop(failed, result.error || UNREADABLE)

  const settings = await getSettings(user.id)
  const values = toFormValues(result.data.output, settings, file.filename, {
    categories: (await getCategories(user.id)).map(({ code }) => code),
    projects: (await getProjects(user.id)).map(({ code }) => code),
  })

  if (settings.auto_save === "false" || !reviewInvoice(values, settings.default_currency).canAutoSave) {
    return stop(needsReview, null)
  }

  const form = transactionFormSchema.safeParse(toFormStrings(values))
  if (!form.success) return stop(needsReview, "Some details are too long or in the wrong format")

  if (await findDuplicateTransaction(user.id, form.data)) {
    return stop(needsReview, "This looks like a duplicate of an invoice that is already saved")
  }

  // Fails if a person took the file over or deleted it while the AI was reading
  if (!(await moveFile(job, [processing], saving))) return "skipped"

  try {
    await saveFileAsTransaction(user, file, form.data)
    return "saved"
  } catch (error) {
    console.error(`Couldn't save file ${file.id}:`, error)
    await moveFile(job, [saving], needsReview, "Saving failed. Check Transactions before you save it again.")
    return "needs_review"
  }
}
