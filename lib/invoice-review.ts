import { findGstAmountIssues, isValidGstin, parseAmount } from "./gst"

export type InvoiceReview = {
  /** True only when every check passed, so the invoice is safe to save without a person looking at it. */
  canAutoSave: boolean
  issues: string[]
}

const asText = (value: unknown) => (typeof value === "string" ? value.trim() : "")

function isValidIssueDate(value: string, today: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  // Reject dates that JavaScript would roll over, such as 2026-02-31
  if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false
  // One day of slack for time zones ahead of UTC
  return date.getTime() <= today.getTime() + 24 * 60 * 60 * 1000
}

/**
 * Decides whether an extracted invoice can be saved automatically.
 * Anything missing, inconsistent or impossible to verify goes to a person.
 */
export function reviewInvoice(
  data: Record<string, unknown>,
  defaultCurrency: string,
  today: Date = new Date()
): InvoiceReview {
  const issues: string[] = []
  const total = parseAmount(data.total)

  if (!asText(data.name)) issues.push("Name is missing")
  if (!asText(data.merchant)) issues.push("Supplier name is missing")
  if (total === null || total <= 0) issues.push("Total is missing")
  if (!isValidIssueDate(asText(data.issuedAt), today)) issues.push("Invoice date is missing, invalid or in the future")

  const currency = asText(data.currencyCode)
  if (currency && currency !== defaultCurrency) {
    issues.push(`Amount is in ${currency}, so check the conversion to ${defaultCurrency}`)
  }

  const amounts = {
    taxableValue: parseAmount(data.taxable_value),
    cgst: parseAmount(data.cgst),
    sgst: parseAmount(data.sgst),
    igst: parseAmount(data.igst),
    cess: parseAmount(data.cess),
    total,
  }
  issues.push(...findGstAmountIssues(amounts))

  const supplierGstin = asText(data.supplier_gstin)
  const buyerGstin = asText(data.buyer_gstin)
  const isTaxCharged = [amounts.cgst, amounts.sgst, amounts.igst].some((tax) => (tax ?? 0) > 0)

  if (supplierGstin && !isValidGstin(supplierGstin)) {
    issues.push(`Supplier GSTIN ${supplierGstin} is not valid`)
  } else if (!supplierGstin && isTaxCharged) {
    issues.push("GST is charged, but the supplier GSTIN is missing")
  }
  if (buyerGstin && !isValidGstin(buyerGstin)) {
    issues.push(`Buyer GSTIN ${buyerGstin} is not valid`)
  }

  return { canAutoSave: issues.length === 0, issues }
}
