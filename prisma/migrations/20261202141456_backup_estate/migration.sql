-- AlterTable
ALTER TABLE "Device" ADD COLUMN     "backupEstateId" TEXT;

-- AddForeignKey
ALTER TABLE "Device" ADD CONSTRAINT "Device_backupEstateId_fkey" FOREIGN KEY ("backupEstateId") REFERENCES "Estate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
