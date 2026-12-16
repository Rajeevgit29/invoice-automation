import { describe, expect, it } from "vitest"
import { reviewInvoice } from "./invoice-review"

const today = new Date("2026-12-16T10:00:00.000Z")
const invoice = {
  name: "Copper rod 8 mm",
  merchant: "Sample Metals Pvt Ltd",
  issuedAt: "2026-12-10",
  currencyCode: "INR",
  supplier_gstin: "27AAPFU0939F1ZV",
  taxable_value: 100000,
  cgst: 9000,
  sgst: 9000,
  total: 118000,
}
const review = (changes: Record<string, unknown> = {}) => reviewInvoice({ ...invoice, ...changes }, "INR", today)

describe("reviewInvoice", () => {
  it("allows automatic saving when every check passes", () => {
    expect(review()).toEqual({ canAutoSave: true, issues: [] })
  })

  it("accepts amounts typed as text in the form", () => {
    expect(review({ taxable_value: "1,00,000", cgst: "9000", sgst: "9000", total: "118000" }).canAutoSave).toBe(true)
  })

  it.each([
    ["supplier name", { merchant: " " }, "Supplier name is missing"],
    ["total", { total: "" }, "Total is missing"],
    ["date", { issuedAt: "" }, "Invoice date"],
    ["an impossible date", { issuedAt: "2026-02-31" }, "Invoice date"],
    ["a future date", { issuedAt: "2027-12-10" }, "Invoice date"],
    ["a foreign currency", { currencyCode: "USD" }, "check the conversion"],
    ["a misread supplier GSTIN", { supplier_gstin: "27AAPFU0938F1ZV" }, "is not valid"],
    ["GST without a supplier GSTIN", { supplier_gstin: "" }, "GSTIN is missing"],
    ["a misread buyer GSTIN", { buyer_gstin: "33AAAAA0000A1Z0" }, "Buyer GSTIN"],
    ["totals that don't add up", { total: 181000 }, "but the total is"],
    ["a missing taxable value", { taxable_value: "" }, "can't be checked"],
  ])("sends the invoice to a person for %s", (_label, changes, message) => {
    const result = review(changes)
    expect(result.canAutoSave).toBe(false)
    expect(result.issues.join("\n")).toContain(message)
  })

  it("doesn't ask for a GSTIN when no GST is charged", () => {
    expect(review({ supplier_gstin: "", cgst: 0, sgst: 0, total: 100000 }).canAutoSave).toBe(true)
  })
})
