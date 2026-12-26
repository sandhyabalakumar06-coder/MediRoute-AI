import express, { Request, Response } from "express";
import prisma from "../prisma";
import authMiddleware from "../middleware/authMiddleware";
import { sendNotificationToUser } from "../services/notificationService";

const router = express.Router();

interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: string;
  };
}

// ======================================================
// FIND AMBULANCE LINKED TO LOGGED-IN DRIVER
// ======================================================

async function getDriverAmbulance(userId: string) {
  const driver = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      phone: true,
      role: true,
    },
  });

  if (!driver || driver.role !== "AMBULANCE_DRIVER") {
    return null;
  }

  return prisma.ambulance.findFirst({
    where: {
      phone: driver.phone,
    },
    select: {
      id: true,
      vehicleNumber: true,
    },
  });
}

// ======================================================
// SEND PATIENT NOTIFICATION
// ======================================================

async function notifyPatient(
  patientId: string,
  title: string,
  body: string
) {
  try {
    await sendNotificationToUser(patientId, {
      title,
      body,
      url: "/history",
    });
  } catch (error) {
    console.error("Patient notification failed:", error);
  }
}

// ======================================================
// GET: VIEW DRIVER ASSIGNMENTS
// ======================================================

router.get(
  "/my-assignments",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user || user.role !== "AMBULANCE_DRIVER") {
        return res.status(403).json({
          success: false,
          message: "Only ambulance drivers can access this API",
        });
      }

      const ambulance = await getDriverAmbulance(user.userId);

      if (!ambulance) {
        return res.status(404).json({
          success: false,
          message: "No ambulance linked to this driver",
        });
      }

      const assignments = await prisma.emergencyRequest.findMany({
        where: {
          ambulanceId: ambulance.id,
          status: {
            in: ["AMBULANCE_ASSIGNED", "PICKED_UP"],
          },
        },
        select: {
          id: true,
          patientId: true,
          symptoms: true,
          severity: true,
          latitude: true,
          longitude: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          recommendedAction: true,
          severityExplanation: true,
          severityScore: true,

          patient: {
            select: {
              name: true,
              phone: true,
            },
          },

          ambulance: {
            select: {
              id: true,
              vehicleNumber: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return res.status(200).json({
        success: true,
        count: assignments.length,
        assignments,
      });
    } catch (error) {
      console.error("Driver Assignment Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch driver assignments",
      });
    }
  }
);

// ======================================================
// PATCH: UPDATE AMBULANCE GPS LOCATION
// ======================================================

router.patch(
  "/location",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user || user.role !== "AMBULANCE_DRIVER") {
        return res.status(403).json({
          success: false,
          message: "Only ambulance drivers can update GPS location",
        });
      }

      const { latitude, longitude } = req.body;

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
          message: "Valid latitude and longitude are required",
        });
      }

      const ambulance = await getDriverAmbulance(user.userId);

      if (!ambulance) {
        return res.status(404).json({
          success: false,
          message: "No ambulance linked to this driver",
        });
      }

      const activeAssignment =
        await prisma.emergencyRequest.findFirst({
          where: {
            ambulanceId: ambulance.id,
            status: {
              in: ["AMBULANCE_ASSIGNED", "PICKED_UP"],
            },
          },
          orderBy: {
            createdAt: "desc",
          },
          select: {
            id: true,
          },
        });

      if (!activeAssignment) {
        return res.status(409).json({
          success: false,
          message: "No active emergency assignment found",
        });
      }

      const updatedAmbulance = await prisma.$transaction(
        async (tx) => {
          const updated = await tx.ambulance.update({
            where: {
              id: ambulance.id,
            },
            data: {
              latitude,
              longitude,
            },
            select: {
              id: true,
              vehicleNumber: true,
              latitude: true,
              longitude: true,
              updatedAt: true,
            },
          });

          const locationRecord =
            await tx.ambulanceLocation.create({
              data: {
                emergencyId: activeAssignment.id,
                ambulanceId: ambulance.id,
                latitude,
                longitude,
              },
              select: {
                recordedAt: true,
              },
            });

          return {
            ...updated,
            locationRecordedAt: locationRecord.recordedAt,
          };
        }
      );

      return res.status(200).json({
        success: true,
        message: "Ambulance GPS location and history updated successfully",
        ambulance: updatedAmbulance,
      });
    } catch (error) {
      console.error("GPS Location Update Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to update ambulance GPS location",
      });
    }
  }
);

// ======================================================
// PATCH: MARK PATIENT AS PICKED UP
// ======================================================

router.patch(
  "/:emergencyId/pickup",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user || user.role !== "AMBULANCE_DRIVER") {
        return res.status(403).json({
          success: false,
          message: "Only ambulance drivers can update this status",
        });
      }

      const rawEmergencyId = req.params.emergencyId;

      const emergencyId = Array.isArray(rawEmergencyId)
        ? rawEmergencyId[0]
        : rawEmergencyId;

      if (!emergencyId) {
        return res.status(400).json({
          success: false,
          message: "Valid emergency ID is required",
        });
      }

      const ambulance = await getDriverAmbulance(user.userId);

      if (!ambulance) {
        return res.status(404).json({
          success: false,
          message: "No ambulance linked to this driver",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const updated = await tx.emergencyRequest.updateMany({
          where: {
            id: emergencyId,
            ambulanceId: ambulance.id,
            status: "AMBULANCE_ASSIGNED",
          },
          data: {
            status: "PICKED_UP",
          },
        });

        if (updated.count !== 1) {
          throw new Error("PICKUP_NOT_ALLOWED");
        }

        return tx.emergencyRequest.findUnique({
          where: {
            id: emergencyId,
          },
          select: {
            id: true,
            patientId: true,
            status: true,
            updatedAt: true,

            patient: {
              select: {
                name: true,
                phone: true,
              },
            },

            ambulance: {
              select: {
                id: true,
                vehicleNumber: true,
              },
            },
          },
        });
      });

      if (!result) {
        throw new Error("EMERGENCY_NOT_FOUND");
      }

      await notifyPatient(
        result.patientId,
        "Patient Picked Up",
        "The ambulance driver has updated your emergency status to patient picked up."
      );

      return res.status(200).json({
        success: true,
        message: "Patient pickup status updated successfully",
        emergency: result,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "";

      if (message === "PICKUP_NOT_ALLOWED") {
        return res.status(409).json({
          success: false,
          message:
            "Emergency cannot be marked as picked up. Check its current status.",
        });
      }

      if (message === "EMERGENCY_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Emergency request not found",
        });
      }

      console.error("Pickup Update Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to update pickup status",
      });
    }
  }
);

// ======================================================
// PATCH: COMPLETE EMERGENCY JOURNEY
// ======================================================

router.patch(
  "/:emergencyId/complete",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user || user.role !== "AMBULANCE_DRIVER") {
        return res.status(403).json({
          success: false,
          message: "Only ambulance drivers can complete emergencies",
        });
      }

      const rawEmergencyId = req.params.emergencyId;

      const emergencyId = Array.isArray(rawEmergencyId)
        ? rawEmergencyId[0]
        : rawEmergencyId;

      if (!emergencyId) {
        return res.status(400).json({
          success: false,
          message: "Valid emergency ID is required",
        });
      }

      const ambulance = await getDriverAmbulance(user.userId);

      if (!ambulance) {
        return res.status(404).json({
          success: false,
          message: "No ambulance linked to this driver",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const updated = await tx.emergencyRequest.updateMany({
          where: {
            id: emergencyId,
            ambulanceId: ambulance.id,
            status: "PICKED_UP",
          },
          data: {
            status: "COMPLETED",
          },
        });

        if (updated.count !== 1) {
          throw new Error("COMPLETION_NOT_ALLOWED");
        }

        await tx.ambulance.update({
          where: {
            id: ambulance.id,
          },
          data: {
            isAvailable: true,
          },
        });

        return tx.emergencyRequest.findUnique({
          where: {
            id: emergencyId,
          },
          select: {
            id: true,
            patientId: true,
            status: true,
            updatedAt: true,

            patient: {
              select: {
                name: true,
                phone: true,
              },
            },

            ambulance: {
              select: {
                id: true,
                vehicleNumber: true,
              },
            },
          },
        });
      });

      if (!result) {
        throw new Error("EMERGENCY_NOT_FOUND");
      }

      await notifyPatient(
        result.patientId,
        "Emergency Journey Completed",
        "Your ambulance journey has been marked as completed."
      );

      return res.status(200).json({
        success: true,
        message: "Emergency journey completed successfully",
        emergency: result,
        note: "This is a simulated workflow, not a real dispatch or hospital handover.",
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "";

      if (message === "COMPLETION_NOT_ALLOWED") {
        return res.status(409).json({
          success: false,
          message:
            "Patient must be picked up before completing the emergency journey.",
        });
      }

      if (message === "EMERGENCY_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Assigned emergency not found",
        });
      }

      console.error("Completion Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to complete emergency",
      });
    }
  }
);

export default router;