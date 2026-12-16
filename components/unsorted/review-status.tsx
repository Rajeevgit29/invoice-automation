import { InvoiceReview } from "@/lib/invoice-review"
import { CircleCheckBig, TriangleAlert } from "lucide-react"

export function ReviewStatus({ review, note }: { review: InvoiceReview; note?: string | null }) {
  const issues = note ? [note, ...review.issues] : review.issues

  if (issues.length === 0) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 mb-4 px-3 py-2 rounded-md border border-green-200 bg-green-50 text-green-800 text-sm"
      >
        <CircleCheckBig className="h-4 w-4 flex-shrink-0" />
        All checks passed: the details are complete and the totals add up
      </div>
    )
  }

  return (
    <div role="status" className="mb-4 px-3 py-2 rounded-md border border-amber-300 bg-amber-50 text-amber-900 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <TriangleAlert className="h-4 w-4 flex-shrink-0" />
        Needs review before saving
      </p>
      <ul className="list-disc pl-10 pt-1">
        {issues.map((issue) => (
          <li key={issue}>{issue}</li>
        ))}
      </ul>
    </div>
  )
}
