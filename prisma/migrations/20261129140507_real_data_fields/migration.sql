-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "isImported" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Device" ADD COLUMN     "division" TEXT,
ADD COLUMN     "ownership" TEXT;

-- AlterTable
ALTER TABLE "Region" ADD COLUMN     "psm" TEXT;
