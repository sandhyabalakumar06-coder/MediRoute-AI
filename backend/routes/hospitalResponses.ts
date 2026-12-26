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

// UUID validation
function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

// Safely accept only JSON objects as request bodies.
function getRequestBody(req: Request): Record<string, unknown> {
  const body: unknown = req.body;

  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return {};
  }

  return body as Record<string, unknown>;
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
      const body = getRequestBody(req);
      const hospitalIds = body.hospitalIds;

      // Validate emergency UUID
      if (!isValidUuid(emergencyId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid emergency ID format",
        });
      }

      // Validate hospital IDs
      if (
        !Array.isArray(hospitalIds) ||
        hospitalIds.length === 0 ||
        hospitalIds.length > 10 ||
        !hospitalIds.every(
          (id: unknown) =>
            typeof id === "string" && isValidUuid(id.trim())
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid hospitalIds array is required (maximum 10 hospitals)",
        });
      }

      const uniqueHospitalIds = [
        ...new Set(
          hospitalIds.map((id: string) => id.trim())
        ),
      ];

      // Find emergency
      const emergency = await prisma.emergencyRequest.findUnique({
        where: {
          id: emergencyId,
        },
        select: {
          id: true,
          status: true,
        },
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

      // Validate hospitals
      const hospitals = await prisma.hospital.findMany({
        where: {
          id: {
            in: uniqueHospitalIds,
          },
          isActive: true,
          emergencyCapable: true,
          hasEmergencyDepartment: true,
        },
        select: {
          id: true,
        },
      });

      if (hospitals.length !== uniqueHospitalIds.length) {
        return res.status(400).json({
          success: false,
          message: "One or more hospitals are invalid or unavailable",
        });
      }

      // Create hospital requests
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

      // Find hospital connected to authenticated staff
      const staff = await prisma.user.findUnique({
        where: {
          id: user.userId,
        },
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

      // Fetch requests belonging only to this hospital
      const requests = await prisma.hospitalResponse.findMany({
        where: {
          hospitalId,
        },

        select: {
          id: true,
          status: true,
          message: true,
          createdAt: true,
          respondedAt: true,

          emergency: {
            select: {
              id: true,
              severity: true,
              severityScore: true,
              createdAt: true,
              symptoms: true,
              latitude: true,
              longitude: true,
              status: true,

              patient: {
                select: {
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

      // ============================================
      // FIX 31: PATIENT DATA PRIVACY
      // ============================================

      // Only the hospital that accepted the emergency
      // can access patient name and phone number.

      const safeRequests = requests.map((request) => ({
        ...request,

        emergency: {
          ...request.emergency,

          patient:
            request.status === "ACCEPTED"
              ? request.emergency.patient
              : null,
        },
      }));

      return res.status(200).json({
        success: true,
        count: safeRequests.length,
        requests: safeRequests,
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
      const body = getRequestBody(req);

      const status = body.status;
      const message = body.message;

      // Validate response UUID
      if (!isValidUuid(responseId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid response ID format",
        });
      }

      // Validate status
      if (status !== "ACCEPTED" && status !== "REJECTED") {
        return res.status(400).json({
          success: false,
          message: "Status must be ACCEPTED or REJECTED",
        });
      }

      // Validate optional message
      if (
        message !== undefined &&
        (typeof message !== "string" || message.length > 500)
      ) {
        return res.status(400).json({
          success: false,
          message: "Message must be a string of at most 500 characters",
        });
      }

      // Find staff hospital
      const staff = await prisma.user.findUnique({
        where: {
          id: user.userId,
        },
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

      // Find hospital response
      const hospitalResponse =
        await prisma.hospitalResponse.findUnique({
          where: {
            id: responseId,
          },
          include: {
            emergency: {
              select: {
                id: true,
                status: true,
              },
            },
          },
        });

      if (!hospitalResponse) {
        return res.status(404).json({
          success: false,
          message: "Hospital response not found",
        });
      }

      // Verify hospital ownership
      if (hospitalResponse.hospitalId !== hospitalId) {
        return res.status(403).json({
          success: false,
          message: "You cannot respond to another hospital's request",
        });
      }

      // Prevent duplicate response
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
          // Step 1: Only one hospital can accept an emergency.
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

          // Step 2: Update only this hospital's pending response.
          const responseUpdate =
            await tx.hospitalResponse.updateMany({
              where: {
                id: responseId,
                hospitalId,
                status: "PENDING",
              },
              data: {
                status,
                message:
                  typeof message === "string"
                    ? message.trim() || null
                    : null,
                respondedAt: new Date(),
              },
            });

          if (responseUpdate.count !== 1) {
            throw new Error("RESPONSE_ALREADY_UPDATED");
          }

          // Step 3: Close other pending hospital responses
          // after one hospital accepts the emergency.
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

          // Step 4: Return updated response.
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
            select: {
              patient: {
                select: {
                  id: true,
                },
              },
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