-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SettlementStatus" ADD VALUE 'PENDING_APPROVAL';
ALTER TYPE "SettlementStatus" ADD VALUE 'REJECTED';

-- AlterTable
ALTER TABLE "settlements" ADD COLUMN     "rejection_reason" VARCHAR(255),
ADD COLUMN     "reviewed_at" TIMESTAMPTZ,
ADD COLUMN     "reviewed_by_id" UUID,
ADD COLUMN     "submitted_at" TIMESTAMPTZ,
ADD COLUMN     "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed settlements:approve permission and assign to ADMIN role (idempotent)
INSERT INTO "permissions" ("code", "description")
VALUES ('settlements:approve', 'Approve, reject, or void posted settlements')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r.name = 'ADMIN' AND p.code = 'settlements:approve'
ON CONFLICT DO NOTHING;