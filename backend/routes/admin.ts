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

// ==========================================
// ADMIN AUTHENTICATION & AUTHORIZATION
// ==========================================

router.use(authMiddleware);

router.use((req: Request, res: Response, next) => {
  const user = (req as AuthenticatedRequest).user;

  if (!user || user.role !== "ADMIN") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Administrators only.",
    });
  }

  next();
});
// ==========================================
// REGISTER NEW AMBULANCE
// ==========================================

router.post("/ambulances", async (req: Request, res: Response) => {
  try {
    const { vehicleNumber, phone } = req.body;

    if (
      typeof vehicleNumber !== "string" ||
      typeof phone !== "string" ||
      !vehicleNumber.trim() ||
      !phone.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Vehicle number and driver phone are required.",
      });
    }

    const normalizedVehicleNumber = vehicleNumber.trim().toUpperCase();
    const normalizedPhone = phone.trim();

    const driver = await prisma.user.findFirst({
      where: {
        phone: normalizedPhone,
        role: "AMBULANCE_DRIVER",
        approvalStatus: "APPROVED",
      },
      select: {
        id: true,
        name: true,
        phone: true,
      },
    });

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "No approved ambulance driver found with this phone number.",
      });
    }

    const existingAmbulance = await prisma.ambulance.findUnique({
      where: {
        vehicleNumber: normalizedVehicleNumber,
      },
    });

    if (existingAmbulance) {
      return res.status(409).json({
        success: false,
        message: "This vehicle number is already registered.",
      });
    }

    const ambulance = await prisma.ambulance.create({
      data: {
        vehicleNumber: normalizedVehicleNumber,
        driverName: driver.name,
        phone: driver.phone,
        isAvailable: true,
      },
      select: {
        id: true,
        vehicleNumber: true,
        driverName: true,
        phone: true,
        isAvailable: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Ambulance registered successfully.",
      ambulance,
    });
  } catch (error) {
    console.error("Ambulance Registration Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to register ambulance.",
    });
  }
});
// ==========================================
// GET PENDING REGISTRATION REQUESTS
// ==========================================

router.get(
  "/registration-requests",
  async (_req: Request, res: Response) => {
    try {
      const requests = await prisma.user.findMany({
        where: {
          role: {
            in: ["HOSPITAL_STAFF", "AMBULANCE_DRIVER"],
          },
          approvalStatus: "PENDING",
        },
        orderBy: {
          createdAt: "asc",
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          approvalStatus: true,
          hospitalId: true,
          createdAt: true,

          hospital: {
            select: {
              name: true,
              city: true,
            },
          },
        },
      });

      return res.status(200).json({
        success: true,
        count: requests.length,
        requests,
      });
    } catch (error) {
      console.error(
        "Registration Requests Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch registration requests",
      });
    }
  }
);

// ==========================================
// APPROVE REGISTRATION REQUEST
// ==========================================

router.patch(
  "/registration-requests/:id/approve",
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      if (!id || typeof id !== "string") {
        return res.status(400).json({
          success: false,
          message: "Valid user ID is required",
        });
      }

      const result = await prisma.user.updateMany({
        where: {
          id,
          role: {
            in: ["HOSPITAL_STAFF", "AMBULANCE_DRIVER"],
          },
          approvalStatus: "PENDING",
        },
        data: {
          approvalStatus: "APPROVED",
        },
      });

      if (result.count === 0) {
        return res.status(404).json({
          success: false,
          message:
            "Pending registration request not found",
        });
      }

      const approvedUser = await prisma.user.findUnique({
        where: {
          id,
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          approvalStatus: true,
          hospitalId: true,
        },
      });

      return res.status(200).json({
        success: true,
        message:
          "Registration request approved successfully",
        user: approvedUser,
      });
    } catch (error) {
      console.error(
        "Approve Registration Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to approve registration request",
      });
    }
  }
);

// ==========================================
// REJECT REGISTRATION REQUEST
// ==========================================

router.patch(
  "/registration-requests/:id/reject",
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      if (!id || typeof id !== "string") {
        return res.status(400).json({
          success: false,
          message: "Valid user ID is required",
        });
      }

      const result = await prisma.user.updateMany({
        where: {
          id,
          role: {
            in: ["HOSPITAL_STAFF", "AMBULANCE_DRIVER"],
          },
          approvalStatus: "PENDING",
        },
        data: {
          approvalStatus: "REJECTED",
        },
      });

      if (result.count === 0) {
        return res.status(404).json({
          success: false,
          message:
            "Pending registration request not found",
        });
      }

      const rejectedUser = await prisma.user.findUnique({
        where: {
          id,
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          approvalStatus: true,
          hospitalId: true,
        },
      });

      return res.status(200).json({
        success: true,
        message:
          "Registration request rejected successfully",
        user: rejectedUser,
      });
    } catch (error) {
      console.error(
        "Reject Registration Error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Unable to reject registration request",
      });
    }
  }
);

// ==========================================
// GET ADMIN DASHBOARD DATA
// ==========================================

router.get(
  "/dashboard",
  async (_req: Request, res: Response) => {
    try {
      const [
        totalEmergencies,
        requestedEmergencies,
        acceptedEmergencies,
        assignedEmergencies,
        pickedUpEmergencies,
        completedEmergencies,
        cancelledEmergencies,

        totalAmbulances,
        availableAmbulances,

        totalHospitals,
        verifiedHospitals,

        totalDrivers,
        totalHospitalStaff,
        pendingRegistrations,

        pendingHospitalResponses,
        acceptedHospitalResponses,
        rejectedHospitalResponses,

        recentEmergencies,
        ambulances,
      ] = await Promise.all([
        // EMERGENCY STATISTICS

        prisma.emergencyRequest.count(),

        prisma.emergencyRequest.count({
          where: { status: "REQUESTED" },
        }),

        prisma.emergencyRequest.count({
          where: { status: "ACCEPTED" },
        }),

        prisma.emergencyRequest.count({
          where: { status: "AMBULANCE_ASSIGNED" },
        }),

        prisma.emergencyRequest.count({
          where: { status: "PICKED_UP" },
        }),

        prisma.emergencyRequest.count({
          where: { status: "COMPLETED" },
        }),

        prisma.emergencyRequest.count({
          where: { status: "CANCELLED" },
        }),

        // AMBULANCE STATISTICS

        prisma.ambulance.count(),

        prisma.ambulance.count({
          where: { isAvailable: true },
        }),

        // HOSPITAL STATISTICS

        prisma.hospital.count(),

        prisma.hospital.count({
          where: { availabilityStatus: "VERIFIED" },
        }),

        // USER STATISTICS

        prisma.user.count({
          where: { role: "AMBULANCE_DRIVER" },
        }),

        prisma.user.count({
          where: { role: "HOSPITAL_STAFF" },
        }),

        // PENDING REGISTRATIONS

        prisma.user.count({
          where: {
            role: {
              in: [
                "HOSPITAL_STAFF",
                "AMBULANCE_DRIVER",
              ],
            },
            approvalStatus: "PENDING",
          },
        }),

        // HOSPITAL RESPONSE STATISTICS

        prisma.hospitalResponse.count({
          where: { status: "PENDING" },
        }),

        prisma.hospitalResponse.count({
          where: { status: "ACCEPTED" },
        }),

        prisma.hospitalResponse.count({
          where: { status: "REJECTED" },
        }),

        // RECENT EMERGENCIES

        prisma.emergencyRequest.findMany({
          orderBy: {
            createdAt: "desc",
          },

          take: 10,

          select: {
            id: true,
            symptoms: true,
            severity: true,
            severityScore: true,
            status: true,
            createdAt: true,

            patient: {
              select: {
                name: true,
                phone: true,
              },
            },

            ambulance: {
              select: {
                vehicleNumber: true,
                driverName: true,
              },
            },

            hospitalResponses: {
              select: {
                status: true,

                hospital: {
                  select: {
                    name: true,
                    city: true,
                  },
                },
              },
            },
          },
        }),

        // AMBULANCE LIST

        prisma.ambulance.findMany({
          orderBy: {
            vehicleNumber: "asc",
          },

          select: {
            id: true,
            vehicleNumber: true,
            driverName: true,
            phone: true,
            latitude: true,
            longitude: true,
            isAvailable: true,
          },
        }),
      ]);

      // SUCCESS RESPONSE

      return res.status(200).json({
        success: true,

        message:
          "Admin dashboard data fetched successfully",

        statistics: {
          emergencies: {
            total: totalEmergencies,
            requested: requestedEmergencies,
            accepted: acceptedEmergencies,
            ambulanceAssigned: assignedEmergencies,
            pickedUp: pickedUpEmergencies,
            completed: completedEmergencies,
            cancelled: cancelledEmergencies,
          },

          ambulances: {
            total: totalAmbulances,
            available: availableAmbulances,
            busy:
              totalAmbulances - availableAmbulances,
          },

          hospitals: {
            total: totalHospitals,
            verified: verifiedHospitals,
            pending:
              totalHospitals - verifiedHospitals,
          },

          users: {
            drivers: totalDrivers,
            hospitalStaff: totalHospitalStaff,
            pendingRegistrations,
          },

          hospitalResponses: {
            pending: pendingHospitalResponses,
            accepted: acceptedHospitalResponses,
            rejected: rejectedHospitalResponses,
          },
        },

        recentEmergencies,

        ambulances,
      });
    } catch (error) {
      console.error("Admin Dashboard Error:", error);

      return res.status(500).json({
        success: false,
        message:
          "Unable to fetch admin dashboard data",
      });
    }
  }
);

export default router;