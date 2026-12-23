-- Phase 1 Cleanup: Collapse roles to WORKER / BUSINESS_OWNER / ADMIN, remove assignments/payments/staff/shortlisted, add 18+ age check

-- 1. Add 18+ confirmation column to worker_profiles
ALTER TABLE "worker_profiles"
ADD COLUMN IF NOT EXISTS "is_adult_confirmed" BOOLEAN NOT NULL DEFAULT false;

-- 2. Drop out-of-scope tables
DROP TABLE IF EXISTS "payment_adjustments" CASCADE;
DROP TABLE IF EXISTS "payment_records" CASCADE;
DROP TABLE IF EXISTS "assignment_amendments" CASCADE;
DROP TABLE IF EXISTS "assignments" CASCADE;
DROP TABLE IF EXISTS "business_members" CASCADE;

-- 3. Migrate UserRole enum safely
CREATE TYPE "UserRole_new" AS ENUM ('WORKER', 'BUSINESS_OWNER', 'ADMIN');
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "users"
  ALTER COLUMN "role" TYPE "UserRole_new"
  USING (
    CASE "role"::text
      WHEN 'VERIFICATION_ADMIN' THEN 'ADMIN'::"UserRole_new"
      WHEN 'SUPPORT_ADMIN' THEN 'ADMIN'::"UserRole_new"
      WHEN 'SUPER_ADMIN' THEN 'ADMIN'::"UserRole_new"
      WHEN 'BUSINESS_STAFF' THEN 'BUSINESS_OWNER'::"UserRole_new"
      WHEN 'BUSINESS_OWNER' THEN 'BUSINESS_OWNER'::"UserRole_new"
      ELSE 'WORKER'::"UserRole_new"
    END
  );
ALTER TABLE "category_requests"
  ALTER COLUMN "requester_role" TYPE "UserRole_new"
  USING (
    CASE "requester_role"::text
      WHEN 'VERIFICATION_ADMIN' THEN 'ADMIN'::"UserRole_new"
      WHEN 'SUPPORT_ADMIN' THEN 'ADMIN'::"UserRole_new"
      WHEN 'SUPER_ADMIN' THEN 'ADMIN'::"UserRole_new"
      WHEN 'BUSINESS_STAFF' THEN 'BUSINESS_OWNER'::"UserRole_new"
      WHEN 'BUSINESS_OWNER' THEN 'BUSINESS_OWNER'::"UserRole_new"
      ELSE 'WORKER'::"UserRole_new"
    END
  );
DROP TYPE "UserRole";
ALTER TYPE "UserRole_new" RENAME TO "UserRole";
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'WORKER'::"UserRole";

-- 4. Migrate ApplicationStatus enum safely (remove SHORTLISTED)
CREATE TYPE "ApplicationStatus_new" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');
ALTER TABLE "applications" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "applications"
  ALTER COLUMN "status" TYPE "ApplicationStatus_new"
  USING (
    CASE "status"::text
      WHEN 'SHORTLISTED' THEN 'PENDING'::"ApplicationStatus_new"
      ELSE "status"::text::"ApplicationStatus_new"
    END
  );
DROP TYPE "ApplicationStatus";
ALTER TYPE "ApplicationStatus_new" RENAME TO "ApplicationStatus";
ALTER TABLE "applications" ALTER COLUMN "status" SET DEFAULT 'PENDING'::"ApplicationStatus";

-- 5. Migrate ReportTargetType enum safely (remove PAYMENT)
CREATE TYPE "ReportTargetType_new" AS ENUM ('JOB', 'BUSINESS', 'USER', 'CONTACT_INVALID');
DELETE FROM "reports" WHERE "target_type"::text = 'PAYMENT';
ALTER TABLE "reports"
  ALTER COLUMN "target_type" TYPE "ReportTargetType_new"
  USING ("target_type"::text::"ReportTargetType_new");
DROP TYPE "ReportTargetType";
ALTER TYPE "ReportTargetType_new" RENAME TO "ReportTargetType";

-- 6. Drop unused enums
DROP TYPE IF EXISTS "AssignmentStatus";
DROP TYPE IF EXISTS "PaymentStatus";
