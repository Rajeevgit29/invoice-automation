-- AlterTable
ALTER TABLE "files" ADD COLUMN     "processing_note" TEXT,
ADD COLUMN     "processing_status" TEXT;

-- CreateIndex
CREATE INDEX "files_is_reviewed_processing_status_idx" ON "files"("is_reviewed", "processing_status");
