-- CreateTable
CREATE TABLE "AmbulanceLocation" (
    "id" TEXT NOT NULL,
    "emergencyId" TEXT NOT NULL,
    "ambulanceId" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AmbulanceLocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AmbulanceLocation_emergencyId_recordedAt_idx" ON "AmbulanceLocation"("emergencyId", "recordedAt");

-- CreateIndex
CREATE INDEX "AmbulanceLocation_ambulanceId_recordedAt_idx" ON "AmbulanceLocation"("ambulanceId", "recordedAt");

-- AddForeignKey
ALTER TABLE "AmbulanceLocation" ADD CONSTRAINT "AmbulanceLocation_emergencyId_fkey" FOREIGN KEY ("emergencyId") REFERENCES "EmergencyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AmbulanceLocation" ADD CONSTRAINT "AmbulanceLocation_ambulanceId_fkey" FOREIGN KEY ("ambulanceId") REFERENCES "Ambulance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
