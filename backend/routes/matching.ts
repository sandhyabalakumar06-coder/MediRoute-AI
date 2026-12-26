import express, { Request, Response } from "express";
import prisma from "../prisma";
import authMiddleware from "../middleware/authMiddleware";

const router = express.Router();

interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: string;
  };
}

// Calculate distance between two GPS coordinates
function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const earthRadius = 6371;

  const toRadians = (degree: number) =>
    (degree * Math.PI) / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadius * c;
}

// Normalize Express route parameter
function getRouteParam(
  param: string | string[] | undefined
): string {
  return Array.isArray(param) ? param[0] ?? "" : param ?? "";
}

// GET: Recommend nearest available ambulance
router.get(
  "/recommend/:emergencyId",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authenticatedRequest = req as AuthenticatedRequest;

      const userId = authenticatedRequest.user?.userId;
      const role = authenticatedRequest.user?.role;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      if (!["PATIENT", "FAMILY", "ADMIN"].includes(role ?? "")) {
        return res.status(403).json({
          success: false,
          message: "You are not allowed to access ambulance matching",
        });
      }

      // FIX: Normalize emergencyId
      const emergencyId = getRouteParam(req.params.emergencyId);

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(emergencyId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid emergency ID format",
        });
      }

      const emergency = await prisma.emergencyRequest.findFirst({
        where: {
          id: emergencyId,
          ...(role === "ADMIN" ? {} : { patientId: userId }),
        },
      });

      if (!emergency) {
        return res.status(404).json({
          success: false,
          message: "Emergency request not found",
        });
      }

      if (
        !Number.isFinite(emergency.latitude) ||
        !Number.isFinite(emergency.longitude) ||
        emergency.latitude < -90 ||
        emergency.latitude > 90 ||
        emergency.longitude < -180 ||
        emergency.longitude > 180
      ) {
        return res.status(400).json({
          success: false,
          message: "Emergency GPS coordinates are invalid",
        });
      }

      if (emergency.status !== "REQUESTED") {
        return res.status(400).json({
          success: false,
          message: "This emergency is not awaiting ambulance matching",
        });
      }

      const ambulances = await prisma.ambulance.findMany({
        where: {
          isAvailable: true,
          latitude: {
            not: null,
          },
          longitude: {
            not: null,
          },
        },
      });

      const validAmbulances = ambulances.filter((ambulance) => {
        const latitude = ambulance.latitude;
        const longitude = ambulance.longitude;

        return (
          latitude !== null &&
          longitude !== null &&
          Number.isFinite(latitude) &&
          Number.isFinite(longitude) &&
          latitude >= -90 &&
          latitude <= 90 &&
          longitude >= -180 &&
          longitude <= 180
        );
      });

      if (validAmbulances.length === 0) {
        return res.status(404).json({
          success: false,
          message: "No available ambulances with GPS coordinates found",
        });
      }

      const rankedAmbulances = validAmbulances
        .map((ambulance) => ({
          distanceKm: calculateDistance(
            emergency.latitude,
            emergency.longitude,
            ambulance.latitude!,
            ambulance.longitude!
          ),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);

      return res.status(200).json({
        success: true,

        message: "Ambulance recommendations generated successfully",

        emergencyId: emergency.id,

        recommendations: rankedAmbulances.map(
          (ambulance, index) => ({
            rank: index + 1,
            distanceKm: Number(ambulance.distanceKm.toFixed(2)),
          })
        ),

        recommendedAmbulance: {
          rank: 1,
          distanceKm: Number(
            rankedAmbulances[0].distanceKm.toFixed(2)
          ),
        },

        note:
          "Distance is calculated from simulated GPS coordinates. " +
          "It is not road distance or live ETA. " +
          "No ambulance has been dispatched.",
      });
    } catch (error) {
      console.error("Ambulance Matching Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to generate ambulance recommendations",
      });
    }
  }
);

export default router;
