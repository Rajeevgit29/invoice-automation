import { prisma } from "@/lib/db"
import { Prisma } from "@/prisma/client"
import { enqueueInvoice, getInvoiceQueue } from "./invoice-queue"
import { PROCESSING_STATUS } from "./invoice-status"
import { moveFile } from "./process-invoice"

const BATCH_SIZE = 200

// An upload that is still being queued isn't missing. Touching it could make the AI read it twice.
const MIN_AGE_MS = 10_000

/**
 * Finds files that should be in the queue but aren't: added while Redis was down, received by email,
 * or lost because Redis was restarted. The worker runs this every minute.
 */
export async function requeueMissedInvoices(): Promise<number> {
  const { queued, processing, saving } = PROCESSING_STATUS

  const files = await prisma.file.findMany({
    where: {
      isReviewed: false,
      isSplitted: false,
      createdAt: { lt: new Date(Date.now() - MIN_AGE_MS) },
      AND: [
        { OR: [{ mimetype: { startsWith: "image/" } }, { mimetype: "application/pdf" }] },
        {
          OR: [
            { processingStatus: { in: [queued, processing, saving] } },
            {
              processingStatus: null,
              cachedParseResult: { equals: Prisma.DbNull },
              user: { settings: { none: { code: "auto_analyze", value: "false" } } },
            },
          ],
        },
      ],
    },
    select: { id: true, userId: true, processingStatus: true },
    orderBy: { createdAt: "asc" },
    take: BATCH_SIZE,
  })

  let requeued = 0
  for (const file of files) {
    const job = { fileId: file.id, userId: file.userId }
    if (await getInvoiceQueue().getJob(file.id)) continue

    if (file.processingStatus === saving) {
      // The worker stopped between saving the transaction and marking the file. Don't risk saving it twice.
      await moveFile(job, [saving], "needs_review", "Saving was interrupted. Check Transactions before you save it again.")
      continue
    }

    // Skip files that a person took over since the query above
    if (!(await moveFile(job, [null, queued, processing], queued))) continue
    if (await enqueueInvoice(job)) requeued++
  }
  return requeued
}
