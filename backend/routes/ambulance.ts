import express, { Request, Response } from "express";
import prisma from "../prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/authMiddleware";

const router = express.Router();

// Require authentication for all ambulance routes.
router.use(authMiddleware);

// GET: Fetch sanitized ambulance availability statistics
router.get("/available", async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;

    // Only patients and family members can access this endpoint.
    if (
      !user ||
      !["PATIENT", "FAMILY"].includes(user.role)
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Patient or family access required.",
      });
    }

    const [totalAmbulances, availableAmbulances] =
      await Promise.all([
        prisma.ambulance.count(),

        prisma.ambulance.count({
          where: {
            isAvailable: true,
          },
        }),
      ]);

    const assignedAmbulances =
      totalAmbulances - availableAmbulances;

    return res.status(200).json({
      success: true,
      message: "Ambulance availability fetched successfully",
      statistics: {
        total: totalAmbulances,
        available: availableAmbulances,
        assigned: assignedAmbulances,
      },
    });
  } catch (error) {
    console.error("Ambulance Availability Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch ambulance availability",
    });
  }
});

export default router;