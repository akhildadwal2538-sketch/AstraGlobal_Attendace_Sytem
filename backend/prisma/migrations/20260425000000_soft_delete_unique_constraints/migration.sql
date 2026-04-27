-- Drop existing unconditional unique constraints
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_employee_id_key";
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_email_key";

-- Create partial unique constraints that only apply to non-deleted records
-- This allows reusing employeeId and email for new employees after soft-delete
CREATE UNIQUE INDEX "users_employee_id_unique_active" ON "users"("employee_id") WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "users_email_unique_active" ON "users"("email") WHERE "deleted_at" IS NULL;
