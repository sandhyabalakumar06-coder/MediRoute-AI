-- CreateTable
CREATE TABLE "HospitalRecommendationHistory" (
    "id" TEXT NOT NULL,
    "emergencyId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "distanceKm" DOUBLE PRECISION,
    "availableBeds" INTEGER,
    "availableIcuBeds" INTEGER,
    "availabilityStatus" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HospitalRecommendationHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HospitalRecommendationHistory_emergencyId_createdAt_idx" ON "HospitalRecommendationHistory"("emergencyId", "createdAt");

-- CreateIndex
CREATE INDEX "HospitalRecommendationHistory_hospitalId_createdAt_idx" ON "HospitalRecommendationHistory"("hospitalId", "createdAt");

-- AddForeignKey
ALTER TABLE "HospitalRecommendationHistory" ADD CONSTRAINT "HospitalRecommendationHistory_emergencyId_fkey" FOREIGN KEY ("emergencyId") REFERENCES "EmergencyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HospitalRecommendationHistory" ADD CONSTRAINT "HospitalRecommendationHistory_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE;
