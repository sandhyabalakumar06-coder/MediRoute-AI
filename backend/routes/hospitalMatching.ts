import express, { Request, Response } from "express";
import prisma from "../prisma";
import authMiddleware from "../middleware/authMiddleware";
import {
  getRoadRoute,
  isValidCoordinate,
} from "../services/routeService";

const router = express.Router();

interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: string;
  };
}

type Specialty =
  | "cardiology"
  | "neurology"
  | "orthopedics"
  | "trauma"
  | null;

interface MatchingWeights {
  emergencyDepartment: number;
  specialistMatch: number;
  icuAvailability: number;
  generalBedAvailability: number;
  distance: number;
}

const VERIFICATION_VALIDITY_MINUTES = 30;

// ------------------------------------
// 1. SPECIALTY IDENTIFICATION
// ------------------------------------

function identifySpecialty(symptoms: string): Specialty {
  const text = symptoms.toLowerCase();

  if (
    text.includes("chest pain") ||
    text.includes("heart") ||
    text.includes("cardiac")
  ) {
    return "cardiology";
  }

  if (
    text.includes("head injury") ||
    text.includes("seizure") ||
    text.includes("stroke")
  ) {
    return "neurology";
  }

  if (
    text.includes("fracture") ||
    text.includes("bone injury") ||
    text.includes("accident")
  ) {
    return "orthopedics";
  }

  if (
    text.includes("major injury") ||
    text.includes("trauma")
  ) {
    return "trauma";
  }

  return null;
}

// ------------------------------------
// 2. SPECIALIST AVAILABILITY
// ------------------------------------

function hasRequiredSpecialty(
  hospital: {
    hasCardiology: boolean;
    hasNeurology: boolean;
    hasOrthopedics: boolean;
    hasTraumaCare: boolean;
  },
  specialty: Specialty
): boolean | null {
  if (!specialty) return null;

  switch (specialty) {
    case "cardiology":
      return hospital.hasCardiology;

    case "neurology":
      return hospital.hasNeurology;

    case "orthopedics":
      return hospital.hasOrthopedics;

    case "trauma":
      return hospital.hasTraumaCare;

    default:
      return null;
  }
}

// ------------------------------------
// 3. EMERGENCY-BASED WEIGHTS
// ------------------------------------

function getMatchingWeights(
  severity: string
): MatchingWeights {
  if (
    severity === "CRITICAL" ||
    severity === "HIGH"
  ) {
    return {
      emergencyDepartment: 20,
      specialistMatch: 30,
      icuAvailability: 25,
      generalBedAvailability: 5,
      distance: 20,
    };
  }

  return {
    emergencyDepartment: 20,
    specialistMatch: 25,
    icuAvailability: 15,
    generalBedAvailability: 15,
    distance: 25,
  };
}

// ------------------------------------
// 4. DISTANCE SCORING
// ------------------------------------

function calculateDistanceScore(
  distance: number,
  maximumPoints: number
): number {
  const maximumDistance = 100;

  const safeDistance = Math.max(0, distance);

  const score =
    maximumPoints *
    (1 - safeDistance / maximumDistance);

  return Math.max(0, Number(score.toFixed(2)));
}

// ------------------------------------
// 5. GENERAL BED SCORING
// ------------------------------------

function calculateBedScore(
  availableBeds: number,
  maximumPoints: number
): number {
  const safeBeds = Math.max(0, availableBeds);

  return Number(
    (
      Math.min(safeBeds / 50, 1) *
      maximumPoints
    ).toFixed(2)
  );
}

// ------------------------------------
// 6. ICU SCORING
// ------------------------------------

function calculateIcuScore(
  availableIcuBeds: number,
  maximumPoints: number
): number {
  const safeBeds = Math.max(0, availableIcuBeds);

  return Number(
    (
      Math.min(safeBeds / 10, 1) *
      maximumPoints
    ).toFixed(2)
  );
}

// ------------------------------------
// 7. HOSPITAL MATCHING API
// ------------------------------------

router.get(
  "/recommend/:emergencyId",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }


      if (!["PATIENT", "FAMILY", "ADMIN"].includes(user.role)) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to access hospital matching data",
        });
      }

      const emergencyId = String(
        req.params.emergencyId
      );

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(emergencyId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid emergency ID format",
        });
      }

      // FIND EMERGENCY

      const emergency =
        await prisma.emergencyRequest.findUnique({
          where: {
            id: emergencyId,
          },
        });

      if (!emergency) {
        return res.status(404).json({
          success: false,
          message: "Emergency request not found",
        });
      }

      // AUTHORIZATION

      if (
        emergency.patientId !== user.userId &&
        user.role !== "ADMIN"
      ) {
        return res.status(403).json({
          success: false,
          message: "You cannot access this emergency",
        });
      }
     // VALIDATE EMERGENCY GPS

if (
  !isValidCoordinate(
    emergency.latitude,
    emergency.longitude
  )
) {
  return res.status(422).json({
    success: false,
    message: "Emergency location contains invalid GPS coordinates",
  });
}
      // FETCH HOSPITALS

      const hospitals =
        await prisma.hospital.findMany({
          where: {
            isActive: true,
            emergencyCapable: true,
            hasEmergencyDepartment: true,
          },
          include: {
            availabilityVerifiedBy: {
              select: {
                name: true,
              },
            },
          },
        });

      if (hospitals.length === 0) {
        return res.status(404).json({
          success: false,
          message: "No eligible emergency hospitals found",
        });
      }
     // EXCLUDE HOSPITALS WITH INVALID GPS

const validHospitals = hospitals.filter((hospital) =>
  isValidCoordinate(
    hospital.latitude,
    hospital.longitude
  )
);

const excludedHospitalsCount =
  hospitals.length - validHospitals.length;

if (validHospitals.length === 0) {
  return res.status(404).json({
    success: false,
    message: "No eligible hospitals with valid GPS coordinates found",
  });
}

if (excludedHospitalsCount > 0) {
  console.warn(
    `${excludedHospitalsCount} hospitals excluded due to invalid GPS coordinates`
  );
}
      const symptoms = emergency.symptoms || "";

      const severity = (
        emergency.severity || "UNASSESSED"
      ).toUpperCase();

      const requiredSpecialty =
        identifySpecialty(symptoms);

      const weights = getMatchingWeights(severity);

      // ------------------------------------
      // ASYNC HOSPITAL MATCHING
      // ------------------------------------

      const recommendations = await Promise.all(
        validHospitals.map(async (hospital) => {

          // ROAD ROUTE

          const route = await getRoadRoute(
            emergency.latitude,
            emergency.longitude,
            hospital.latitude,
            hospital.longitude
          );

          const distance = route.distanceKm;

          const reasons: string[] = [];
          const warnings: string[] = [];

          const scoreBreakdown = {
            emergencyDepartment: 0,
            specialistMatch: 0,
            icuAvailability: 0,
            generalBedAvailability: 0,
            distance: 0,
          };

          // ------------------------------------
          // A. AVAILABILITY VERIFICATION
          // ------------------------------------

          const now = new Date();

          const verifiedAt =
            hospital.availabilityVerifiedAt;

          const verificationAgeMinutes =
            verifiedAt
              ? Math.max(
                  0,
                  (now.getTime() -
                    verifiedAt.getTime()) /
                    60000
                )
              : null;

          const isVerificationFresh =
            hospital.availabilityStatus === "VERIFIED" &&
            verifiedAt !== null &&
            verificationAgeMinutes !== null &&
            verificationAgeMinutes <=
              VERIFICATION_VALIDITY_MINUTES;

          let availabilityConfidence: string;

          if (
            hospital.availabilityStatus ===
            "UNAVAILABLE"
          ) {
            availabilityConfidence = "UNAVAILABLE";

            warnings.push(
              "Hospital staff reported no available beds."
            );
          } else if (isVerificationFresh) {
            availabilityConfidence = "VERIFIED_CURRENT";

            reasons.push(
              "Bed availability was verified by hospital staff within the last 30 minutes."
            );
          } else if (
            hospital.availabilityStatus === "VERIFIED"
          ) {
            availabilityConfidence = "STALE";

            warnings.push(
              "Hospital bed verification has expired. Current availability must be reconfirmed."
            );
          } else {
            availabilityConfidence = "PENDING";

            warnings.push(
              "Hospital bed availability has not yet been verified by hospital staff."
            );
          }

          const effectiveAvailableBeds =
            isVerificationFresh
              ? hospital.availableBeds
              : 0;

          const effectiveAvailableIcuBeds =
            isVerificationFresh
              ? hospital.availableIcuBeds
              : 0;

          // ------------------------------------
          // B. EMERGENCY DEPARTMENT
          // ------------------------------------

          scoreBreakdown.emergencyDepartment =
            weights.emergencyDepartment;

          reasons.push(
            "Emergency department capability is recorded."
          );

          // ------------------------------------
          // C. SPECIALIST MATCHING
          // ------------------------------------

          const specialistMatch =
            hasRequiredSpecialty(
              hospital,
              requiredSpecialty
            );

          if (specialistMatch === true) {
            scoreBreakdown.specialistMatch =
              weights.specialistMatch;

            reasons.push(
              `${requiredSpecialty} capability is recorded.`
            );
          } else if (specialistMatch === false) {
            scoreBreakdown.specialistMatch = 0;

            warnings.push(
              `Required ${requiredSpecialty} capability is not recorded.`
            );
          } else {
            scoreBreakdown.specialistMatch =
              weights.specialistMatch / 2;

            reasons.push(
              "No specific specialist requirement identified; neutral points applied."
            );
          }

          // ------------------------------------
          // D. ICU AVAILABILITY
          // ------------------------------------

          const icuScore = calculateIcuScore(
            effectiveAvailableIcuBeds,
            weights.icuAvailability
          );

          scoreBreakdown.icuAvailability = icuScore;

          if (isVerificationFresh) {
            if (effectiveAvailableIcuBeds > 0) {
              reasons.push(
                `${effectiveAvailableIcuBeds} ICU beds were recently reported as available.`
              );
            } else {
              warnings.push(
                "No ICU beds were reported as available in the latest verification."
              );
            }
          } else {
            warnings.push(
              "ICU availability is not currently verified."
            );
          }

          // ------------------------------------
          // E. GENERAL BED AVAILABILITY
          // ------------------------------------

          const bedScore = calculateBedScore(
            effectiveAvailableBeds,
            weights.generalBedAvailability
          );

          scoreBreakdown.generalBedAvailability =
            bedScore;

          if (
            isVerificationFresh &&
            effectiveAvailableBeds > 0
          ) {
            reasons.push(
              `${effectiveAvailableBeds} general beds were recently reported as available.`
            );
          } else {
            warnings.push(
              "General bed availability is not currently confirmed."
            );
          }

          if (
            (severity === "CRITICAL" ||
              severity === "HIGH") &&
            effectiveAvailableIcuBeds <= 0
          ) {
            warnings.push(
              "Higher-acuity emergency: current ICU availability is not confirmed. Contact the hospital immediately."
            );
          }

          // ------------------------------------
          // F. DISTANCE SCORING
          // ------------------------------------

          const distanceScore =
            calculateDistanceScore(
              distance,
              weights.distance
            );

          scoreBreakdown.distance = distanceScore;

          if (route.routingMethod === "OSRM") {
            reasons.push(
              `Hospital road distance is ${distance.toFixed(2)} km.`
            );
          } else {
            reasons.push(
              `Hospital straight-line distance is ${distance.toFixed(2)} km.`
            );

            warnings.push(
              "Road routing unavailable. Straight-line distance is being used as a fallback."
            );
          }

          // ------------------------------------
          // G. TRAVEL TIME
          // ------------------------------------

          const estimatedTravelTimeMinutes =
            route.routingMethod === "OSRM"
              ? route.durationMinutes
              : null;

          if (estimatedTravelTimeMinutes !== null) {
            reasons.push(
              `Estimated routing duration is ${estimatedTravelTimeMinutes} minutes.`
            );
          }

          // ------------------------------------
          // H. FINAL SCORE
          // ------------------------------------

          const totalScore =
            scoreBreakdown.emergencyDepartment +
            scoreBreakdown.specialistMatch +
            scoreBreakdown.icuAvailability +
            scoreBreakdown.generalBedAvailability +
            scoreBreakdown.distance;

          const score = Math.min(
            100,
            Math.round(totalScore)
          );

          // ------------------------------------
          // I. AVAILABILITY STATUS
          // ------------------------------------

          let availabilityStatus: string;

          if (
            hospital.availabilityStatus ===
            "UNAVAILABLE"
          ) {
            availabilityStatus = "UNAVAILABLE";
          } else if (!isVerificationFresh) {
            availabilityStatus = "UNVERIFIED";
          } else if (
            effectiveAvailableBeds > 0 &&
            effectiveAvailableIcuBeds > 0
          ) {
            availabilityStatus =
              "GENERAL_AND_ICU_BEDS_RECORDED";
          } else if (effectiveAvailableBeds > 0) {
            availabilityStatus =
              "GENERAL_BEDS_RECORDED";
          } else if (
            effectiveAvailableIcuBeds > 0
          ) {
            availabilityStatus =
              "ICU_BEDS_RECORDED";
          } else {
            availabilityStatus = "NO_BEDS_RECORDED";
          }

          // ------------------------------------
          // J. RESULT
          // ------------------------------------

          return {
            hospitalId: hospital.id,

            hospitalName: hospital.name,

            address: hospital.address,

            city: hospital.city,

            distanceKm: distance,

            roadDistanceKm:
              route.routingMethod === "OSRM"
                ? distance
                : null,

            estimatedTravelTimeMinutes,

            routingMethod: route.routingMethod,

            severity,

            severityScore: emergency.severityScore,

                       availableBeds: isVerificationFresh
              ? hospital.availableBeds
              : null,

            availableIcuBeds: isVerificationFresh
              ? hospital.availableIcuBeds
              : null,

            verifiedAvailableBeds: isVerificationFresh
              ? hospital.availableBeds
              : null,

            verifiedAvailableIcuBeds: isVerificationFresh
              ? hospital.availableIcuBeds
              : null,

            availabilityStatus,

            availabilityConfidence,

            verificationAgeMinutes:
              verificationAgeMinutes !== null
                ? Number(
                    verificationAgeMinutes.toFixed(2)
                  )
                : null,

            availabilityVerifiedAt: verifiedAt,

            availabilityVerifiedBy:
              hospital.availabilityVerifiedBy?.name ??
              null,

            verificationValidityMinutes:
              VERIFICATION_VALIDITY_MINUTES,

            emergencyDepartment:
              hospital.hasEmergencyDepartment,

            emergencyCapable:
              hospital.emergencyCapable,

            capabilities: {
              cardiology: hospital.hasCardiology,
              neurology: hospital.hasNeurology,
              orthopedics: hospital.hasOrthopedics,
              traumaCare: hospital.hasTraumaCare,
            },

            matchedSpecialty: requiredSpecialty,

            specialistAvailable: specialistMatch,

            score,

            scoreBreakdown,

            reasons,

            warnings,
          };
        })
      );

      // ------------------------------------
      // HOSPITAL RANKING
      // ------------------------------------

      recommendations.sort((a, b) => {

        if (b.score !== a.score) {
          return b.score - a.score;
        }

        if (a.distanceKm !== b.distanceKm) {
          return a.distanceKm - b.distanceKm;
        }

        const aIcuBeds =
          a.verifiedAvailableIcuBeds ?? 0;

        const bIcuBeds =
          b.verifiedAvailableIcuBeds ?? 0;

        if (aIcuBeds !== bIcuBeds) {
          return bIcuBeds - aIcuBeds;
        }

        const aGeneralBeds =
          a.verifiedAvailableBeds ?? 0;

        const bGeneralBeds =
          b.verifiedAvailableBeds ?? 0;

        if (aGeneralBeds !== bGeneralBeds) {
          return bGeneralBeds - aGeneralBeds;
        }

        return a.hospitalName.localeCompare(
          b.hospitalName
        );
      });

      // ------------------------------------
      // K. SMART HOSPITAL RECOMMENDATION HISTORY
      // ------------------------------------

      let historySaved = false;

      try {
        const DISTANCE_CHANGE_THRESHOLD = 0.1;

        const previousHistory =
          await prisma.hospitalRecommendationHistory.findMany({
            where: {
              emergencyId: emergency.id,
            },
            distinct: ["hospitalId"],
            orderBy: {
              createdAt: "desc",
            },
          });

        const previousMap = new Map(
          previousHistory.map((item) => [
            item.hospitalId,
            item,
          ])
        );

        const currentHospitalIds = new Set(
          recommendations.map((hospital) => hospital.hospitalId)
        );

        const hospitalSetChanged =
          recommendations.length !== previousHistory.length ||
          previousHistory.some(
            (item) => !currentHospitalIds.has(item.hospitalId)
          );

        const hasMeaningfulChange =
          hospitalSetChanged ||
          recommendations.some((hospital, index) => {
            const previous = previousMap.get(
              hospital.hospitalId
            );

            // New hospital recommendation
            if (!previous) {
              return true;
            }

            const currentVerifiedAt =
              hospital.availabilityVerifiedAt?.getTime() ?? null;

            const previousVerifiedAt =
              previous.verifiedAt?.getTime() ?? null;

            const previousDistance =
              previous.distanceKm ?? null;

            const currentDistance =
              hospital.distanceKm ?? null;

            const distanceChanged =
              previousDistance === null ||
              currentDistance === null
                ? previousDistance !== currentDistance
                : Math.abs(
                    previousDistance - currentDistance
                  ) >= DISTANCE_CHANGE_THRESHOLD;

            // Save only meaningful changes
            return (
              previous.rank !== index + 1 ||

              previous.score !== hospital.score ||

              distanceChanged ||

              previous.availableBeds !==
                hospital.verifiedAvailableBeds ||

              previous.availableIcuBeds !==
                hospital.verifiedAvailableIcuBeds ||

              previous.availabilityStatus !==
                hospital.availabilityConfidence ||

              previousVerifiedAt !== currentVerifiedAt
            );
          });

        if (hasMeaningfulChange) {
          await prisma.hospitalRecommendationHistory.createMany({
            data: recommendations.map((hospital, index) => ({
              emergencyId: emergency.id,
              hospitalId: hospital.hospitalId,
              rank: index + 1,
              score: hospital.score,
              distanceKm: hospital.distanceKm,
              availableBeds:
                hospital.verifiedAvailableBeds,
              availableIcuBeds:
                hospital.verifiedAvailableIcuBeds,
              availabilityStatus:
                hospital.availabilityConfidence,
              verifiedAt:
                hospital.availabilityVerifiedAt,
            })),
          });

          historySaved = true;

          console.log(
            "Smart recommendation snapshot saved:",
            emergency.id
          );
        } else {
          console.log(
            "No meaningful recommendation changes. Snapshot skipped."
          );
        }
      } catch (historyError) {
        console.error(
          "Smart recommendation history saving failed:",
          historyError
        );
      }
      // ------------------------------------
      // API RESPONSE
      // ------------------------------------

      return res.status(200).json({
        success: true,

        emergency: {
          id: emergency.id,
          symptoms: emergency.symptoms,
          severity: emergency.severity,
          severityScore: emergency.severityScore,

          location: {
            latitude: emergency.latitude,
            longitude: emergency.longitude,
          },
        },

        matchingInformation: {
          requiredSpecialty,
          severity,

          matchingMethod:
            "Emergency-aware rule-based weighted hospital suitability scoring",

          distanceMethod:
            "OSRM road routing with Haversine fallback",

          distanceScoring:
            "Gradual linear scoring up to 100 km",

          travelTimeMethod:
            "OSRM estimated route duration when available",

          availabilityVerification:
            "Only recently verified hospital bed counts contribute to bed availability scoring.",

          verificationValidityMinutes:
            VERIFICATION_VALIDITY_MINUTES,

          maximumScore: 100,

          weights,

          rankingMethod:
            "Suitability score, shortest available route distance, recently verified ICU beds, recently verified general beds, then alphabetical hospital name",

          routingDisclaimer:
            "OSRM duration is an estimate and does not include guaranteed live traffic or ambulance conditions.",
        },

        count: recommendations.length,

        historySaved,

        recommendations,

        note:
          "This is an experimental rule-based decision-support prototype, not a clinically validated AI system. Hospital availability is staff-reported information, not independently confirmed live availability. Verification expires after 30 minutes. Contact hospitals directly before relying on bed information. A high score does not guarantee treatment, admission, hospital acceptance, or ambulance dispatch. Do not delay emergency care based on these recommendations.",
      });
    } catch (error) {
      console.error(
        "Hospital Matching Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Unable to recommend hospitals",
      });
    }
  }
);

// ------------------------------------
// L. PATIENT HOSPITAL RECOMMENDATION HISTORY
// ------------------------------------

router.get(
  "/history/:emergencyId",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }


      if (!["PATIENT", "FAMILY", "ADMIN"].includes(user.role)) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to access hospital matching history",
        });
      }

      const emergencyId = String(
        req.params.emergencyId
      );

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(emergencyId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid emergency ID format",
        });
      }

      // FIND EMERGENCY

      const emergency =
        await prisma.emergencyRequest.findUnique({
          where: {
            id: emergencyId,
          },
          select: {
            id: true,
            patientId: true,
            symptoms: true,
            severity: true,
            createdAt: true,
          },
        });

      if (!emergency) {
        return res.status(404).json({
          success: false,
          message: "Emergency request not found",
        });
      }

      // AUTHORIZATION

      if (
        emergency.patientId !== user.userId &&
        user.role !== "ADMIN"
      ) {
        return res.status(403).json({
          success: false,
          message: "You cannot access this history",
        });
      }

      // FETCH HISTORY

      const history =
        await prisma.hospitalRecommendationHistory.findMany({
          where: {
            emergencyId: emergency.id,
          },
          include: {
            hospital: {
              select: {
                name: true,
                address: true,
                city: true,
              },
            },
          },
          orderBy: {
            createdAt: "desc",
          },
        });

      return res.status(200).json({
        success: true,

        emergency: {
          id: emergency.id,
          symptoms: emergency.symptoms,
          severity: emergency.severity,
          createdAt: emergency.createdAt,
        },

        totalSnapshots: history.length,

        history: history.map((item) => ({
          id: item.id,

          hospitalId: item.hospitalId,

          hospitalName: item.hospital.name,

          address: item.hospital.address,

          city: item.hospital.city,

          rank: item.rank,

          score: item.score,

          distanceKm: item.distanceKm,

          availableBeds: item.availableBeds,

          availableIcuBeds: item.availableIcuBeds,

          availabilityStatus:
            item.availabilityStatus,

          verifiedAt: item.verifiedAt,

          recordedAt: item.createdAt,
        })),

        note:
          "This history contains previously recorded recommendation snapshots. Hospital availability is staff-reported and may have changed since each snapshot.",
      });
    } catch (error) {
      console.error(
        "Recommendation History Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Unable to retrieve recommendation history",
      });
    }
  }
);

export default router;
