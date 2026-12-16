import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  updateMany: vi.fn(),
  analyzeFile: vi.fn(),
  saveFileAsTransaction: vi.fn(),
  findDuplicateTransaction: vi.fn(),
  getFileById: vi.fn(),
  settings: {} as Record<string, string>,
}))

vi.mock("@/lib/db", () => ({ prisma: { file: { updateMany: mocks.updateMany } } }))
vi.mock("@/ai/analyze-file", () => ({
  analyzeFile: mocks.analyzeFile,
  isRateLimited: (result: { error?: string }) => /HTTP 429/.test(result.error || ""),
}))
vi.mock("@/lib/save-transaction", () => ({ saveFileAsTransaction: mocks.saveFileAsTransaction }))
vi.mock("@/lib/plan-limits", () => ({ isAiBalanceExhausted: () => false, isSubscriptionExpired: () => false }))
vi.mock("@/models/transactions", () => ({ findDuplicateTransaction: mocks.findDuplicateTransaction }))
vi.mock("@/models/files", () => ({ getFileById: mocks.getFileById }))
vi.mock("@/models/users", () => ({ getUserById: async () => ({ id: "user" }) }))
vi.mock("@/models/settings", () => ({ getSettings: async () => mocks.settings }))
vi.mock("@/models/categories", () => ({ getCategories: async () => [{ code: "other" }, { code: "software" }] }))
vi.mock("@/models/projects", () => ({ getProjects: async () => [{ code: "personal" }] }))

const { processInvoice, RateLimitedError, toFormValues } = await import("./process-invoice")

const job = { fileId: "file", userId: "user" }

// A tiny stand-in for the files table, so the tests follow the real status changes
let row: { status: string | null; note: string | null; isReviewed: boolean } | null

const goodInvoice = {
  name: "Copper rod",
  merchant: "Sample Metals",
  total: "1180",
  currencyCode: "INR",
  issuedAt: "2026-01-15",
  taxable_value: "1000",
  cgst: "90",
  sgst: "90",
  supplier_gstin: "27AAPFU0939F1ZV",
  categoryCode: "software",
}

const answer = (output: Record<string, unknown>) =>
  mocks.analyzeFile.mockResolvedValue({ success: true, data: { output, tokensUsed: 1 } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  row = { status: "queued", note: null, isReviewed: false }
  mocks.settings = {
    default_currency: "INR",
    default_type: "expense",
    default_category: "other",
    default_project: "personal",
    auto_save: "true",
  }
  mocks.getFileById.mockResolvedValue({ id: "file", filename: "bill.pdf" })
  mocks.findDuplicateTransaction.mockResolvedValue(null)
  mocks.saveFileAsTransaction.mockResolvedValue({ id: "transaction" })
  mocks.updateMany.mockImplementation(async ({ where, data }) => {
    const expected = where.OR.map((item: { processingStatus: string | null }) => item.processingStatus)
    if (!row || row.isReviewed || !expected.includes(row.status)) return { count: 0 }
    row.status = data.processingStatus
    row.note = data.processingNote
    return { count: 1 }
  })
  answer(goodInvoice)
})

describe("processInvoice", () => {
  it("saves an invoice that passes every check", async () => {
    expect(await processInvoice(job)).toBe("saved")
    const saved = mocks.saveFileAsTransaction.mock.calls[0][2]
    expect(saved).toMatchObject({ merchant: "Sample Metals", total: 118000, categoryCode: "software", cgst: "90" })
    expect(saved.issuedAt.toISOString()).toBe("2026-01-15T00:00:00.000Z")
  })

  it("holds an invoice whose total doesn't add up", async () => {
    answer({ ...goodInvoice, total: "1500" })
    expect(await processInvoice(job)).toBe("needs_review")
    expect(row?.status).toBe("needs_review")
    expect(mocks.saveFileAsTransaction).not.toHaveBeenCalled()
  })

  it("holds a good invoice when automatic saving is off", async () => {
    mocks.settings.auto_save = "false"
    expect(await processInvoice(job)).toBe("needs_review")
    expect(mocks.saveFileAsTransaction).not.toHaveBeenCalled()
  })

  it("holds a possible duplicate and says why", async () => {
    mocks.findDuplicateTransaction.mockResolvedValue({ id: "older" })
    expect(await processInvoice(job)).toBe("needs_review")
    expect(row?.note).toMatch(/duplicate/)
    expect(mocks.saveFileAsTransaction).not.toHaveBeenCalled()
  })

  it("holds an invoice with details that are too long to save", async () => {
    answer({ ...goodInvoice, merchant: "x".repeat(200) })
    expect(await processInvoice(job)).toBe("needs_review")
    expect(row?.note).toMatch(/too long/)
  })

  it("marks a file that can't be read as failed", async () => {
    mocks.analyzeFile.mockResolvedValue({ success: false, error: "Can't read it" })
    expect(await processInvoice(job)).toBe("failed")
    expect(row).toMatchObject({ status: "failed", note: "Can't read it" })
  })

  it("doesn't show internal errors to the user", async () => {
    mocks.analyzeFile.mockRejectedValue(new Error("ENOENT /secret/path"))
    expect(await processInvoice(job)).toBe("failed")
    expect(row?.note).not.toMatch(/secret/)
  })

  it("puts a rate-limited file back in the queue", async () => {
    mocks.analyzeFile.mockResolvedValue({ success: false, error: "Slow down (HTTP 429)" })
    await expect(processInvoice(job)).rejects.toBeInstanceOf(RateLimitedError)
    expect(row?.status).toBe("queued")
  })

  it.each(["manual", "needs_review", "failed", "saving"])("leaves a file alone when its status is %s", async (status) => {
    row!.status = status
    expect(await processInvoice(job)).toBe("skipped")
    expect(mocks.analyzeFile).not.toHaveBeenCalled()
  })

  it("continues a file that was interrupted by a worker restart", async () => {
    row!.status = "processing"
    expect(await processInvoice(job)).toBe("saved")
  })

  it("doesn't save when a person takes the file over while it's being read", async () => {
    mocks.analyzeFile.mockImplementation(async () => {
      row!.status = "manual"
      return { success: true, data: { output: goodInvoice, tokensUsed: 1 } }
    })
    expect(await processInvoice(job)).toBe("skipped")
    expect(row?.status).toBe("manual")
    expect(mocks.saveFileAsTransaction).not.toHaveBeenCalled()
  })

  it("doesn't save a file that was deleted while it was being read", async () => {
    mocks.analyzeFile.mockImplementation(async () => {
      row = null
      return { success: true, data: { output: goodInvoice, tokensUsed: 1 } }
    })
    expect(await processInvoice(job)).toBe("skipped")
    expect(mocks.saveFileAsTransaction).not.toHaveBeenCalled()
  })

  it("asks a person to check when saving fails halfway", async () => {
    mocks.saveFileAsTransaction.mockRejectedValue(new Error("disk full"))
    expect(await processInvoice(job)).toBe("needs_review")
    expect(row?.note).toMatch(/Check Transactions/)
  })
})

describe("toFormValues", () => {
  const codes = { categories: ["other", "software"], projects: ["personal"] }
  const settings = { default_currency: "INR", default_type: "expense", default_category: "other", default_project: "gone" }

  it("uses the defaults for anything the AI left empty", () => {
    const values = toFormValues({ merchant: "A", currencyCode: "", name: null }, settings, "bill.pdf", codes)
    expect(values).toMatchObject({ name: "bill.pdf", merchant: "A", currencyCode: "INR", type: "expense" })
  })

  it("replaces a category the AI made up, and drops a default that no longer exists", () => {
    const values = toFormValues({ categoryCode: "invented", projectCode: "invented" }, settings, "bill.pdf", codes)
    expect(values.categoryCode).toBe("other")
    expect(values.projectCode).toBeUndefined()
  })
})
