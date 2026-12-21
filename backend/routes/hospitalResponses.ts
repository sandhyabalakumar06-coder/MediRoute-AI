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

function getUser(req: Request) {
  return (req as AuthenticatedRequest).user;
}

function getRouteParam(
  param: string | string[] | undefined
): string {
  return Array.isArray(param) ? param[0] ?? "" : param ?? "";
}

// ============================================
// ADMIN: CREATE HOSPITAL REQUESTS
// ============================================

router.post(
  "/notify/:emergencyId",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = getUser(req);

      if (!user || user.role !== "ADMIN") {
        return res.status(403).json({
          success: false,
          message: "Only admin can send hospital requests",
        });
      }

      const emergencyId = getRouteParam(req.params.emergencyId);
      const { hospitalIds } = req.body;

      if (!emergencyId) {
        return res.status(400).json({
          success: false,
          message: "Valid emergency ID is required",
        });
      }

      if (
        !Array.isArray(hospitalIds) ||
        hospitalIds.length === 0 ||
        !hospitalIds.every(
          (id: unknown) => typeof id === "string" && id.length > 0
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Valid hospitalIds array is required",
        });
      }

      const emergency = await prisma.emergencyRequest.findUnique({
        where: { id: emergencyId },
      });

      if (!emergency) {
        return res.status(404).json({
          success: false,
          message: "Emergency not found",
        });
      }

      if (emergency.status !== "REQUESTED") {
        return res.status(409).json({
          success: false,
          message: "Emergency is not awaiting hospital responses",
        });
      }

      const hospitals = await prisma.hospital.findMany({
        where: {
          id: { in: hospitalIds },
          isActive: true,
          emergencyCapable: true,
          hasEmergencyDepartment: true,
        },
        select: {
          id: true,
        },
      });

      if (hospitals.length !== new Set(hospitalIds).size) {
        return res.status(400).json({
          success: false,
          message: "One or more hospitals are invalid or unavailable",
        });
      }

      const result = await prisma.hospitalResponse.createMany({
        data: hospitals.map((hospital) => ({
          emergencyId,
          hospitalId: hospital.id,
          status: "PENDING" as const,
        })),
        skipDuplicates: true,
      });

      return res.status(201).json({
        success: true,
        message: "Hospital requests created successfully",
        createdCount: result.count,
        note:
          "This is a simulated database workflow. " +
          "No real hospital has been notified.",
      });
    } catch (error) {
      console.error("Hospital Notification Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to create hospital requests",
      });
    }
  }
);

// ============================================
// HOSPITAL STAFF: VIEW REQUESTS
// ============================================

router.get(
  "/my-requests",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = getUser(req);

      if (!user || user.role !== "HOSPITAL_STAFF") {
        return res.status(403).json({
          success: false,
          message: "Hospital staff access required",
        });
      }

      const staff = await prisma.user.findUnique({
        where: { id: user.userId },
        select: {
          hospitalId: true,
        },
      });

      const hospitalId = staff?.hospitalId;

      if (!hospitalId) {
        return res.status(400).json({
          success: false,
          message: "Your account is not connected to a hospital",
        });
      }

      const requests = await prisma.hospitalResponse.findMany({
        where: {
          hospitalId,
        },
        include: {
          emergency: {
            include: {
              patient: {
                select: {
                  id: true,
                  name: true,
                  phone: true,
                },
              },
            },
          },
          hospital: {
            select: {
              id: true,
              name: true,
              address: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return res.status(200).json({
        success: true,
        count: requests.length,
        requests,
      });
    } catch (error) {
      console.error("Hospital Requests Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch hospital requests",
      });
    }
  }
);

// ============================================
// HOSPITAL STAFF: ACCEPT OR REJECT EMERGENCY
// ============================================

router.patch(
  "/:responseId/respond",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const user = getUser(req);

      if (!user || user.role !== "HOSPITAL_STAFF") {
        return res.status(403).json({
          success: false,
          message: "Hospital staff access required",
        });
      }

      const responseId = getRouteParam(req.params.responseId);
      const { status, message } = req.body;

      if (!responseId) {
        return res.status(400).json({
          success: false,
          message: "Valid response ID is required",
        });
      }

      if (status !== "ACCEPTED" && status !== "REJECTED") {
        return res.status(400).json({
          success: false,
          message: "Status must be ACCEPTED or REJECTED",
        });
      }

      if (
        message !== undefined &&
        (typeof message !== "string" || message.length > 500)
      ) {
        return res.status(400).json({
          success: false,
          message: "Message must be a string of at most 500 characters",
        });
      }

      const staff = await prisma.user.findUnique({
        where: { id: user.userId },
        select: {
          hospitalId: true,
        },
      });

      const hospitalId = staff?.hospitalId;

      if (!hospitalId) {
        return res.status(400).json({
          success: false,
          message: "Your account is not connected to a hospital",
        });
      }

      const hospitalResponse =
        await prisma.hospitalResponse.findUnique({
          where: {
            id: responseId,
          },
          include: {
            emergency: true,
          },
        });

      if (!hospitalResponse) {
        return res.status(404).json({
          success: false,
          message: "Hospital response not found",
        });
      }

      if (hospitalResponse.hospitalId !== hospitalId) {
        return res.status(403).json({
          success: false,
          message: "You cannot respond to another hospital's request",
        });
      }

      if (hospitalResponse.status !== "PENDING") {
        return res.status(409).json({
          success: false,
          message: "This request has already been answered",
        });
      }

      if (hospitalResponse.emergency.status !== "REQUESTED") {
        return res.status(409).json({
          success: false,
          message: "Emergency is no longer awaiting acceptance",
        });
      }

      // ============================================
      // DATABASE TRANSACTION
      // ============================================

      const updatedResponse = await prisma.$transaction(
        async (tx) => {
          // Step 1: Only one hospital can accept
          if (status === "ACCEPTED") {
            const emergencyUpdate =
              await tx.emergencyRequest.updateMany({
                where: {
                  id: hospitalResponse.emergencyId,
                  status: "REQUESTED",
                },
                data: {
                  status: "ACCEPTED",
                },
              });

            if (emergencyUpdate.count !== 1) {
              throw new Error("EMERGENCY_ALREADY_ACCEPTED");
            }
          }

          // Step 2: Update selected hospital response
          const responseUpdate =
            await tx.hospitalResponse.updateMany({
              where: {
                id: responseId,
                hospitalId,
                status: "PENDING",
              },
              data: {
                status,
                message: message?.trim() || null,
                respondedAt: new Date(),
              },
            });

          if (responseUpdate.count !== 1) {
            throw new Error("RESPONSE_ALREADY_UPDATED");
          }

          // Step 3: Close all other pending hospitals
          if (status === "ACCEPTED") {
            await tx.hospitalResponse.updateMany({
              where: {
                emergencyId: hospitalResponse.emergencyId,
                hospitalId: {
                  not: hospitalId,
                },
                status: "PENDING",
              },
              data: {
                status: "CLOSED",
                message:
                  "Closed because another hospital accepted this emergency.",
                respondedAt: new Date(),
              },
            });
          }

          // Step 4: Return updated response
          return tx.hospitalResponse.findUnique({
            where: {
              id: responseId,
            },
          });
        }
      );

      // ============================================
      // PATIENT IN-APP + PUSH NOTIFICATION
      // ============================================

      try {
        const emergencyWithPatient =
          await prisma.emergencyRequest.findUnique({
            where: {
              id: hospitalResponse.emergencyId,
            },
            include: {
              patient: true,
            },
          });

        if (emergencyWithPatient?.patient) {
          await sendNotificationToUser(
            emergencyWithPatient.patient.id,
            {
              title:
                status === "ACCEPTED"
                  ? "Hospital Accepted Your Emergency"
                  : "Hospital Response Update",

              body:
                status === "ACCEPTED"
                  ? "A hospital has accepted your emergency request. Check MediRoute for details."
                  : "Hospital response updated. Check MediRoute for details.",

              url: "/history",
            }
          );
        }
      } catch (notificationError) {
        console.error(
          "Patient Notification Error:",
          notificationError
        );
      }

      return res.status(200).json({
        success: true,
        message:
          status === "ACCEPTED"
            ? "Hospital accepted the emergency. Other pending hospitals have been closed."
            : "Hospital rejected the emergency request.",
        response: updatedResponse,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "EMERGENCY_ALREADY_ACCEPTED"
      ) {
        return res.status(409).json({
          success: false,
          message: "Another hospital has already accepted this emergency",
        });
      }

      if (
        error instanceof Error &&
        error.message === "RESPONSE_ALREADY_UPDATED"
      ) {
        return res.status(409).json({
          success: false,
          message: "This request has already been answered",
        });
      }

      console.error("Hospital Response Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to process hospital response",
      });
    }
  }
);

export default router;