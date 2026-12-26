import "dotenv/config";

import express from "express";
import cors from "cors";

import prisma from "./prisma";

// ======================================================
// ROUTE IMPORTS
// ======================================================

import authRoutes from "./routes/auth";
import emergencyRoutes from "./routes/emergency";
import ambulanceRoutes from "./routes/ambulance";
import matchingRoutes from "./routes/matching";
import assignmentRoutes from "./routes/assignment";
import driverRoutes from "./routes/driver";
import hospitalMatchingRoutes from "./routes/hospitalMatching";
import hospitalResponseRoutes from "./routes/hospitalResponses";
import hospitalAvailabilityRoutes from "./routes/hospitalAvailability";
import pushRoutes from "./routes/push";
import adminRoutes from "./routes/admin";
import notificationRoutes from "./routes/notifications";
import assistantRoutes from "./routes/assistant";

// ======================================================
// INITIALIZE EXPRESS
// ======================================================

const app = express();

// ======================================================
// SECURE CORS CONFIGURATION
// ======================================================

const allowedOrigins = (
  process.env.FRONTEND_URL || "http://localhost:3000"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header,
      // such as PowerShell and server-to-server requests.

      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("CORS: Origin not allowed"));
    },

    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

    allowedHeaders: ["Content-Type", "Authorization"],

    credentials: false,
  })
);

// ======================================================
// BODY PARSER
// ======================================================

app.use(express.json({ limit: "1mb" }));

// ======================================================
// ROOT API
// ======================================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to MediRoute AI Backend",
    version: "1.0.0",
  });
});

// ======================================================
// HEALTH CHECK
// ======================================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "MediRoute AI Backend is running",
  });
});

// ======================================================
// AUTHENTICATION API
// ======================================================

app.use("/api/auth", authRoutes);

// ======================================================
// EMERGENCY API
// ======================================================

app.use("/api/emergency", emergencyRoutes);

// ======================================================
// AMBULANCE API
// ======================================================

app.use("/api/ambulance", ambulanceRoutes);

// ======================================================
// AMBULANCE MATCHING API
// ======================================================

app.use("/api/matching", matchingRoutes);

// ======================================================
// AMBULANCE ASSIGNMENT API
// ======================================================

app.use("/api/assignment", assignmentRoutes);

// ======================================================
// AMBULANCE DRIVER API
// ======================================================

app.use("/api/driver", driverRoutes);

// ======================================================
// HOSPITAL MATCHING API
// ======================================================

app.use("/api/hospital-matching", hospitalMatchingRoutes);

// ======================================================
// HOSPITAL ACCEPT / REJECT API
// ======================================================

app.use("/api/hospital-responses", hospitalResponseRoutes);

// ======================================================
// HOSPITAL AVAILABILITY API
// ======================================================

app.use("/api/hospital-availability", hospitalAvailabilityRoutes);

// ======================================================
// PUSH NOTIFICATION SUBSCRIPTION API
// ======================================================

app.use("/api/push", pushRoutes);

// ======================================================
// IN-APP NOTIFICATION API
// ======================================================

app.use("/api/notifications", notificationRoutes);

// ======================================================
// AI MEDICAL ASSISTANT API
// ======================================================

app.use("/api/assistant", assistantRoutes);

// ======================================================
// ADMIN DASHBOARD API
// ======================================================

app.use("/api/admin", adminRoutes);

// ======================================================
// 404 HANDLER
// ======================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// ======================================================
// ERROR HANDLER
// ======================================================

app.use(
  (
    error: Error & { status?: number; type?: string },
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (res.headersSent) {
      return next(error);
    }

    // Handle CORS errors.
    if (error.message === "CORS: Origin not allowed") {
      return res.status(403).json({
        success: false,
        message: "Origin not allowed",
      });
    }

    // Handle malformed JSON request bodies.
    if (
      error instanceof SyntaxError &&
      error.status === 400 &&
      error.type === "entity.parse.failed"
    ) {
      console.error("Invalid JSON request body:", error.message);

      return res.status(400).json({
        success: false,
        message: "Invalid JSON request body",
      });
    }

    // Handle oversized request bodies.
    if (error.type === "entity.too.large") {
      return res.status(413).json({
        success: false,
        message: "Request body is too large",
      });
    }

    // Log unexpected server errors.
    console.error("Server Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
);

// ======================================================
// START SERVER
// ======================================================

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  console.log("==================================");
  console.log("       MEDIROUTE AI BACKEND");
  console.log("==================================");

  console.log(`Server: http://localhost:${PORT}`);

  console.log("CORS: Secure origin validation enabled");

  console.log("Authentication API: Active");
  console.log("Emergency API: Active");
  console.log("Ambulance API: Active");
  console.log("AI Matching API: Active");
  console.log("Ambulance Assignment API: Active");
  console.log("Ambulance Driver API: Active");
  console.log("Hospital Matching API: Active");
  console.log("Hospital Response API: Active");
  console.log("Hospital Availability API: Active");
  console.log("Push Notification API: Active");
  console.log("In-App Notification API: Active");
  console.log("AI Medical Assistant API: Active");
  console.log("Admin Dashboard API: Active");

  console.log("==================================");
});

// ======================================================
// GRACEFUL SHUTDOWN
// ======================================================

const shutdown = async () => {
  console.log("Shutting down MediRoute AI backend...");

  server.close(async () => {
    await prisma.$disconnect();

    console.log("Database disconnected.");

    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);