import { prisma } from "@/lib/db"
import { PROCESSING_STATUS } from "./invoice-status"

export const DAILY_SUMMARY_APP = "daily-summary"

const DAY_MS = 24 * 60 * 60 * 1000

export type DailySummary = {
  generatedAt: string
  /** Invoices that need a person, including the ones that couldn't be read. */
  waiting: number
  unreadable: number
  oldestWaitingDays: number
  savedLastDay: number
}

export async function buildDailySummary(userId: string, now: Date = new Date()): Promise<DailySummary> {
  // Files still in the queue aren't waiting for a person
  const waitingFiles = {
    userId,
    isReviewed: false,
    OR: [
      { processingStatus: null },
      { processingStatus: { in: [PROCESSING_STATUS.needsReview, PROCESSING_STATUS.failed, PROCESSING_STATUS.manual] } },
    ],
  }

  const waiting = await prisma.file.count({ where: waitingFiles })
  const unreadable = await prisma.file.count({
    where: { userId, isReviewed: false, processingStatus: PROCESSING_STATUS.failed },
  })
  const oldest = await prisma.file.findFirst({
    where: waitingFiles,
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  })
  const savedLastDay = await prisma.transaction.count({
    where: { userId, createdAt: { gte: new Date(now.getTime() - DAY_MS) } },
  })

  return {
    generatedAt: now.toISOString(),
    waiting,
    unreadable,
    oldestWaitingDays: oldest ? Math.max(0, Math.floor((now.getTime() - oldest.createdAt.getTime()) / DAY_MS)) : 0,
    savedLastDay,
  }
}

/** Saves today's summary for every user. The dashboard shows the latest one. */
export async function saveDailySummaries(now: Date = new Date()): Promise<number> {
  const users = await prisma.user.findMany({ select: { id: true } })
  for (const { id: userId } of users) {
    const data = await buildDailySummary(userId, now)
    await prisma.appData.upsert({
      where: { userId_app: { userId, app: DAILY_SUMMARY_APP } },
      update: { data },
      create: { userId, app: DAILY_SUMMARY_APP, data },
    })
  }
  return users.length
}
