-- Add AbsenceType enum
CREATE TYPE "AbsenceType" AS ENUM ('ANNOUNCED', 'UNANOUNCED');

-- Add absence_type column to attendance table
ALTER TABLE "attendance" ADD COLUMN "absence_type" "AbsenceType" NOT NULL DEFAULT 'UNANOUNCED';

-- Create index on absence_type for faster queries
CREATE INDEX "attendance_absence_type_idx" ON "attendance"("absence_type");
