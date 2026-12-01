-- AlterTable: breaking alerts need an operator-approved feed. New and existing feeds start untrusted.
ALTER TABLE "Feed" ADD COLUMN "trustedForBreakingAlerts" BOOLEAN NOT NULL DEFAULT false;
