-- CreateEnum
CREATE TYPE "CaseOutcome" AS ENUM ('KEMBALI', 'BEREDAR', 'BARU');

-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "outcome" "CaseOutcome";
