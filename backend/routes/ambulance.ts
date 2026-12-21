import express, { Request, Response } from "express";
import prisma from "../prisma";

const router = express.Router();

// GET: Fetch all available ambulances
router.get("/available", async (req: Request, res: Response) => {
  try {
    const ambulances = await prisma.ambulance.findMany({
      where: {
        isAvailable: true,
      },
      select: {
        id: true,
        vehicleNumber: true,
        driverName: true,
        latitude: true,
        longitude: true,
        isAvailable: true,
      },
    });

    return res.status(200).json({
      success: true,
      count: ambulances.length,
      message: "Available ambulances fetched successfully",
      ambulances,
    });
  } catch (error) {
    console.error("Ambulance Fetch Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch available ambulances",
    });
  }
});

export default router;