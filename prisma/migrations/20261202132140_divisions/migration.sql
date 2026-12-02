-- CreateTable
CREATE TABLE "Division" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "estateId" TEXT NOT NULL,
    "asistenId" TEXT,

    CONSTRAINT "Division_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Division_code_key" ON "Division"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Division_asistenId_key" ON "Division"("asistenId");

-- AddForeignKey
ALTER TABLE "Division" ADD CONSTRAINT "Division_estateId_fkey" FOREIGN KEY ("estateId") REFERENCES "Estate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Division" ADD CONSTRAINT "Division_asistenId_fkey" FOREIGN KEY ("asistenId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
