import webpush = require("web-push");
import prisma from "../prisma";
import { isTrustedPushEndpoint } from "../utils/pushEndpoint";

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;

if (!publicKey || !privateKey) {
  throw new Error("VAPID keys are missing in backend .env");
}

webpush.setVapidDetails(
  "mailto:admin@mediroute.local",
  publicKey,
  privateKey
);

interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

const PUSH_TIMEOUT_MS = 10_000;

export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<void> {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
  });

  if (subscriptions.length === 0) {
    console.log("No push subscriptions found for user:", userId);
    return;
  }

  for (const subscription of subscriptions) {
    // Validate endpoint before making an outbound request.
    if (!isTrustedPushEndpoint(subscription.endpoint)) {
      console.error(
        "Rejected untrusted push endpoint:",
        subscription.id
      );

      continue;
    }

    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify(payload),
        {
          timeout: PUSH_TIMEOUT_MS,
        }
      );

      console.log(
        "Push notification sent:",
        subscription.id
      );
    } catch (error: unknown) {
      const pushError = error as {
        statusCode?: number;
        message?: string;
      };

      console.error(
        "Push notification failed:",
        pushError.statusCode || pushError.message || "Unknown error"
      );

      // Remove expired subscriptions.
      if (
        pushError.statusCode === 404 ||
        pushError.statusCode === 410
      ) {
        await prisma.pushSubscription.deleteMany({
          where: {
            id: subscription.id,
            userId,
          },
        });

        console.log(
          "Expired push subscription removed:",
          subscription.id
        );
      }
    }
  }
}