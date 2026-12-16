import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  getJob: vi.fn(),
  enqueueInvoice: vi.fn(),
  moveFile: vi.fn(),
}))

vi.mock("@/lib/db", () => ({ prisma: { file: { findMany: mocks.findMany } } }))
vi.mock("./invoice-queue", () => ({
  getInvoiceQueue: () => ({ getJob: mocks.getJob }),
  enqueueInvoice: mocks.enqueueInvoice,
}))
vi.mock("./process-invoice", () => ({ moveFile: mocks.moveFile }))

const { requeueMissedInvoices } = await import("./requeue-invoices")

const file = (id: string, processingStatus: string | null) => ({ id, userId: "user", processingStatus })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getJob.mockResolvedValue(undefined)
  mocks.enqueueInvoice.mockResolvedValue(true)
  mocks.moveFile.mockResolvedValue(true)
})

describe("requeueMissedInvoices", () => {
  it("queues files that have no job", async () => {
    mocks.findMany.mockResolvedValue([file("new", null), file("lost", "queued"), file("crashed", "processing")])
    expect(await requeueMissedInvoices()).toBe(3)
  })

  it("ignores files that were uploaded a moment ago", async () => {
    mocks.findMany.mockResolvedValue([])
    await requeueMissedInvoices()
    const newest: Date = mocks.findMany.mock.calls[0][0].where.createdAt.lt
    expect(Date.now() - newest.getTime()).toBeGreaterThanOrEqual(10_000)
  })

  it("skips files that are already in the queue", async () => {
    mocks.findMany.mockResolvedValue([file("a", "queued")])
    mocks.getJob.mockResolvedValue({ id: "a" })
    expect(await requeueMissedInvoices()).toBe(0)
    expect(mocks.enqueueInvoice).not.toHaveBeenCalled()
  })

  it("never saves an interrupted invoice twice", async () => {
    mocks.findMany.mockResolvedValue([file("a", "saving")])
    expect(await requeueMissedInvoices()).toBe(0)
    expect(mocks.enqueueInvoice).not.toHaveBeenCalled()
    expect(mocks.moveFile.mock.calls[0].slice(1, 3)).toEqual([["saving"], "needs_review"])
  })

  it("skips a file that a person has just taken over", async () => {
    mocks.findMany.mockResolvedValue([file("a", "queued")])
    mocks.moveFile.mockResolvedValue(false)
    expect(await requeueMissedInvoices()).toBe(0)
    expect(mocks.enqueueInvoice).not.toHaveBeenCalled()
  })
})
