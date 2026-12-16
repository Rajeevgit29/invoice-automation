import { Queue } from "bullmq"

export const INVOICE_QUEUE = "invoices"
export const SCHEDULE_QUEUE = "invoice-schedule"

const ENQUEUE_TIMEOUT_MS = 3000

export type InvoiceJob = { fileId: string; userId: string }

/** Without REDIS_URL the app still works, but invoices are read by the open browser page. */
export const isBackgroundEnabled = () => Boolean(process.env.REDIS_URL)

let queue: Queue<InvoiceJob> | undefined

export function getInvoiceQueue(): Queue<InvoiceJob> {
  if (!queue) {
    queue = new Queue<InvoiceJob>(INVOICE_QUEUE, {
      connection: { url: process.env.REDIS_URL },
      defaultJobOptions: {
        // Only rate limits are retried (see worker/index.ts). Other errors would just cost money again.
        attempts: 6,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    })
    queue.on("error", (error) => console.error("Invoice queue error:", error.message))
  }
  return queue
}

/**
 * Asks the worker to process a file. Safe to call twice: the file id is the job id, so a file is only queued once.
 * If Redis is down this returns false and the upload still succeeds. The worker picks the file up later.
 */
export async function enqueueInvoice(job: InvoiceJob): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  try {
    await Promise.race([
      getInvoiceQueue().add("process", job, { jobId: job.fileId }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Redis did not respond")), ENQUEUE_TIMEOUT_MS)
      }),
    ])
    return true
  } catch (error) {
    console.error(`Couldn't queue file ${job.fileId}:`, error instanceof Error ? error.message : error)
    return false
  } finally {
    clearTimeout(timer)
  }
}
