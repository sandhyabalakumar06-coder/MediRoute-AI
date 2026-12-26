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
// POST: ASSIGN AN AMBULANCE
// ======================================================

router.post(
  "/:emergencyId/assign",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;

      if (!user || user.role !== "ADMIN") {
        return res.status(403).json({
          success: false,
          message: "Only administrators can assign ambulances",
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

      const { ambulanceId } = req.body;

      if (!ambulanceId || typeof ambulanceId !== "string") {
        return res.status(400).json({
          success: false,
          message: "Valid ambulance ID is required",
        });
      }

      // ==================================================
      // DATABASE TRANSACTION
      // ==================================================

      const assignment = await prisma.$transaction(async (tx) => {
        // 1. Check emergency

        const emergency = await tx.emergencyRequest.findUnique({
          where: {
            id: emergencyId,
          },
        });

        if (!emergency) {
          throw new Error("EMERGENCY_NOT_FOUND");
        }

        // 2. Validate emergency status

        if (
          emergency.status !== "ACCEPTED" ||
          emergency.ambulanceId !== null
        ) {
          throw new Error("EMERGENCY_NOT_READY");
        }

        // 3. Check ambulance

        const ambulance = await tx.ambulance.findUnique({
          where: {
            id: ambulanceId,
          },
        });

        if (!ambulance) {
          throw new Error("AMBULANCE_NOT_FOUND");
        }

        if (!ambulance.isAvailable) {
          throw new Error("AMBULANCE_NOT_AVAILABLE");
        }

        // 4. Reserve ambulance

        const ambulanceUpdate = await tx.ambulance.updateMany({
          where: {
            id: ambulanceId,
            isAvailable: true,
          },
          data: {
            isAvailable: false,
          },
        });

        if (ambulanceUpdate.count !== 1) {
          throw new Error("AMBULANCE_NOT_AVAILABLE");
        }

        // 5. Assign ambulance

        const emergencyUpdate = await tx.emergencyRequest.updateMany({
          where: {
            id: emergencyId,
            status: "ACCEPTED",
            ambulanceId: null,
          },
          data: {
            ambulanceId,
            status: "AMBULANCE_ASSIGNED",
          },
        });

        if (emergencyUpdate.count !== 1) {
          throw new Error("EMERGENCY_NOT_READY");
        }

        // 6. Return assignment details

        return tx.emergencyRequest.findUnique({
          where: {
            id: emergencyId,
          },
          select: {
  id: true,
  patientId: true,
  ambulance: {
    select: {
      vehicleNumber: true,
      phone: true,
    },
  },
},
        });
      });

      if (!assignment) {
        throw new Error("ASSIGNMENT_FAILED");
      }

      // ==================================================
      // 7. SEND PATIENT NOTIFICATION
      // ==================================================

      try {
        await sendNotificationToUser(assignment.patientId, {
          title: "Ambulance Assigned",
          body: `Ambulance ${
            assignment.ambulance?.vehicleNumber ?? ""
          } has been assigned to your emergency.`,
          url: "/history",
        });

        console.log("Patient notification sent successfully");
      } catch (notificationError) {
        console.error(
          "Patient notification failed:",
          notificationError
        );
      }

      // ==================================================
      // 8. SEND DRIVER NOTIFICATION
      // ==================================================

      try {
        if (assignment.ambulance?.phone) {
          // Find driver linked to the assigned ambulance

          const driver = await prisma.user.findFirst({
            where: {
              phone: assignment.ambulance.phone,
              role: "AMBULANCE_DRIVER",
            },
          });

          if (driver) {
            await sendNotificationToUser(driver.id, {
              title: "New Emergency Assignment",
              body: `You have been assigned to emergency ${emergencyId}. Ambulance: ${assignment.ambulance.vehicleNumber}. Please check your dashboard.`,
              url: "/driver-dashboard",
            });

            console.log(
              "Driver notification sent successfully:",
              driver.id
            );
          } else {
            console.warn(
              "No driver account found for assigned ambulance."
            );
          }
        } else {
          console.warn(
            "Assigned ambulance does not have a linked phone number."
          );
        }
      } catch (notificationError) {
        console.error(
          "Driver notification failed:",
          notificationError
        );
      }

      // ==================================================
      // 9. SUCCESS RESPONSE
      // ==================================================

      return res.status(200).json({
  success: true,
  message: "Ambulance assigned successfully",
  assignment: {
    id: assignment.id,
    ambulance: {
      vehicleNumber: assignment.ambulance?.vehicleNumber ?? null,
    },
  },
  note:
    "This is a simulated assignment. No real ambulance has been dispatched.",
});
    } catch (error) {
      console.error("Ambulance Assignment Error:", error);

      const errorMessage =
        error instanceof Error ? error.message : "";

      const errors: Record<
        string,
        {
          status: number;
          message: string;
        }
      > = {
        EMERGENCY_NOT_FOUND: {
          status: 404,
          message: "Emergency request not found",
        },

        EMERGENCY_NOT_READY: {
          status: 409,
          message:
            "Emergency must be accepted by a hospital before ambulance assignment.",
        },

        AMBULANCE_NOT_FOUND: {
          status: 404,
          message: "Ambulance not found",
        },

        AMBULANCE_NOT_AVAILABLE: {
          status: 409,
          message: "Ambulance is no longer available",
        },

        ASSIGNMENT_FAILED: {
          status: 500,
          message: "Unable to complete ambulance assignment",
        },
      };

      const knownError = errors[errorMessage];

      if (knownError) {
        return res.status(knownError.status).json({
          success: false,
          message: knownError.message,
        });
      }

      return res.status(500).json({
        success: false,
        message: "Unable to assign ambulance",
      });
    }
  }
);

export default router;