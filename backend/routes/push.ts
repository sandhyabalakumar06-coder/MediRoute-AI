import { Router, Response } from "express";
import prisma from "../prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/authMiddleware";
import { isTrustedPushEndpoint } from "../utils/pushEndpoint";

const router = Router();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function hasExactKeys(
  value: Record<string, unknown>,
  allowedKeys: string[]
): boolean {
  const actualKeys = Object.keys(value);

  return (
    actualKeys.length === allowedKeys.length &&
    actualKeys.every((key) => allowedKeys.includes(key))
  );
}

function isValidHttpsEndpoint(value: unknown): value is string {
  return isTrustedPushEndpoint(value);
}

function isValidBase64UrlKey(
  value: unknown,
  expectedByteLength: number
): value is string {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    return false;
  }

  try {
    const decoded = Buffer.from(value, "base64url");

    return (
      decoded.length === expectedByteLength &&
      decoded.toString("base64url") === value
    );
  } catch {
    return false;
  }
}

function isValidSubscriptionBody(
  body: unknown
): body is {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
} {
  if (!isPlainObject(body)) {
    return false;
  }

  if (!hasExactKeys(body, ["endpoint", "keys"])) {
    return false;
  }

  if (!isValidHttpsEndpoint(body.endpoint)) {
    return false;
  }

  if (!isPlainObject(body.keys)) {
    return false;
  }

  if (!hasExactKeys(body.keys, ["p256dh", "auth"])) {
    return false;
  }

  return (
    isValidBase64UrlKey(body.keys.p256dh, 65) &&
    isValidBase64UrlKey(body.keys.auth, 16)
  );
}

function isValidUnsubscribeBody(
  body: unknown
): body is { endpoint: string } {
  if (!isPlainObject(body)) {
    return false;
  }

  return (
    hasExactKeys(body, ["endpoint"]) &&
    isValidHttpsEndpoint(body.endpoint)
  );
}

// SAVE PUSH SUBSCRIPTION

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

      const body = req.body;

      if (!isValidSubscriptionBody(body)) {
        return res.status(400).json({
          success: false,
          message: "Invalid push subscription data",
        });
      }

      const normalizedEndpoint = body.endpoint.trim();
      const p256dh = body.keys.p256dh;
      const auth = body.keys.auth;

      const existingSubscription =
        await prisma.pushSubscription.findUnique({
          where: { endpoint: normalizedEndpoint },
        });

      if (existingSubscription) {
        // Update subscription and assign endpoint to current user.
        // This prevents one browser endpoint from receiving
        // notifications for multiple user accounts.

        const previousUserId = existingSubscription.userId;

        const subscription = await prisma.pushSubscription.update({
          where: { endpoint: normalizedEndpoint },
          data: {
            userId,
            p256dh,
            auth,
          },
        });

        return res.status(200).json({
          success: true,
          message:
            previousUserId === userId
              ? "Push subscription updated successfully"
              : "Push subscription registered to this account successfully",
          subscriptionId: subscription.id,
        });
      }

      const subscription = await prisma.pushSubscription.create({
        data: {
          userId,
          endpoint: normalizedEndpoint,
          p256dh,
          auth,
        },
      });

      return res.status(201).json({
        success: true,
        message: "Push subscription saved successfully",
        subscriptionId: subscription.id,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        return res.status(409).json({
          success: false,
          message: "This push endpoint is already registered.",
        });
      }

      console.error("Push Subscription Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to save push subscription",
      });
    }
  }
);

// REMOVE PUSH SUBSCRIPTION

router.delete(
  "/unsubscribe",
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

      const body = req.body;

      if (!isValidUnsubscribeBody(body)) {
        return res.status(400).json({
          success: false,
          message: "Invalid unsubscribe request data",
        });
      }

      const normalizedEndpoint = body.endpoint.trim();

      const result = await prisma.pushSubscription.deleteMany({
        where: {
          userId,
          endpoint: normalizedEndpoint,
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