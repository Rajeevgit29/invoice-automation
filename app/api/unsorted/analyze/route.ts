import { AnalysisResult } from "@/ai/analyze"
import { analyzeFile, isRateLimited } from "@/ai/analyze-file"
import { ActionState } from "@/lib/actions"
import { getSession, isAiBalanceExhausted, isSubscriptionExpired } from "@/lib/auth"
import { isBackgroundEnabled } from "@/lib/invoice-queue"
import { PROCESSING_STATUS } from "@/lib/invoice-status"
import { moveFile } from "@/lib/process-invoice"
import { getFileById } from "@/models/files"
import { getUserById } from "@/models/users"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || !session.user) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    )
  }

  const user = await getUserById(session.user.id)
  if (!user) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "User not found" },
      { status: 404 }
    )
  }

  let fileId: unknown
  try {
    const body = await request.json()
    fileId = body?.fileId
  } catch {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "Invalid request body" },
      { status: 400 }
    )
  }

  if (typeof fileId !== "string" || fileId.length === 0) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "fileId is required" },
      { status: 400 }
    )
  }

  const file = await getFileById(fileId, user.id)
  if (!file) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "File not found or does not belong to the user" },
      { status: 404 }
    )
  }

  if (isAiBalanceExhausted(user)) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      {
        success: false,
        error: "You used all of your pre-paid AI scans, please upgrade your account or buy new subscription plan",
      },
      { status: 402 }
    )
  }

  if (isSubscriptionExpired(user)) {
    return NextResponse.json<ActionState<AnalysisResult>>(
      {
        success: false,
        error: "Your subscription has expired, please upgrade your account or buy new subscription plan",
      },
      { status: 402 }
    )
  }

  if (isBackgroundEnabled()) {
    // Take the file away from the worker first, so it isn't read and saved twice
    const { needsReview, failed, manual } = PROCESSING_STATUS
    const isTaken = await moveFile({ fileId, userId: user.id }, [null, needsReview, failed, manual], manual)
    if (!isTaken) {
      return NextResponse.json<ActionState<AnalysisResult>>(
        { success: false, error: "This invoice is already being processed. Refresh the page to see it." },
        { status: 409 }
      )
    }
  }

  let results: ActionState<AnalysisResult>
  try {
    results = await analyzeFile(user, file)
  } catch (error) {
    console.error("Failed to retrieve files:", error)
    return NextResponse.json<ActionState<AnalysisResult>>(
      { success: false, error: "Failed to retrieve files: " + error },
      { status: 500 }
    )
  }

  return NextResponse.json(results, { status: isRateLimited(results) ? 429 : 200 })
}
