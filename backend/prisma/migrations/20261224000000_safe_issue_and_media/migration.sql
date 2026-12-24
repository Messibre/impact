-- CreateEnum
CREATE TYPE "proof_of_impact"."IssueStatus" AS ENUM ('DRAFT', 'SENT', 'ISSUED', 'FAILED');

-- AlterTable
ALTER TABLE "proof_of_impact"."StoryMedia" ADD COLUMN     "generationAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "generationError" TEXT;

-- CreateTable
CREATE TABLE "proof_of_impact"."CertificateIssue" (
    "id" TEXT NOT NULL,
    "status" "proof_of_impact"."IssueStatus" NOT NULL DEFAULT 'DRAFT',
    "requestHash" TEXT NOT NULL,
    "workshopName" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "sdgIndicator" TEXT NOT NULL,
    "milestoneDate" TIMESTAMP(3) NOT NULL,
    "coverageAmount" INTEGER,
    "certificateImageUrl" TEXT,
    "certificateImagePublicId" TEXT,
    "imageHash" TEXT,
    "signerAddress" TEXT,
    "nonce" INTEGER,
    "rawTransaction" TEXT,
    "txHash" TEXT,
    "certificateId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CertificateIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_of_impact"."MediaDeletion" (
    "key" TEXT NOT NULL,
    "deleteAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaDeletion_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "CertificateIssue_txHash_key" ON "proof_of_impact"."CertificateIssue"("txHash");

-- CreateIndex
CREATE UNIQUE INDEX "CertificateIssue_certificateId_key" ON "proof_of_impact"."CertificateIssue"("certificateId");

-- CreateIndex
CREATE INDEX "CertificateIssue_status_idx" ON "proof_of_impact"."CertificateIssue"("status");

-- CreateIndex
CREATE INDEX "MediaDeletion_deleteAfter_idx" ON "proof_of_impact"."MediaDeletion"("deleteAfter");

