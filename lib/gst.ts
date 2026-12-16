/**
 * Checks for Indian GST invoices. Pure functions, so they run in the browser
 * (live feedback while editing) and in tests without a database.
 */

const GSTIN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"

// State code (2 digits) + PAN (10) + entity number + "Z" + check character
const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

// Sellers often round the final amount to the nearest rupee
const ROUNDING_TOLERANCE_PAISE = 100

export type GstAmounts = {
  taxableValue: number | null
  cgst: number | null
  sgst: number | null
  igst: number | null
  cess: number | null
  total: number | null
}

export function gstinCheckCharacter(first14: string): string {
  let sum = 0
  for (let i = 0; i < 14; i++) {
    const product = GSTIN_ALPHABET.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2)
    sum += Math.floor(product / 36) + (product % 36)
  }
  return GSTIN_ALPHABET[(36 - (sum % 36)) % 36]
}

/** Validates a regular taxpayer's GSTIN, including its check character. */
export function isValidGstin(value: string): boolean {
  const gstin = value.replace(/\s/g, "").toUpperCase()
  return GSTIN_PATTERN.test(gstin) && gstinCheckCharacter(gstin.slice(0, 14)) === gstin[14]
}

/** Reads amounts such as 118000, "1,18,000.00" or "₹ 1,18,000". Returns null when there is no number. */
export function parseAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value !== "string") return null

  const cleaned = value.replace(/₹|rs\.?|inr|,|\s/gi, "")
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null
  return parseFloat(cleaned)
}

const toPaise = (amount: number | null) => Math.round((amount ?? 0) * 100)
const formatRupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`

/** Returns a plain-language problem for every GST rule the amounts break. */
export function findGstAmountIssues(amounts: GstAmounts): string[] {
  const issues: string[] = []
  const cgst = toPaise(amounts.cgst)
  const sgst = toPaise(amounts.sgst)
  const igst = toPaise(amounts.igst)

  if (cgst !== sgst) {
    issues.push(`CGST (${formatRupees(cgst)}) and SGST (${formatRupees(sgst)}) should be equal`)
  }
  if (igst > 0 && (cgst > 0 || sgst > 0)) {
    issues.push("An invoice has either IGST or CGST + SGST, not both")
  }

  if (amounts.taxableValue === null) {
    issues.push("Taxable value is missing, so the total can't be checked")
  } else if (amounts.total !== null) {
    const expected = toPaise(amounts.taxableValue) + cgst + sgst + igst + toPaise(amounts.cess)
    const actual = toPaise(amounts.total)
    if (Math.abs(expected - actual) > ROUNDING_TOLERANCE_PAISE) {
      issues.push(`Taxable value plus tax is ${formatRupees(expected)}, but the total is ${formatRupees(actual)}`)
    }
  }

  return issues
}
