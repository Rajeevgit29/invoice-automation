import { Field } from "@/prisma/client"

// These describe the whole invoice, so asking for them again on every line item only wastes tokens
const INVOICE_LEVEL_FIELDS = new Set([
  "invoice_number",
  "supplier_gstin",
  "buyer_gstin",
  "taxable_value",
  "cgst",
  "sgst",
  "igst",
  "cess",
])

export const fieldsToJsonSchema = (fields: Field[]) => {
  const fieldsWithPrompt = fields.filter((field) => field.llm_prompt)
  const schemaProperties = fieldsWithPrompt.reduce(
    (acc, field) => {
      acc[field.code] = { type: field.type, description: field.llm_prompt || "" }
      return acc
    },
    {} as Record<string, { type: string; description: string }>
  )

  const itemProperties = Object.fromEntries(
    Object.entries(schemaProperties).filter(([code]) => !INVOICE_LEVEL_FIELDS.has(code))
  )

  const schema = {
    type: "object",
    properties: {
      ...schemaProperties,
      items: {
        type: "array",
        description:
          "Separate items, products or transactions in the file which have own name and price or sum. Find all items!",
        items: {
          type: "object",
          properties: itemProperties,
          required: [...Object.keys(itemProperties)],
          additionalProperties: false,
        },
      },
    },
    required: [...Object.keys(schemaProperties), "items"],
    additionalProperties: false,
  }

  return schema
}
