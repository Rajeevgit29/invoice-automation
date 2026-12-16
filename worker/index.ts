import { DAILY_SUMMARY_APP, saveDailySummaries } from "@/lib/daily-summary"
import { prisma } from "@/lib/db"
import { getInvoiceQueue, INVOICE_QUEUE, InvoiceJob, SCHEDULE_QUEUE } from "@/lib/invoice-queue"
import { getAnalyzeConcurrency, isLLMConfigured } from "@/lib/llm-config"
import { moveFile, processInvoice, RateLimitedError } from "@/lib/process-invoice"
import { requeueMissedInvoices } from "@/lib/requeue-invoices"
import { Job, Queue, UnrecoverableError, Worker } from "bullmq"

/**
 * Background worker. Reads invoices from the Redis queue, so they're processed even when no browser is open,
 * and runs the scheduled jobs. Start it with "npm run worker".
 */

const url = process.env.REDIS_URL
if (!url) {
  console.error("Set REDIS_URL to run the worker, for example redis://localhost:6379")
  process.exit(1)
}

const connection = { url, maxRetriesPerRequest: null }
const canRead = isLLMConfigured()
if (!canRead) console.warn("No AI provider is configured, so invoices wait until a key is set and the worker restarts.")

async function handleInvoice(job: Job<InvoiceJob>) {
  try {
    const outcome = await processInvoice(job.data)
    console.log(`Invoice ${job.data.fileId}: ${outcome}`)
    return outcome
  } catch (error) {
    if (!(error instanceof RateLimitedError)) {
      // For example the database is down. The file keeps its status and is queued again within a minute.
      throw new UnrecoverableError(error instanceof Error ? error.message : String(error))
    }
    if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
      await moveFile(job.data, ["queued"], "failed", "The AI service is busy. Try again later.")
      return "failed"
    }
    console.log(`Invoice ${job.data.fileId}: the AI service is busy, trying again later`)
    throw error
  }
}

async function handleSchedule() {
  console.log(`Daily summary saved for ${await saveDailySummaries()} user(s)`)
}

const schedule = new Queue(SCHEDULE_QUEUE, { connection: { url } })
const invoiceWorker = new Worker<InvoiceJob>(INVOICE_QUEUE, handleInvoice, {
  connection,
  concurrency: getAnalyzeConcurrency(),
  autorun: canRead,
})
const scheduleWorker = new Worker(SCHEDULE_QUEUE, handleSchedule, { connection })

const logError = (error: Error) => console.error("Worker error:", error.message)
schedule.on("error", logError)
for (const worker of [invoiceWorker, scheduleWorker] as Worker[]) {
  worker.on("error", logError)
  worker.on("failed", (job, error) => {
    if (!(error instanceof RateLimitedError)) console.error(`Job ${job?.name} ${job?.id} failed:`, error.message)
  })
}

let isStopping = false
async function stop(signal: string) {
  if (isStopping) return
  isStopping = true
  clearInterval(checkTimer)
  console.log(`${signal}: finishing the current invoices before stopping`)
  // Closing a worker waits for its running jobs
  await Promise.allSettled([invoiceWorker.close(), scheduleWorker.close()])
  await Promise.allSettled([schedule.close(), getInvoiceQueue().close(), prisma.$disconnect()])
  process.exit(0)
}
process.on("SIGTERM", () => void stop("SIGTERM"))
process.on("SIGINT", () => void stop("SIGINT"))

const scheduleDailySummary = () =>
  schedule.upsertJobScheduler(
    DAILY_SUMMARY_APP,
    {
      pattern: process.env.DAILY_SUMMARY_CRON || "0 9 * * *",
      tz: process.env.DAILY_SUMMARY_TIMEZONE || "Asia/Kolkata",
    },
    { name: DAILY_SUMMARY_APP, opts: { removeOnComplete: true, removeOnFail: true } }
  )

/** Redis can lose everything when it restarts, so the worker checks every minute that nothing is missing. */
let isChecking = false
async function restoreMissingJobs() {
  if (isChecking || isStopping) return
  isChecking = true
  try {
    if (!(await schedule.getJobScheduler(DAILY_SUMMARY_APP))) await scheduleDailySummary()
    if (canRead) {
      const count = await requeueMissedInvoices()
      if (count > 0) console.log(`Queued ${count} invoice(s) that were missed`)
    }
  } catch (error) {
    console.error("Couldn't check for missing jobs:", error instanceof Error ? error.message : error)
  } finally {
    isChecking = false
  }
}

// Always applied at startup, so a changed time in .env takes effect
await scheduleDailySummary()
await restoreMissingJobs()
const checkTimer = setInterval(() => void restoreMissingJobs(), 60_000)
console.log(`Worker ready. Reading up to ${getAnalyzeConcurrency()} invoice(s) at a time.`)
