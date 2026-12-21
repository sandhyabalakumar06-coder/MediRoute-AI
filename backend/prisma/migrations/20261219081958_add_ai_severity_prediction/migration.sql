-- AlterTable
ALTER TABLE "EmergencyRequest" ADD COLUMN     "recommendedAction" TEXT,
ADD COLUMN     "severityExplanation" TEXT,
ADD COLUMN     "severityScore" INTEGER;
