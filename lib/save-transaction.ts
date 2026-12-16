import { getTransactionFileUploadPath, getUserUploadsDirectory, safePathJoin } from "@/lib/files"
import { updateFile } from "@/models/files"
import { createTransaction, TransactionData, updateTransactionFiles } from "@/models/transactions"
import { File, Transaction, User } from "@/prisma/client"
import { mkdir, rename } from "fs/promises"
import path from "path"

/** Creates the transaction and moves the file out of "unsorted". Used by the review page and the worker. */
export async function saveFileAsTransaction(user: User, file: File, data: TransactionData): Promise<Transaction> {
  const transaction = await createTransaction(user.id, data)

  // Move file to processed location
  const userUploadsDirectory = getUserUploadsDirectory(user)
  const originalFileName = path.basename(file.path)
  const newRelativeFilePath = getTransactionFileUploadPath(file.id, originalFileName, transaction)

  const oldFullFilePath = safePathJoin(userUploadsDirectory, file.path)
  const newFullFilePath = safePathJoin(userUploadsDirectory, newRelativeFilePath)
  await mkdir(path.dirname(newFullFilePath), { recursive: true })
  await rename(path.resolve(oldFullFilePath), path.resolve(newFullFilePath))

  await updateFile(file.id, user.id, {
    path: newRelativeFilePath,
    isReviewed: true,
    processingStatus: null,
    processingNote: null,
  })
  await updateTransactionFiles(transaction.id, user.id, [file.id])

  return transaction
}
