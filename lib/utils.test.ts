import { describe, expect, it } from "vitest"
import { formatCurrency } from "./utils"

describe("formatCurrency", () => {
  it("groups rupees in lakhs and crores", () => {
    expect(formatCurrency(321668000, "INR")).toBe("₹32,16,680.00")
  })

  it("keeps the usual grouping for other currencies", () => {
    expect(formatCurrency(321668000, "USD")).toBe("$3,216,680.00")
  })

  it("falls back to the code for unknown currencies", () => {
    expect(formatCurrency(150, "NOT-A-CODE")).toBe("NOT-A-CODE 1.5")
  })
})
