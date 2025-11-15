-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "manualPriorityBoostReason" TEXT,
ADD COLUMN     "manualPriorityBoostedAt" TIMESTAMP(3),
ADD COLUMN     "manualPriorityBoostedBy" TEXT;
