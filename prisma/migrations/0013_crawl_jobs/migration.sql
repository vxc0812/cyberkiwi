-- CreateEnum
CREATE TYPE "CrawlMode" AS ENUM ('ARTICLE_RESOLUTION', 'ADVISORY_INDEX', 'SITEMAP', 'DYNAMIC_ADVISORY');

-- CreateEnum
CREATE TYPE "CrawlJobState" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'BLOCKED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CrawlAttemptState" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED', 'BLOCKED');

-- CreateTable
CREATE TABLE "CrawlJob" (
    "id" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "articleId" UUID,
    "targetUrl" TEXT NOT NULL,
    "mode" "CrawlMode" NOT NULL,
    "state" "CrawlJobState" NOT NULL DEFAULT 'QUEUED',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "depth" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "permissionSnapshot" JSONB NOT NULL,
    "lastErrorCode" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrawlJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrawlAttempt" (
    "id" UUID NOT NULL,
    "jobId" UUID NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "state" "CrawlAttemptState" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "responseStatus" INTEGER,
    "finalUrl" TEXT,
    "parserVersion" TEXT,
    "contentHash" TEXT,
    "bytesRead" INTEGER,
    "errorCode" TEXT,
    "retentionDecision" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrawlAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CrawlJob_state_nextAttemptAt_priority_idx" ON "CrawlJob"("state", "nextAttemptAt", "priority");
CREATE INDEX "CrawlJob_sourceId_state_idx" ON "CrawlJob"("sourceId", "state");
CREATE INDEX "CrawlJob_articleId_idx" ON "CrawlJob"("articleId");
CREATE INDEX "CrawlJob_targetUrl_idx" ON "CrawlJob"("targetUrl");
CREATE UNIQUE INDEX "CrawlAttempt_jobId_attemptNumber_key" ON "CrawlAttempt"("jobId", "attemptNumber");
CREATE INDEX "CrawlAttempt_jobId_startedAt_idx" ON "CrawlAttempt"("jobId", "startedAt");
CREATE INDEX "CrawlAttempt_state_startedAt_idx" ON "CrawlAttempt"("state", "startedAt");
CREATE INDEX "CrawlAttempt_contentHash_idx" ON "CrawlAttempt"("contentHash");

-- AddForeignKey
ALTER TABLE "CrawlJob" ADD CONSTRAINT "CrawlJob_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CrawlJob" ADD CONSTRAINT "CrawlJob_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CrawlAttempt" ADD CONSTRAINT "CrawlAttempt_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "CrawlJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
