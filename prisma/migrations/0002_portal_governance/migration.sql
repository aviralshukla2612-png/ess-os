-- Additive Migration: 0002_portal_governance
-- Zero destructive changes. Adds IT Agency Client Portal Governance, Sign-Offs,
-- Invoice Partial Payment/UTR tracking, Portal Access Telemetry, and Early Punch-Out Rejection Reason.

-- ProjectStage: Client sign-off workflow columns
ALTER TABLE "ProjectStage" ADD COLUMN "requiresClientSignOff" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ProjectStage" ADD COLUMN "signOffStatus" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "ProjectStage" ADD COLUMN "signedOffByName" TEXT;
ALTER TABLE "ProjectStage" ADD COLUMN "signedOffAt" DATETIME;
ALTER TABLE "ProjectStage" ADD COLUMN "clientFeedback" TEXT;

-- ProjectDocument: Visibility & Scope of Work (SOW) approval lock columns
ALTER TABLE "ProjectDocument" ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'INTERNAL';
ALTER TABLE "ProjectDocument" ADD COLUMN "approvalStatus" TEXT NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "ProjectDocument" ADD COLUMN "approvedByName" TEXT;
ALTER TABLE "ProjectDocument" ADD COLUMN "approvedAt" DATETIME;
ALTER TABLE "ProjectDocument" ADD COLUMN "lockedVersion" INTEGER;

-- ClientDiscussion: Portal visibility & client acknowledgment columns
ALTER TABLE "ClientDiscussion" ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'CLIENT_VISIBLE';
ALTER TABLE "ClientDiscussion" ADD COLUMN "acknowledgedByName" TEXT;
ALTER TABLE "ClientDiscussion" ADD COLUMN "acknowledgedAt" DATETIME;

-- ChangeRequest: Client digital decision tracking columns
ALTER TABLE "ChangeRequest" ADD COLUMN "clientRespondedByName" TEXT;
ALTER TABLE "ChangeRequest" ADD COLUMN "clientRespondedAt" DATETIME;
ALTER TABLE "ChangeRequest" ADD COLUMN "clientDecisionNote" TEXT;

-- Attendance: Explicit rejection reason for early punch-out workflow
ALTER TABLE "Attendance" ADD COLUMN "punchOutRejectionReason" TEXT;

-- Invoice: Partial payment, UTR/bank reference, tax rate & notes
ALTER TABLE "Invoice" ADD COLUMN "taxRate" REAL NOT NULL DEFAULT 18;
ALTER TABLE "Invoice" ADD COLUMN "paidAmount" REAL NOT NULL DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN "paidAt" DATETIME;
ALTER TABLE "Invoice" ADD COLUMN "paymentMethod" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "transactionReference" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "notes" TEXT;

-- ClientPortalToken: Token label & access telemetry
ALTER TABLE "ClientPortalToken" ADD COLUMN "label" TEXT;
ALTER TABLE "ClientPortalToken" ADD COLUMN "lastAccessedAt" DATETIME;
ALTER TABLE "ClientPortalToken" ADD COLUMN "accessCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable: Immutable Client Approval / Sign-Off Evidentiary Ledger
CREATE TABLE "ClientApproval" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "portalTokenId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityTitle" TEXT NOT NULL,
    "entityVersion" INTEGER,
    "decision" TEXT NOT NULL,
    "signerName" TEXT NOT NULL,
    "signerEmail" TEXT NOT NULL,
    "notes" TEXT,
    "contentSha256" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientApproval_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClientApproval_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndexes
CREATE INDEX "ClientApproval_projectId_createdAt_idx" ON "ClientApproval"("projectId", "createdAt");
CREATE INDEX "ClientApproval_entityType_entityId_idx" ON "ClientApproval"("entityType", "entityId");
CREATE INDEX "ClientApproval_clientId_createdAt_idx" ON "ClientApproval"("clientId", "createdAt");
CREATE INDEX "ClientDiscussion_projectId_date_idx" ON "ClientDiscussion"("projectId", "date");
CREATE INDEX "ChangeRequest_projectId_status_idx" ON "ChangeRequest"("projectId", "status");
