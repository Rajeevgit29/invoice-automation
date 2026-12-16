"use client"

import { Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect } from "react"

const REFRESH_MS = 3000

/** Shows how many invoices the worker still has, and refreshes the page until it's done. */
export function BackgroundProgress({ count }: { count: number }) {
  const router = useRouter()

  useEffect(() => {
    if (count === 0) return
    const timer = setInterval(() => router.refresh(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [count, router])

  if (count === 0) return null

  return (
    <div
      role="status"
      className="flex items-center gap-2 px-3 py-2 rounded-md border border-blue-200 bg-blue-50 text-blue-900 text-sm"
    >
      <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin" />
      {count === 1 ? "1 invoice is" : `${count} invoices are`} being processed in the background. You can close this page.
    </div>
  )
}
