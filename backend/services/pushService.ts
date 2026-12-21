import webpush = require("web-push");
import prisma from "../prisma";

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

export async function sendPushToUser(
  userId: string,
  payload: PushPayload
) {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
  });

  if (subscriptions.length === 0) {
    console.log("No push subscriptions found for user:", userId);
    return;
  }

  for (const subscription of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify(payload)
      );

      console.log("Push notification sent:", subscription.id);
    } catch (error: any) {
      console.error(
        "Push notification failed:",
        error.statusCode || error.message
      );

      if (error.statusCode === 404 || error.statusCode === 410) {
        await prisma.pushSubscription.deleteMany({
          where: { id: subscription.id },
        });
      }
    }
  }
}