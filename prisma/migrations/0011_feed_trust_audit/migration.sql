-- CreateTable
CREATE TABLE "FeedTrustChange" (
    "id" UUID NOT NULL,
    "feedId" UUID NOT NULL,
    "trusted" BOOLEAN NOT NULL,
    "registerId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedTrustChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeedTrustChange_feedId_createdAt_idx" ON "FeedTrustChange"("feedId", "createdAt");

-- AddForeignKey
ALTER TABLE "FeedTrustChange" ADD CONSTRAINT "FeedTrustChange_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "Feed"("id") ON DELETE CASCADE ON UPDATE CASCADE;
