import { DailySummary } from "@/lib/daily-summary"
import { ClipboardList } from "lucide-react"
import Link from "next/link"

const invoices = (count: number) => (count === 1 ? "1 invoice" : `${count} invoices`)
const days = (count: number) => (count === 1 ? "1 day" : `${count} days`)

export function DailySummaryWidget({ summary }: { summary: DailySummary }) {
  const date = new Date(summary.generatedAt).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: process.env.DAILY_SUMMARY_TIMEZONE || "Asia/Kolkata",
  })

  return (
    <section aria-label="Daily summary" className="flex items-start gap-3 rounded-lg border p-4 text-sm">
      <ClipboardList className="h-5 w-5 mt-0.5 flex-shrink-0 text-muted-foreground" />
      <div>
        <h2 className="font-semibold">
          Daily summary <span className="font-normal text-muted-foreground">{date}</span>
        </h2>
        <p>
          {summary.waiting === 0 ? (
            "Nothing was waiting for review."
          ) : (
            <>
              <Link href="/unsorted" className="underline underline-offset-4">
                {invoices(summary.waiting)} waiting for review
              </Link>
              {summary.unreadable > 0 && `, including ${summary.unreadable} that couldn't be read`}
              {summary.oldestWaitingDays > 0 && `. The oldest has waited ${days(summary.oldestWaitingDays)}`}.
            </>
          )}{" "}
          {invoices(summary.savedLastDay)} saved in the 24 hours before.
        </p>
      </div>
    </section>
  )
}
