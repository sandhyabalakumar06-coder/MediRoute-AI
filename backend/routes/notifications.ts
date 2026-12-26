import { Router, Response } from "express";
import prisma from "../prisma";
import authMiddleware, {
AuthenticatedRequest,
} from "../middleware/authMiddleware";

const router = Router();

// ==========================================
// GET ALL NOTIFICATIONS
// ==========================================

router.get(
"/",
authMiddleware,
async (req: AuthenticatedRequest, res: Response) => {
try {
const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId,
      },
      select: {
        id: true,
        title: true,
        body: true,
        url: true,
        isRead: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 50,
    }),

    prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    }),
  ]);

  return res.status(200).json({
    success: true,
    total: notifications.length,
    unreadCount,
    notifications,
  });
} catch (error) {
  console.error("Get notifications error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to fetch notifications",
  });
}

}
);

// ==========================================
// GET UNREAD NOTIFICATION COUNT
// ==========================================

router.get(
"/unread-count",
authMiddleware,
async (req: AuthenticatedRequest, res: Response) => {
try {
const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const unreadCount = await prisma.notification.count({
    where: {
      userId,
      isRead: false,
    },
  });

  return res.status(200).json({
    success: true,
    unreadCount,
  });
} catch (error) {
  console.error("Unread count error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to fetch unread count",
  });
}

}
);

// ==========================================
// MARK SINGLE NOTIFICATION AS READ
// ==========================================

router.patch(
"/:notificationId/read",
authMiddleware,
async (req: AuthenticatedRequest, res: Response) => {
try {
const userId = req.user?.userId;
const notificationId = req.params.notificationId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (
    typeof notificationId !== "string" ||
    !notificationId.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid notification ID is required",
    });
  }

  const result = await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId,
    },
    data: {
      isRead: true,
    },
  });

  if (result.count === 0) {
    return res.status(404).json({
      success: false,
      message: "Notification not found",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Notification marked as read",
  });
} catch (error) {
  console.error("Mark notification read error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to update notification",
  });
}

}
);

// ==========================================
// MARK ALL NOTIFICATIONS AS READ
// ==========================================

router.patch(
"/read-all",
authMiddleware,
async (req: AuthenticatedRequest, res: Response) => {
try {
const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const result = await prisma.notification.updateMany({
    where: {
      userId,
      isRead: false,
    },
    data: {
      isRead: true,
    },
  });

  return res.status(200).json({
    success: true,
    message: "All notifications marked as read",
    updatedCount: result.count,
  });
} catch (error) {
  console.error("Mark all notifications read error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to update notifications",
  });
}

}
);

// ==========================================
// DELETE NOTIFICATION
// ==========================================

router.delete(
"/:notificationId",
authMiddleware,
async (req: AuthenticatedRequest, res: Response) => {
try {
const userId = req.user?.userId;
const notificationId = req.params.notificationId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (
    typeof notificationId !== "string" ||
    !notificationId.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid notification ID is required",
    });
  }

  const result = await prisma.notification.deleteMany({
    where: {
      id: notificationId,
      userId,
    },
  });

  if (result.count === 0) {
    return res.status(404).json({
      success: false,
      message: "Notification not found",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Notification deleted successfully",
  });
} catch (error) {
  console.error("Delete notification error:", error);

  return res.status(500).json({
    success: false,
    message: "Unable to delete notification",
  });
}

}
);

export default router;