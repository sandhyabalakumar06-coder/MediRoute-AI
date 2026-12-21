-- DropIndex
DROP INDEX "User_email_key";

-- AlterTable
ALTER TABLE "Hospital" ADD COLUMN     "availableBeds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "availableIcuBeds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hasCardiology" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hasEmergencyDepartment" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "hasNeurology" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hasOrthopedics" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hasTraumaCare" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "totalBeds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totalIcuBeds" INTEGER NOT NULL DEFAULT 0;
