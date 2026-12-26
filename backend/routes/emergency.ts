import express, { Request, Response } from "express";
import prisma from "../prisma";
import authMiddleware from "../middleware/authMiddleware";
import { rateLimit } from "express-rate-limit";
import { predictEmergencySeverity } from "../services/severityService";
import { sendNotificationToUser } from "../services/notificationService";
import {
  getRoadRoute,
  isValidCoordinate,
} from "../services/routeService";

const router = express.Router();

const emergencyRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many emergency requests. Please try again after 15 minutes.",
  },
});

interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: string;
  };
}

const getEmergencyId = (req: Request): string | null => {
  const rawId = req.params.emergencyId;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  if (typeof id !== "string" || !id.trim()) {
    return null;
  }

  return id.trim();
};

// ======================================================
// CREATE EMERGENCY + AUTOMATIC HOSPITAL REQUESTS
// ======================================================

router.post(
  "/request",
  authMiddleware,
  emergencyRequestLimiter,
  async (req: Request, res: Response) => {
    try {
      const authenticatedRequest = req as AuthenticatedRequest;
      const userId = authenticatedRequest.user?.userId;
      const userRole = authenticatedRequest.user?.role;

      const body = req.body ?? {};
      const { symptoms, latitude, longitude } = body;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "User authentication required",
        });
      }

      if (!["PATIENT", "FAMILY"].includes(userRole ?? "")) {
        return res.status(403).json({
          success: false,
          message:
            "Only patients and family members can create emergency requests",
        });
      }

      if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return res.status(400).json({
          success: false,
          message: "Valid GPS coordinates are required",
        });
      }

      if (
        symptoms !== undefined &&
        symptoms !== null &&
        typeof symptoms !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Symptoms must be valid text",
        });
      }
      if (typeof symptoms !== "string" || !symptoms.trim()) {
        return res.status(400).json({
          success: false,
          message: "Please describe your emergency.",
        });
      }

      if (
        typeof symptoms === "string" &&
        symptoms.length > 2000
      ) {
        return res.status(400).json({
          success: false,
          message: "Symptoms cannot exceed 2000 characters",
        });
      }

      let severity = "UNASSESSED";
      let severityScore: number | null = null;

      let severityExplanation =
        "Symptoms were not provided. Emergency severity cannot be assessed.";

      let recommendedAction =
        "Contact a healthcare professional for assessment. If this is an emergency, call 112 in India.";

      if (
        typeof symptoms === "string" &&
        symptoms.trim().length > 0
      ) {
        const prediction = predictEmergencySeverity(symptoms);

        severity = prediction.severity;
        severityScore = prediction.severityScore;
        severityExplanation = prediction.severityExplanation;
        recommendedAction = prediction.recommendedAction;
      }

      // STEP 1: Create emergency

      const emergency = await prisma.emergencyRequest.create({
        data: {
          patientId: userId,
          symptoms:
            typeof symptoms === "string"
              ? symptoms.trim() || null
              : null,
          severity,
          severityScore,
          severityExplanation,
          recommendedAction,
          latitude,
          longitude,
          status: "REQUESTED",
        },
        select: {
          id: true,
          symptoms: true,
          severity: true,
          severityScore: true,
          severityExplanation: true,
          recommendedAction: true,
          latitude: true,
          longitude: true,
          status: true,
          createdAt: true,
        },
      });

      // STEP 2: Find active emergency-capable hospitals

      const hospitals = await prisma.hospital.findMany({
        where: {
          isActive: true,
          emergencyCapable: true,
          hasEmergencyDepartment: true,
        },
        select: {
          id: true,
          name: true,
          staffMembers: {
            where: {
              role: "HOSPITAL_STAFF",
            },
            select: {
              id: true,
            },
          },
        },
      });

      // STEP 3: Create hospital response records

      if (hospitals.length > 0) {
        await prisma.hospitalResponse.createMany({
          data: hospitals.map((hospital) => ({
            emergencyId: emergency.id,
            hospitalId: hospital.id,
            status: "PENDING" as const,
          })),
          skipDuplicates: true,
        });
      }

      // STEP 4: Send notifications to hospital staff

      let notifiedStaffCount = 0;

      for (const hospital of hospitals) {
        for (const staff of hospital.staffMembers) {
          try {
            await sendNotificationToUser(staff.id, {
              title: "New Emergency Request",
              body: `${severity} emergency request received. Please check your hospital dashboard.`,
              url: "/hospital-dashboard",
            });

            notifiedStaffCount++;
          } catch (notificationError) {
            console.error(
              `Hospital staff notification failed for ${staff.id}:`,
              notificationError
            );
          }
        }
      }

      // STEP 5: Send notifications to administrators

      let adminNotificationAttempts = 0;

      try {
        const admins = await prisma.user.findMany({
          where: {
            role: "ADMIN",
          },
          select: {
            id: true,
          },
        });

        for (const admin of admins) {
          try {
            await sendNotificationToUser(admin.id, {
              title: "New Emergency Alert",
              body: `${severity} emergency received. Request ID: ${emergency.id}`,
              url: "/admin-dashboard",
            });

            adminNotificationAttempts++;
          } catch (notificationError) {
            console.error(
              `Admin notification failed for ${admin.id}:`,
              notificationError
            );
          }
        }
      } catch (adminError) {
        console.error(
          "Unable to retrieve administrators for notifications:",
          adminError
        );
      }

      // STEP 6: Send limited response

      return res.status(201).json({
  success: true,
  message: "Emergency request created successfully.",
  emergency,
  aiPrediction: {
    severity,
    severityScore,
    severityExplanation,
    recommendedAction,
  },
});
    } catch (error) {
      console.error("Emergency Request Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to create emergency request",
      });
    }
  }
);

// ======================================================
// GET PATIENT EMERGENCY HISTORY WITH AMBULANCE GPS
// ======================================================

router.get(
  "/my-requests",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authenticatedRequest = req as AuthenticatedRequest;
      const userId = authenticatedRequest.user?.userId;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const userRole = authenticatedRequest.user?.role;

      if (userRole !== "PATIENT" && userRole !== "FAMILY") {
        return res.status(403).json({
          success: false,
          message: "Only patients and family members can access emergency history",
        });
      }
      const emergencies = await prisma.emergencyRequest.findMany({
        where: {
          patientId: userId,
        },

        select: {
          id: true,
          symptoms: true,
          severity: true,
          severityScore: true,
          severityExplanation: true,
          recommendedAction: true,
          latitude: true,
          longitude: true,
          status: true,
          createdAt: true,

          ambulance: {
            select: {
              id: true,
              vehicleNumber: true,
              driverName: true,
              latitude: true,
              longitude: true,
              isAvailable: true,
            },
          },

          hospitalResponses: {
            select: {
              id: true,
              status: true,
              message: true,
              createdAt: true,
              respondedAt: true,

              hospital: {
                select: {
                  id: true,
                  name: true,
                  address: true,
                  city: true,
                },
              },
            },

            orderBy: {
              createdAt: "asc",
            },
          },
        },

        orderBy: {
          createdAt: "desc",
        },
      });

      return res.status(200).json({
        success: true,
        message:
          "Emergency history with hospital responses and ambulance GPS fetched successfully",
        count: emergencies.length,
        emergencies,
      });
    } catch (error) {
      console.error("Emergency History Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch emergency history",
      });
    }
  }
);

// ======================================================
// GET AMBULANCE GPS MOVEMENT HISTORY FOR PATIENT
// ======================================================

router.get(
  "/:emergencyId/locations",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authenticatedRequest = req as AuthenticatedRequest;
      const userId = authenticatedRequest.user?.userId;
      const emergencyId = getEmergencyId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      if (!emergencyId) {
        return res.status(400).json({
          success: false,
          message: "Valid emergency ID is required",
        });
      }

      // Verify emergency belongs to logged-in patient

      const emergency = await prisma.emergencyRequest.findFirst({
        where: {
          id: emergencyId,
          patientId: userId,
        },

        select: {
          id: true,
          status: true,
          ambulanceId: true,

          ambulance: {
            select: {
              vehicleNumber: true,
              driverName: true,
            },
          },
        },
      });

      if (!emergency) {
        return res.status(404).json({
          success: false,
          message: "Emergency request not found",
        });
      }

      if (!emergency.ambulanceId) {
        return res.status(404).json({
          success: false,
          message: "No ambulance assigned to this emergency",
        });
      }

      // Fetch GPS history in chronological order

      const locations = await prisma.ambulanceLocation.findMany({
        where: {
          emergencyId: emergency.id,
          ambulanceId: emergency.ambulanceId,
        },

        orderBy: {
          recordedAt: "asc",
        },

        select: {
          id: true,
          latitude: true,
          longitude: true,
          recordedAt: true,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Ambulance GPS movement history fetched successfully",

        emergency: {
          id: emergency.id,
          status: emergency.status,
        },

        ambulance: emergency.ambulance,

        totalLocations: locations.length,
        locations,
      });
    } catch (error) {
      console.error("Ambulance GPS History Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch ambulance GPS history",
      });
    }
  }
);

// ======================================================
// GET LIVE AMBULANCE ROAD ROUTE TO PATIENT
// ======================================================

router.get(
  "/:emergencyId/route",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authenticatedRequest = req as AuthenticatedRequest;
      const userId = authenticatedRequest.user?.userId;
      const emergencyId = getEmergencyId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      if (!emergencyId) {
        return res.status(400).json({
          success: false,
          message: "Valid emergency ID is required",
        });
      }

      // Fetch emergency belonging to logged-in patient

      const emergency = await prisma.emergencyRequest.findFirst({
        where: {
          id: emergencyId,
          patientId: userId,
        },

        select: {
          id: true,
          latitude: true,
          longitude: true,

          ambulance: {
            select: {
              id: true,
              vehicleNumber: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      });

      if (!emergency) {
        return res.status(404).json({
          success: false,
          message: "Emergency request not found",
        });
      }

      // Check ambulance assignment and GPS

if (
  !emergency.ambulance ||
  emergency.ambulance.latitude === null ||
  emergency.ambulance.longitude === null
) {
  return res.status(404).json({
    success: false,
    message: "Ambulance GPS location is not available",
  });
}

// Validate ambulance GPS coordinates

if (
  !isValidCoordinate(
    emergency.ambulance.latitude,
    emergency.ambulance.longitude
  )
) {
  return res.status(422).json({
    success: false,
    message: "Ambulance GPS coordinates are invalid",
  });
}

// Validate emergency destination GPS

if (
  !isValidCoordinate(
    emergency.latitude,
    emergency.longitude
  )
) {
  return res.status(422).json({
    success: false,
    message: "Emergency destination GPS coordinates are invalid",
  });
}
      // Calculate road route and GeoJSON coordinates using OSRM

      const route = await getRoadRoute(
        emergency.ambulance.latitude,
        emergency.ambulance.longitude,
        emergency.latitude,
        emergency.longitude
      );

      return res.status(200).json({
        success: true,
        message: "Ambulance road route calculated successfully",

        ambulance: {
          vehicleNumber: emergency.ambulance.vehicleNumber,
          latitude: emergency.ambulance.latitude,
          longitude: emergency.ambulance.longitude,
        },

        destination: {
          latitude: emergency.latitude,
          longitude: emergency.longitude,
        },

        route: {
          distanceKm: route.distanceKm,
          durationMinutes: route.durationMinutes,

          etaMinutes:
            route.routingMethod === "OSRM"
              ? route.durationMinutes
              : null,

          routingMethod: route.routingMethod,
          coordinates: route.coordinates,
        },
      });
    } catch (error) {
      console.error("Ambulance Route Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to calculate ambulance route",
      });
    }
  }
);

// ======================================================
// GET SINGLE EMERGENCY STATUS WITH AMBULANCE GPS
// ======================================================

router.get(
  "/:emergencyId/status",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authenticatedRequest = req as AuthenticatedRequest;
      const userId = authenticatedRequest.user?.userId;
      const emergencyId = getEmergencyId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      if (!emergencyId) {
        return res.status(400).json({
          success: false,
          message: "Valid emergency ID is required",
        });
      }

      const emergency = await prisma.emergencyRequest.findFirst({
        where: {
          id: emergencyId,
          patientId: userId,
        },

        select: {
          id: true,
          symptoms: true,
          severity: true,
          severityScore: true,
          severityExplanation: true,
          recommendedAction: true,
          latitude: true,
          longitude: true,
          status: true,
          createdAt: true,

          ambulance: {
            select: {
              id: true,
              vehicleNumber: true,
              driverName: true,
              latitude: true,
              longitude: true,
              isAvailable: true,
            },
          },

          hospitalResponses: {
            select: {
              id: true,
              status: true,
              message: true,
              createdAt: true,
              respondedAt: true,

              hospital: {
                select: {
                  id: true,
                  name: true,
                  address: true,
                  city: true,
                },
              },
            },
          },
        },
      });

      if (!emergency) {
        return res.status(404).json({
          success: false,
          message: "Emergency request not found",
        });
      }

      return res.status(200).json({
        success: true,
        message:
          "Emergency status with ambulance GPS fetched successfully",
        emergency,
      });
    } catch (error) {
      console.error("Emergency Status Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch emergency status",
      });
    }
  }
);

export default router;


