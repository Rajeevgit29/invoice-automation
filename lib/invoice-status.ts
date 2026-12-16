/**
 * Where an unsorted file is in the background worker. Stored in files.processing_status.
 * The database is the source of truth. The Redis queue only decides what runs next.
 */
export const PROCESSING_STATUS = {
  /** Waiting for the worker. */
  queued: "queued",
  /** The AI is reading it. A person can still take it over. */
  processing: "processing",
  /** Every check passed and it's being saved. It can't be taken over any more. */
  saving: "saving",
  /** Read, but a person has to look at it. */
  needsReview: "needs_review",
  /** Couldn't be read. */
  failed: "failed",
  /** A person took it over, so the worker leaves it alone. */
  manual: "manual",
} as const

export type ProcessingStatus = (typeof PROCESSING_STATUS)[keyof typeof PROCESSING_STATUS]

const IN_PROGRESS: string[] = [PROCESSING_STATUS.queued, PROCESSING_STATUS.processing, PROCESSING_STATUS.saving]

export const isInProgress = (status: string | null) => status !== null && IN_PROGRESS.includes(status)

/** Only these can be shown to the AI as an image. */
export const isReadableByAI = (mimetype: string) => mimetype.startsWith("image/") || mimetype === "application/pdf"
