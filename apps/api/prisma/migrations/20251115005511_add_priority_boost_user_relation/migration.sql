/*
  Warnings:

  - You are about to drop the column `manualPriorityBoostedBy` on the `Ticket` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Ticket" DROP COLUMN "manualPriorityBoostedBy",
ADD COLUMN     "manualPriorityBoostedById" TEXT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_manualPriorityBoostedById_fkey" FOREIGN KEY ("manualPriorityBoostedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
