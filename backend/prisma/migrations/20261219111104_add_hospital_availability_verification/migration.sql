-- CreateEnum
CREATE TYPE "HospitalAvailabilityStatus" AS ENUM ('PENDING', 'VERIFIED', 'UNAVAILABLE');

-- AlterTable
ALTER TABLE "Hospital" ADD COLUMN     "availabilityStatus" "HospitalAvailabilityStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "availabilityVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "availabilityVerifiedById" TEXT;

-- CreateIndex
CREATE INDEX "Hospital_availabilityStatus_idx" ON "Hospital"("availabilityStatus");

-- CreateIndex
CREATE INDEX "Hospital_availabilityVerifiedAt_idx" ON "Hospital"("availabilityVerifiedAt");

-- AddForeignKey
ALTER TABLE "Hospital" ADD CONSTRAINT "Hospital_availabilityVerifiedById_fkey" FOREIGN KEY ("availabilityVerifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
