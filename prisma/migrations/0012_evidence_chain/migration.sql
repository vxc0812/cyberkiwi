-- CreateTable
CREATE TABLE "EvidenceArtifact" (
    "id" UUID NOT NULL,
    "sourceId" UUID,
    "articleId" UUID,
    "storyId" UUID,
    "kind" TEXT NOT NULL,
    "canonicalUrl" TEXT,
    "providerRecordId" TEXT,
    "title" TEXT,
    "excerpt" TEXT,
    "contentHash" TEXT,
    "language" TEXT,
    "publishedAt" TIMESTAMP(3),
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "permissions" JSONB,
    "retentionState" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EvidenceArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Claim" (
    "id" UUID NOT NULL,
    "storyId" UUID,
    "articleId" UUID,
    "text" TEXT NOT NULL,
    "claimType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'unverified',
    "confidence" DOUBLE PRECISION,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Claim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClaimEvidence" (
    "claimId" UUID NOT NULL,
    "artifactId" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'supports',
    "independentGroup" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimEvidence_pkey" PRIMARY KEY ("claimId", "artifactId")
);

-- CreateTable
CREATE TABLE "VerificationRun" (
    "id" UUID NOT NULL,
    "method" TEXT NOT NULL,
    "provider" TEXT,
    "toolVersion" TEXT,
    "result" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION,
    "checks" JSONB,
    "notes" TEXT,
    "reviewer" TEXT,
    "performedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationClaim" (
    "verificationRunId" UUID NOT NULL,
    "claimId" UUID NOT NULL,
    "result" TEXT,

    CONSTRAINT "VerificationClaim_pkey" PRIMARY KEY ("verificationRunId", "claimId")
);

-- CreateTable
CREATE TABLE "VerificationArtifact" (
    "verificationRunId" UUID NOT NULL,
    "artifactId" UUID NOT NULL,
    "role" TEXT,

    CONSTRAINT "VerificationArtifact_pkey" PRIMARY KEY ("verificationRunId", "artifactId")
);

-- CreateTable
CREATE TABLE "ArchiveSnapshot" (
    "id" UUID NOT NULL,
    "artifactId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "snapshotUrl" TEXT,
    "storageReference" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contentHash" TEXT,
    "availability" TEXT NOT NULL DEFAULT 'unknown',
    "permissions" JSONB,
    "retentionState" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchiveSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TranslationArtifact" (
    "id" UUID NOT NULL,
    "sourceArtifactId" UUID NOT NULL,
    "claimId" UUID,
    "sourceLanguage" TEXT NOT NULL,
    "targetLanguage" TEXT NOT NULL,
    "text" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "qualityState" TEXT NOT NULL DEFAULT 'unreviewed',
    "humanReviewed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TranslationArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeoContext" (
    "id" UUID NOT NULL,
    "storyId" UUID,
    "articleId" UUID,
    "artifactId" UUID,
    "claimId" UUID,
    "scope" TEXT NOT NULL DEFAULT 'event',
    "region" TEXT,
    "countryCode" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "boundingBox" JSONB,
    "precision" TEXT,
    "method" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION,
    "ambiguity" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeoContext_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EvidenceArtifact_sourceId_retrievedAt_idx" ON "EvidenceArtifact"("sourceId", "retrievedAt");
CREATE INDEX "EvidenceArtifact_articleId_idx" ON "EvidenceArtifact"("articleId");
CREATE INDEX "EvidenceArtifact_storyId_idx" ON "EvidenceArtifact"("storyId");
CREATE INDEX "EvidenceArtifact_contentHash_idx" ON "EvidenceArtifact"("contentHash");
CREATE INDEX "EvidenceArtifact_retentionState_idx" ON "EvidenceArtifact"("retentionState");
CREATE INDEX "Claim_storyId_status_idx" ON "Claim"("storyId", "status");
CREATE INDEX "Claim_articleId_status_idx" ON "Claim"("articleId", "status");
CREATE INDEX "Claim_status_updatedAt_idx" ON "Claim"("status", "updatedAt");
CREATE INDEX "ClaimEvidence_artifactId_idx" ON "ClaimEvidence"("artifactId");
CREATE INDEX "VerificationRun_performedAt_idx" ON "VerificationRun"("performedAt");
CREATE INDEX "VerificationRun_result_performedAt_idx" ON "VerificationRun"("result", "performedAt");
CREATE INDEX "VerificationClaim_claimId_idx" ON "VerificationClaim"("claimId");
CREATE INDEX "VerificationArtifact_artifactId_idx" ON "VerificationArtifact"("artifactId");
CREATE INDEX "ArchiveSnapshot_artifactId_capturedAt_idx" ON "ArchiveSnapshot"("artifactId", "capturedAt");
CREATE INDEX "ArchiveSnapshot_provider_capturedAt_idx" ON "ArchiveSnapshot"("provider", "capturedAt");
CREATE INDEX "TranslationArtifact_sourceArtifactId_targetLanguage_idx" ON "TranslationArtifact"("sourceArtifactId", "targetLanguage");
CREATE INDEX "TranslationArtifact_claimId_idx" ON "TranslationArtifact"("claimId");
CREATE INDEX "GeoContext_storyId_scope_idx" ON "GeoContext"("storyId", "scope");
CREATE INDEX "GeoContext_articleId_scope_idx" ON "GeoContext"("articleId", "scope");
CREATE INDEX "GeoContext_countryCode_idx" ON "GeoContext"("countryCode");

-- AddForeignKey
ALTER TABLE "EvidenceArtifact" ADD CONSTRAINT "EvidenceArtifact_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EvidenceArtifact" ADD CONSTRAINT "EvidenceArtifact_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EvidenceArtifact" ADD CONSTRAINT "EvidenceArtifact_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Claim" ADD CONSTRAINT "Claim_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Claim" ADD CONSTRAINT "Claim_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ClaimEvidence" ADD CONSTRAINT "ClaimEvidence_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClaimEvidence" ADD CONSTRAINT "ClaimEvidence_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "EvidenceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerificationClaim" ADD CONSTRAINT "VerificationClaim_verificationRunId_fkey" FOREIGN KEY ("verificationRunId") REFERENCES "VerificationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerificationClaim" ADD CONSTRAINT "VerificationClaim_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerificationArtifact" ADD CONSTRAINT "VerificationArtifact_verificationRunId_fkey" FOREIGN KEY ("verificationRunId") REFERENCES "VerificationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerificationArtifact" ADD CONSTRAINT "VerificationArtifact_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "EvidenceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArchiveSnapshot" ADD CONSTRAINT "ArchiveSnapshot_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "EvidenceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TranslationArtifact" ADD CONSTRAINT "TranslationArtifact_sourceArtifactId_fkey" FOREIGN KEY ("sourceArtifactId") REFERENCES "EvidenceArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TranslationArtifact" ADD CONSTRAINT "TranslationArtifact_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GeoContext" ADD CONSTRAINT "GeoContext_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GeoContext" ADD CONSTRAINT "GeoContext_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GeoContext" ADD CONSTRAINT "GeoContext_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "EvidenceArtifact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GeoContext" ADD CONSTRAINT "GeoContext_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "Claim"("id") ON DELETE SET NULL ON UPDATE CASCADE;
