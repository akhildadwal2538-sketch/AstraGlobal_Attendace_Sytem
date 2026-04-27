-- Add soft delete column to users table
ALTER TABLE "users" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- Create index on deleted_at for faster queries
CREATE INDEX "users_deleted_at_idx" ON "users"("deleted_at");

-- Add cascade delete constraints
-- Note: Prisma handles this through the schema, so these are for documentation
-- In PostgreSQL with Prisma, the cascade behavior is enforced at the ORM level
