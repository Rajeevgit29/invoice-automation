import { describe, expect, it } from "vitest"
import { findGstAmountIssues, isValidGstin, parseAmount } from "./gst"

const amounts = { taxableValue: 100000, cgst: 9000, sgst: 9000, igst: null, cess: null, total: 118000 }

describe("isValidGstin", () => {
  it("accepts a valid GSTIN, ignoring case and spaces", () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true)
    expect(isValidGstin(" 27aapfu0939f1zv ")).toBe(true)
  })

  it.each([
    ["one misread character", "27AAPFU0938F1ZV"],
    ["a wrong check character", "27AAPFU0939F1ZA"],
    ["a missing character", "27AAPFU0939F1Z"],
    ["an empty value", ""],
  ])("rejects %s", (_label, value) => {
    expect(isValidGstin(value)).toBe(false)
  })
})

describe("parseAmount", () => {
  it.each([
    [118000, 118000],
    ["1,18,000.50", 118000.5],
    ["₹ 1,18,000", 118000],
    ["Rs. 450.75", 450.75],
    ["0", 0],
  ])("reads %s", (input, expected) => {
    expect(parseAmount(input)).toBe(expected)
  })

  it.each(["", "n/a", "12.3.4", null, undefined, NaN])("returns null for %s", (input) => {
    expect(parseAmount(input)).toBeNull()
  })
})

describe("findGstAmountIssues", () => {
  it("accepts an invoice within one state (CGST + SGST)", () => {
    expect(findGstAmountIssues(amounts)).toEqual([])
  })

  it("accepts an invoice between states (IGST)", () => {
    expect(findGstAmountIssues({ ...amounts, cgst: null, sgst: null, igst: 18000 })).toEqual([])
  })

  it("includes cess in the total", () => {
    expect(findGstAmountIssues({ ...amounts, cess: 1000, total: 119000 })).toEqual([])
  })

  it("allows rounding to the nearest rupee, but no more", () => {
    expect(findGstAmountIssues({ ...amounts, total: 118001 })).toEqual([])
    expect(findGstAmountIssues({ ...amounts, total: 118001.01 })).toHaveLength(1)
  })

  it("reports a total that doesn't add up", () => {
    expect(findGstAmountIssues({ ...amounts, total: 181000 })[0]).toContain("₹1,18,000.00")
  })

  it("reports unequal CGST and SGST", () => {
    expect(findGstAmountIssues({ ...amounts, sgst: 900, total: 109900 })[0]).toContain("should be equal")
  })

  it("reports IGST charged together with CGST and SGST", () => {
    expect(findGstAmountIssues({ ...amounts, igst: 18000, total: 136000 })[0]).toContain("not both")
  })

  it("reports a missing taxable value instead of assuming the total is right", () => {
    expect(findGstAmountIssues({ ...amounts, taxableValue: null })[0]).toContain("Taxable value is missing")
  })
})
