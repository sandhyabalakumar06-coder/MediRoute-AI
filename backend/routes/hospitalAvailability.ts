import express, { Response } from "express";
import prisma from "../prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import { sendNotificationToUser } from "../services/notificationService";

const router = express.Router();

// GET: View hospital's current availability
router.get(
  "/my-hospital",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (req.user?.role !== "HOSPITAL_STAFF") {
        return res.status(403).json({
          success: false,
          message: "Only hospital staff can access this API",
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { hospitalId: true },
      });

      if (!user?.hospitalId) {
        return res.status(404).json({
          success: false,
          message: "No hospital is linked to this staff account",
        });
      }

      const hospital = await prisma.hospital.findUnique({
        where: { id: user.hospitalId },
        select: {
          id: true,
          name: true,
          totalBeds: true,
          availableBeds: true,
          totalIcuBeds: true,
          availableIcuBeds: true,
          availabilityStatus: true,
          availabilityVerifiedAt: true,
          availabilityVerifiedBy: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!hospital) {
        return res.status(404).json({
          success: false,
          message: "Hospital not found",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Hospital availability retrieved successfully",
        hospital,
      });
    } catch (error) {
      console.error("Hospital Availability Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to retrieve hospital availability",
      });
    }
  }
);

// PUT: Verify and update hospital bed availability
router.put(
  "/verify",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (req.user?.role !== "HOSPITAL_STAFF") {
        return res.status(403).json({
          success: false,
          message: "Only hospital staff can verify availability",
        });
      }

      const body = req.body;

if (
  !body ||
  typeof body !== "object" ||
  Array.isArray(body)
) {
  return res.status(400).json({
    success: false,
    message: "Invalid request body",
  });
}

const allowedFields = ["availableBeds", "availableIcuBeds"];
const receivedFields = Object.keys(body);

if (
  receivedFields.length !== allowedFields.length ||
  !allowedFields.every((field) => receivedFields.includes(field))
) {
  return res.status(400).json({
    success: false,
    message: "Request must contain only availableBeds and availableIcuBeds",
  });
}

const { availableBeds, availableIcuBeds } = body;
      // Validate input
      if (
        !Number.isInteger(availableBeds) ||
        !Number.isInteger(availableIcuBeds) ||
        availableBeds < 0 ||
        availableIcuBeds < 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Available bed counts must be non-negative integers",
        });
      }

      // Find staff hospital
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { hospitalId: true },
      });

      if (!user?.hospitalId) {
        return res.status(404).json({
          success: false,
          message: "No hospital is linked to this staff account",
        });
      }

      // Get hospital capacity
      const hospital = await prisma.hospital.findUnique({
        where: { id: user.hospitalId },
        select: {
          id: true,
          totalBeds: true,
          totalIcuBeds: true,
        },
      });

      if (!hospital) {
        return res.status(404).json({
          success: false,
          message: "Hospital not found",
        });
      }

      // Prevent availability exceeding hospital capacity
      if (
        availableBeds > hospital.totalBeds ||
        availableIcuBeds > hospital.totalIcuBeds
      ) {
        return res.status(400).json({
          success: false,
          message: "Available beds cannot exceed total hospital capacity",
          capacity: {
            totalBeds: hospital.totalBeds,
            totalIcuBeds: hospital.totalIcuBeds,
          },
        });
      }

      // Determine availability status
      const availabilityStatus =
        availableBeds === 0 && availableIcuBeds === 0
          ? "UNAVAILABLE"
          : "VERIFIED";

      // Update hospital availability
      const updatedHospital = await prisma.hospital.update({
        where: { id: hospital.id },
        data: {
          availableBeds,
          availableIcuBeds,
          availabilityStatus,
          availabilityVerifiedAt: new Date(),
          availabilityVerifiedById: req.user.userId,
        },
        select: {
          id: true,
          name: true,
          totalBeds: true,
          availableBeds: true,
          totalIcuBeds: true,
          availableIcuBeds: true,
          availabilityStatus: true,
          availabilityVerifiedAt: true,
          availabilityVerifiedBy: {
            select: {
              name: true,
            },
          },
        },
      });

      // STEP 1: Find patients with pending or accepted
      // emergency responses at this hospital.
      try {
        const relatedEmergencies =
          await prisma.emergencyRequest.findMany({
            where: {
              hospitalResponses: {
                some: {
                  hospitalId: updatedHospital.id,
                  status: {
                    in: ["PENDING", "ACCEPTED"],
                  },
                },
              },
            },
            select: {
              patientId: true,
            },
            distinct: ["patientId"],
          });

        // STEP 2: Notify each affected patient.
        const notificationResults = await Promise.allSettled(
          relatedEmergencies.map((emergency) =>
            sendNotificationToUser(emergency.patientId, {
              title: "Hospital Availability Updated",
              body:
                `${updatedHospital.name} has updated its recorded bed availability. ` +
                `General beds: ${updatedHospital.availableBeds}. ` +
                `ICU beds: ${updatedHospital.availableIcuBeds}. ` +
                `Availability status: ${updatedHospital.availabilityStatus}.`,
              url: "/find-hospital",
            })
          )
        );

        const successfulNotifications = notificationResults.filter(
          (result) => result.status === "fulfilled"
        ).length;

        console.log(
          `Hospital availability notifications saved: ${successfulNotifications}/${relatedEmergencies.length}`
        );
      } catch (notificationError) {
        console.error(
          "Hospital availability notification error:",
          notificationError
        );
      }

      // STEP 3: Return successful availability update.
      return res.status(200).json({
        success: true,
        message: "Hospital availability verified successfully",
        hospital: updatedHospital,
      });
    } catch (error) {
      console.error("Hospital Availability Update Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to update hospital availability",
      });
    }
  }
);

export default router;