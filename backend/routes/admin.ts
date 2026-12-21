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

// ADMIN ROLE CHECK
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

// GET ADMIN DASHBOARD DATA
router.get("/dashboard", async (req: Request, res: Response) => {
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
pendingHospitalResponses,
acceptedHospitalResponses,
rejectedHospitalResponses,
recentEmergencies,
ambulances,
] = await Promise.all([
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

  prisma.ambulance.count(),

  prisma.ambulance.count({
    where: { isAvailable: true },
  }),

  prisma.hospital.count(),

  prisma.hospital.count({
    where: { availabilityStatus: "VERIFIED" },
  }),

  prisma.user.count({
    where: { role: "AMBULANCE_DRIVER" },
  }),

  prisma.user.count({
    where: { role: "HOSPITAL_STAFF" },
  }),

  prisma.hospitalResponse.count({
    where: { status: "PENDING" },
  }),

  prisma.hospitalResponse.count({
    where: { status: "ACCEPTED" },
  }),

  prisma.hospitalResponse.count({
    where: { status: "REJECTED" },
  }),

  prisma.emergencyRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
    include: {
      patient: {
        select: {
          id: true,
          name: true,
          phone: true,
        },
      },
      ambulance: {
        select: {
          id: true,
          vehicleNumber: true,
          driverName: true,
          phone: true,
          isAvailable: true,
        },
      },
      hospitalResponses: {
        include: {
          hospital: {
            select: {
              id: true,
              name: true,
              city: true,
            },
          },
        },
      },
    },
  }),

  prisma.ambulance.findMany({
    orderBy: { vehicleNumber: "asc" },
  }),
]);

return res.status(200).json({
  success: true,
  message: "Admin dashboard data fetched successfully",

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
      busy: totalAmbulances - availableAmbulances,
    },

    hospitals: {
      total: totalHospitals,
      verified: verifiedHospitals,
      pending: totalHospitals - verifiedHospitals,
    },

    users: {
      drivers: totalDrivers,
      hospitalStaff: totalHospitalStaff,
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
  message: "Unable to fetch admin dashboard data",
});

}
});

export default router;