"use server"

import { ActionState } from "@/lib/actions"
import { getCurrentUser, isSubscriptionExpired } from "@/lib/auth"
import { getDirectorySize, getUserUploadsDirectory, isEnoughStorageToUploadFile } from "@/lib/files"
import { enqueueInvoice, isBackgroundEnabled } from "@/lib/invoice-queue"
import { isReadableByAI, PROCESSING_STATUS } from "@/lib/invoice-status"
import { isLLMConfigured } from "@/lib/llm-config"
import { moveFile } from "@/lib/process-invoice"
import { ingestUnsortedFile } from "@/lib/uploads"
import { getSettings } from "@/models/settings"
import { updateUser } from "@/models/users"
import { revalidatePath } from "next/cache"

export async function uploadFilesAction(formData: FormData): Promise<ActionState<null>> {
  const user = await getCurrentUser()
  const files = formData.getAll("files") as File[]

  // Check limits
  const totalFileSize = files.reduce((acc, file) => acc + file.size, 0)
  if (!isEnoughStorageToUploadFile(user, totalFileSize)) {
    return { success: false, error: `Insufficient storage to upload these files` }
  }

  if (isSubscriptionExpired(user)) {
    return {
      success: false,
      error: "Your subscription has expired, please upgrade your account or buy new subscription plan",
    }
  }

  const isQueued =
    isBackgroundEnabled() && isLLMConfigured() && (await getSettings(user.id)).auto_analyze !== "false"

  // Process each file
  await Promise.all(
    files.map(async (file) => {
      if (!(file instanceof File)) {
        return { success: false, error: "Invalid file" }
      }
      const arrayBuffer = await file.arrayBuffer()
      const saved = await ingestUnsortedFile(user, {
        buffer: Buffer.from(arrayBuffer),
        filename: file.name,
        mimetype: file.type,
        metadata: { lastModified: file.lastModified },
      })

      if (isQueued && isReadableByAI(saved.mimetype)) {
        const job = { fileId: saved.id, userId: user.id }
        await moveFile(job, [null], PROCESSING_STATUS.queued)
        await enqueueInvoice(job)
      }
      return saved
    })
  )

  const storageUsed = await getDirectorySize(getUserUploadsDirectory(user))
  await updateUser(user.id, { storageUsed })

  revalidatePath("/unsorted")

  return { success: true, error: null }
}
