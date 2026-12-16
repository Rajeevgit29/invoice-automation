import { beforeEach, describe, expect, it, vi } from "vitest"

const prisma = vi.hoisted(() => ({
  file: { count: vi.fn(), findFirst: vi.fn() },
  transaction: { count: vi.fn() },
  user: { findMany: vi.fn() },
  appData: { upsert: vi.fn() },
}))
vi.mock("@/lib/db", () => ({ prisma }))

const { buildDailySummary, saveDailySummaries } = await import("./daily-summary")

const now = new Date("2026-12-16T03:30:00.000Z")

beforeEach(() => {
  vi.clearAllMocks()
  prisma.file.count.mockResolvedValueOnce(3).mockResolvedValueOnce(1)
  prisma.file.findFirst.mockResolvedValue({ createdAt: new Date("2026-12-12T01:00:00.000Z") })
  prisma.transaction.count.mockResolvedValue(12)
})

describe("daily summary", () => {
  it("counts what is waiting and how long the oldest has waited", async () => {
    expect(await buildDailySummary("user", now)).toEqual({
      generatedAt: now.toISOString(),
      waiting: 3,
      unreadable: 1,
      oldestWaitingDays: 4,
      savedLastDay: 12,
    })
    expect(prisma.transaction.count.mock.calls[0][0].where.createdAt.gte.toISOString()).toBe("2026-12-15T03:30:00.000Z")
  })

  it("handles an empty inbox", async () => {
    prisma.file.findFirst.mockResolvedValue(null)
    expect((await buildDailySummary("user", now)).oldestWaitingDays).toBe(0)
  })

  it("saves one summary per user", async () => {
    prisma.user.findMany.mockResolvedValue([{ id: "user" }])
    expect(await saveDailySummaries(now)).toBe(1)
    expect(prisma.appData.upsert.mock.calls[0][0].where).toEqual({ userId_app: { userId: "user", app: "daily-summary" } })
  })
})
