-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "proof_of_impact";

-- CreateTable
CREATE TABLE "proof_of_impact"."Founder" (
    "id" TEXT NOT NULL,
    "workshopName" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Founder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_of_impact"."Certificate" (
    "id" TEXT NOT NULL,
    "founderId" TEXT NOT NULL,
    "sdgIndicator" TEXT NOT NULL,
    "milestoneDate" TIMESTAMP(3) NOT NULL,
    "coverageAmount" INTEGER,
    "mediaHash" TEXT,
    "txHash" TEXT NOT NULL,
    "chainNetwork" TEXT NOT NULL DEFAULT 'sepolia',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "certificateImageUrl" TEXT,
    "imageHash" TEXT,

    CONSTRAINT "Certificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_of_impact"."StoryMedia" (
    "id" TEXT NOT NULL,
    "certificateId" TEXT NOT NULL,
    "voiceUrl" TEXT NOT NULL,
    "clipUrl" TEXT NOT NULL,
    "milestoneText" TEXT NOT NULL,
    "generatedClipUrl" TEXT,
    "generatedPageSlug" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoryMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proof_of_impact"."Person" (
    "id" TEXT NOT NULL,
    "storyMediaId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "consentPublic" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoryMedia_certificateId_key" ON "proof_of_impact"."StoryMedia"("certificateId");

-- AddForeignKey
ALTER TABLE "proof_of_impact"."Certificate" ADD CONSTRAINT "Certificate_founderId_fkey" FOREIGN KEY ("founderId") REFERENCES "proof_of_impact"."Founder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_of_impact"."StoryMedia" ADD CONSTRAINT "StoryMedia_certificateId_fkey" FOREIGN KEY ("certificateId") REFERENCES "proof_of_impact"."Certificate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proof_of_impact"."Person" ADD CONSTRAINT "Person_storyMediaId_fkey" FOREIGN KEY ("storyMediaId") REFERENCES "proof_of_impact"."StoryMedia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

