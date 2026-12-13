-- AlterTable: KTU (Kepala Tata Usaha) per estate. Hanya menambah.
ALTER TABLE "Estate" ADD COLUMN     "ktuId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Estate_ktuId_key" ON "Estate"("ktuId");

-- AddForeignKey
ALTER TABLE "Estate" ADD CONSTRAINT "Estate_ktuId_fkey" FOREIGN KEY ("ktuId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
