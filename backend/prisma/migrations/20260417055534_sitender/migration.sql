-- CreateEnum
CREATE TYPE "AttendanceUploadStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "attendance_upload_requests" (
    "id" TEXT NOT NULL,
    "requestor_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "upload_date" DATE NOT NULL,
    "status" "AttendanceUploadStatus" NOT NULL DEFAULT 'PENDING',
    "approver_id" TEXT,
    "review_note" TEXT,
    "records_count" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at" TIMESTAMP(3),

    CONSTRAINT "attendance_upload_requests_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "attendance_upload_requests" ADD CONSTRAINT "attendance_upload_requests_requestor_id_fkey" FOREIGN KEY ("requestor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_upload_requests" ADD CONSTRAINT "attendance_upload_requests_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
