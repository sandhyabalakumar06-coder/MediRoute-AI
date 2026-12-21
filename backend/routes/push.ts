import { Router, Response } from "express";
import prisma from "../prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/authMiddleware";

const router = Router();

// ==========================================
// SAVE PUSH SUBSCRIPTION
// ==========================================

router.post(
  "/subscribe",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.userId;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "User authentication required",
        });
      }

      const { endpoint, keys } = req.body;

      if (
        typeof endpoint !== "string" ||
        !endpoint.trim() ||
        !endpoint.startsWith("https://") ||
        typeof keys?.p256dh !== "string" ||
        !keys.p256dh.trim() ||
        typeof keys?.auth !== "string" ||
        !keys.auth.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid push subscription data",
        });
      }

      const subscription = await prisma.pushSubscription.upsert({
        where: {
          endpoint,
        },

        update: {
          userId,
          p256dh: keys.p256dh,
          auth: keys.auth,
        },

        create: {
          userId,
          endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
        },
      });

      return res.status(201).json({
        success: true,
        message: "Push subscription saved successfully",
        subscriptionId: subscription.id,
      });
    } catch (error) {
      console.error("Push Subscription Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to save push subscription",
      });
    }
  }
);

// ==========================================
// REMOVE PUSH SUBSCRIPTION
// ==========================================

router.delete(
  "/unsubscribe",
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.userId;
      const { endpoint } = req.body;

      if (
        !userId ||
        typeof endpoint !== "string" ||
        !endpoint.trim() ||
        !endpoint.startsWith("https://")
      ) {
        return res.status(400).json({
          success: false,
          message: "Valid HTTPS endpoint is required",
        });
      }

      const result = await prisma.pushSubscription.deleteMany({
        where: {
          userId,
          endpoint,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Push subscription removed successfully",
        deletedCount: result.count,
      });
    } catch (error) {
      console.error("Push Unsubscribe Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to remove push subscription",
      });
    }
  }
);

export default router;