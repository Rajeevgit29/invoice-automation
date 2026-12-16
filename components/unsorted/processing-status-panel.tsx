"use client"

import { takeOverFileAction } from "@/app/(app)/unsorted/actions"
import { FormError } from "@/components/forms/error"
import { Button } from "@/components/ui/button"
import { PROCESSING_STATUS } from "@/lib/invoice-status"
import { Loader2, Pencil } from "lucide-react"
import { useState, useTransition } from "react"

const LABELS: Record<string, string> = {
  [PROCESSING_STATUS.queued]: "Waiting to be read",
  [PROCESSING_STATUS.processing]: "Reading this invoice",
  [PROCESSING_STATUS.saving]: "Every check passed. Saving",
}

/** Replaces the form while the worker has the file, so a person and the worker don't edit it together. */
export function ProcessingStatusPanel({
  fileId,
  filename,
  status,
}: {
  fileId: string
  filename: string
  status: string | null
}) {
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()

  const takeOver = () =>
    startTransition(async () => {
      const result = await takeOverFileAction(fileId)
      setError(result.success ? "" : result.error || "Something went wrong...")
    })

  return (
    <div className="flex flex-col items-center justify-center gap-4 min-h-64 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      <div>
        <p className="font-medium">{LABELS[status ?? ""] ?? "Working on it"}…</p>
        <p className="text-sm text-muted-foreground break-all">{filename}</p>
      </div>
      {status !== PROCESSING_STATUS.saving && (
        <Button variant="outline" onClick={takeOver} disabled={isPending}>
          <Pencil className="h-4 w-4" />
          Enter details by hand instead
        </Button>
      )}
      {error && <FormError>{error}</FormError>}
    </div>
  )
}
