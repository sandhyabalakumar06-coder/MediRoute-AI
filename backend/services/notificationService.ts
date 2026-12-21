import prisma from "../prisma";
import { sendPushToUser } from "./pushService";

interface NotificationPayload {
  title: string;
  body: string;
  url?: string;
}

export async function sendNotificationToUser(
  userId: string,
  payload: NotificationPayload
) {
  // STEP 1: Save notification in database
  const notification = await prisma.notification.create({
    data: {
      userId,
      title: payload.title,
      body: payload.body,
      url: payload.url || "/",
    },
  });

  console.log("In-app notification saved:", notification.id);

  // STEP 2: Send browser push notification
  try {
    await sendPushToUser(userId, {
      title: payload.title,
      body: payload.body,
      url: payload.url || "/",
    });
  } catch (error) {
    console.error("Browser push notification failed:", error);
  }

  // STEP 3: Return saved notification
  return notification;
}