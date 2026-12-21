-- CreateEnum
CREATE TYPE "HospitalResponseStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "hospitalId" TEXT;

-- CreateTable
CREATE TABLE "HospitalResponse" (
    "id" TEXT NOT NULL,
    "emergencyId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "status" "HospitalResponseStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HospitalResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HospitalResponse_emergencyId_idx" ON "HospitalResponse"("emergencyId");

-- CreateIndex
CREATE INDEX "HospitalResponse_hospitalId_idx" ON "HospitalResponse"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "HospitalResponse_emergencyId_hospitalId_key" ON "HospitalResponse"("emergencyId", "hospitalId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HospitalResponse" ADD CONSTRAINT "HospitalResponse_emergencyId_fkey" FOREIGN KEY ("emergencyId") REFERENCES "EmergencyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HospitalResponse" ADD CONSTRAINT "HospitalResponse_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE;
