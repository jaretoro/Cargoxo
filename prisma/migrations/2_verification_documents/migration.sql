-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('PERSONAL_ID', 'CAC_CERTIFICATE');

-- CreateEnum
CREATE TYPE "PersonalIdType" AS ENUM ('NIN', 'PASSPORT', 'DRIVERS_LICENCE', 'VOTERS_CARD');

-- AlterTable
ALTER TABLE "LogisticsProfile" ALTER COLUMN "anclaNumber" DROP NOT NULL;

-- CreateTable
CREATE TABLE "VerificationDocument" (
    "id" TEXT NOT NULL,
    "logisticsProfileId" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "idType" "PersonalIdType",
    "storageKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "originalName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VerificationDocument_storageKey_key" ON "VerificationDocument"("storageKey");

-- CreateIndex
CREATE INDEX "VerificationDocument_logisticsProfileId_idx" ON "VerificationDocument"("logisticsProfileId");

-- AddForeignKey
ALTER TABLE "VerificationDocument" ADD CONSTRAINT "VerificationDocument_logisticsProfileId_fkey" FOREIGN KEY ("logisticsProfileId") REFERENCES "LogisticsProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

