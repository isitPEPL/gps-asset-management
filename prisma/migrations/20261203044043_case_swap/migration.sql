-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "swapDeviceId" TEXT;

-- AddForeignKey
ALTER TABLE "Case" ADD CONSTRAINT "Case_swapDeviceId_fkey" FOREIGN KEY ("swapDeviceId") REFERENCES "Device"("id") ON DELETE SET NULL ON UPDATE CASCADE;
