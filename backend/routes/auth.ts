import express, { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import prisma from "../prisma";
import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/authMiddleware";

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET is missing or too short. Configure a strong secret in the backend .env file."
  );
}

const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALLOWED_ROLES = [
  "PATIENT",
  "FAMILY",
  "HOSPITAL_STAFF",
  "AMBULANCE_DRIVER",
] as const;

const isValidObject = (
  value: unknown
): value is Record<string, unknown> => {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
};

// ======================================
// RATE LIMITERS
// ======================================

const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Too many registration attempts. Please try again after one hour.",
  },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Too many login attempts. Please try again after 15 minutes.",
  },
});

// ======================================
// 1. PUBLIC ACTIVE HOSPITAL LIST
// ======================================

router.get(
  "/hospitals",
  async (_req: Request, res: Response) => {
    try {
      const hospitals = await prisma.hospital.findMany({
        where: {
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          city: true,
        },
        orderBy: {
          name: "asc",
        },
      });

      return res.status(200).json({
        success: true,
        hospitals,
      });
    } catch (error) {
      console.error("Public Hospital List Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch hospitals",
      });
    }
  }
);

// ======================================
// 2. USER REGISTRATION
// ======================================

router.post(
  "/register",
  registrationLimiter,
  async (req: Request, res: Response) => {
    try {
      if (!isValidObject(req.body)) {
        return res.status(400).json({
          success: false,
          message: "Invalid registration request",
        });
      }

      const {
        name,
        phone,
        email,
        password,
        role,
        hospitalId,
      } = req.body;

      // BASIC VALIDATION

      if (
        typeof name !== "string" ||
        typeof phone !== "string" ||
        typeof password !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Name, phone and password are required",
        });
      }

      const normalizedName = name.trim();
      const normalizedPhone = phone.trim();

      const normalizedEmail =
        typeof email === "string" && email.trim()
          ? email.trim().toLowerCase()
          : null;

      if (
        normalizedName.length < 2 ||
        normalizedName.length > 100
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Name must contain between 2 and 100 characters",
        });
      }

      if (!PHONE_REGEX.test(normalizedPhone)) {
        return res.status(400).json({
          success: false,
          message:
            "Please enter a valid 10-digit Indian mobile number",
        });
      }

      if (
        normalizedEmail !== null &&
        (
          normalizedEmail.length > 254 ||
          !EMAIL_REGEX.test(normalizedEmail)
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address",
        });
      }

      if (
        password.length < 8 ||
        Buffer.byteLength(password, "utf8") > 72
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Password must contain at least 8 characters and not exceed 72 bytes",
        });
      }

      // ROLE VALIDATION

      const requestedRole =
        role === undefined || role === null || role === ""
          ? "PATIENT"
          : role;

      if (
        typeof requestedRole !== "string" ||
        !ALLOWED_ROLES.includes(
          requestedRole as (typeof ALLOWED_ROLES)[number]
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid registration role. Admin registration is not allowed.",
        });
      }

      const userRole =
        requestedRole as (typeof ALLOWED_ROLES)[number];

      // HOSPITAL STAFF VALIDATION

      let linkedHospitalId: string | null = null;

      if (userRole === "HOSPITAL_STAFF") {
        if (
          typeof hospitalId !== "string" ||
          !hospitalId.trim()
        ) {
          return res.status(400).json({
            success: false,
            message: "Please select a hospital",
          });
        }

        const hospital = await prisma.hospital.findFirst({
          where: {
            id: hospitalId.trim(),
            isActive: true,
          },
          select: {
            id: true,
          },
        });

        if (!hospital) {
          return res.status(404).json({
            success: false,
            message:
              "Selected hospital not found or inactive",
          });
        }

        linkedHospitalId = hospital.id;
      }

      // CHECK DUPLICATE USER

      const existingUser = await prisma.user.findFirst({
        where: {
          OR: [
            { phone: normalizedPhone },
            ...(normalizedEmail
              ? [{ email: normalizedEmail }]
              : []),
          ],
        },
        select: {
          id: true,
        },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message:
            "Phone number or email already registered",
        });
      }

      // PASSWORD HASHING

      const hashedPassword = await bcrypt.hash(password, 10);

      // APPROVAL STATUS

      const approvalStatus =
        userRole === "HOSPITAL_STAFF" ||
        userRole === "AMBULANCE_DRIVER"
          ? "PENDING"
          : "APPROVED";

      // CREATE USER

      const user = await prisma.user.create({
        data: {
          name: normalizedName,
          phone: normalizedPhone,
          email: normalizedEmail,
          passwordHash: hashedPassword,
          role: userRole,
          approvalStatus,
          hospitalId: linkedHospitalId,
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          approvalStatus: true,
          hospitalId: true,
          createdAt: true,
        },
      });

      // RESPONSE

      if (approvalStatus === "PENDING") {
        return res.status(201).json({
          success: true,
          message:
            "Registration submitted successfully. Please wait for administrator approval.",
          user,
        });
      }

      return res.status(201).json({
        success: true,
        message: "Registration successful",
        user,
      });
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Phone number or email already registered",
        });
      }

      console.error("Registration Error:", error);

      return res.status(500).json({
        success: false,
        message: "Registration failed",
      });
    }
  }
);

// ======================================
// 3. USER LOGIN
// ======================================

router.post(
  "/login",
  loginLimiter,
  async (req: Request, res: Response) => {
    try {
      if (!isValidObject(req.body)) {
        return res.status(400).json({
          success: false,
          message: "Invalid login request",
        });
      }

      const { phone, password } = req.body;

      if (
        typeof phone !== "string" ||
        typeof password !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Phone and password are required",
        });
      }

      const normalizedPhone = phone.trim();

      if (!PHONE_REGEX.test(normalizedPhone)) {
        return res.status(400).json({
          success: false,
          message:
            "Please enter a valid 10-digit phone number",
        });
      }

      if (
        password.length === 0 ||
        Buffer.byteLength(password, "utf8") > 72
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid password format",
        });
      }

      const user = await prisma.user.findUnique({
        where: {
          phone: normalizedPhone,
        },
      });

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Invalid phone number or password",
        });
      }

      const passwordMatch = await bcrypt.compare(
        password,
        user.passwordHash
      );

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: "Invalid phone number or password",
        });
      }

      // ACCOUNT APPROVAL CHECK

      if (user.approvalStatus === "PENDING") {
        return res.status(403).json({
          success: false,
          approvalStatus: "PENDING",
          message:
            "Your account is awaiting administrator approval.",
        });
      }

      if (user.approvalStatus === "REJECTED") {
        return res.status(403).json({
          success: false,
          approvalStatus: "REJECTED",
          message:
            "Your registration request has been rejected. Please contact the administrator.",
        });
      }

      // GENERATE JWT

      const token = jwt.sign(
        {
          userId: user.id,
          role: user.role,
        },
        JWT_SECRET,
        {
          algorithm: "HS256",
          expiresIn: "1d",
        }
      );

      return res.status(200).json({
        success: true,
        message: "Login successful",
        token,
        user: {
          id: user.id,
          name: user.name,
          phone: user.phone,
          email: user.email,
          role: user.role,
          approvalStatus: user.approvalStatus,
          hospitalId: user.hospitalId,
        },
      });
    } catch (error) {
      console.error("Login Error:", error);

      return res.status(500).json({
        success: false,
        message: "Login failed",
      });
    }
  }
);

// ======================================
// 4. GET LOGGED-IN USER PROFILE
// ======================================

router.get(
  "/me",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authenticatedRequest =
        req as AuthenticatedRequest;

      const authenticatedUser = authenticatedRequest.user;

      if (!authenticatedUser) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const user = await prisma.user.findUnique({
        where: {
          id: authenticatedUser.userId,
        },
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          role: true,
          approvalStatus: true,
          hospitalId: true,
          createdAt: true,
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      if (user.approvalStatus !== "APPROVED") {
        return res.status(403).json({
          success: false,
          message: "Your account is not approved",
        });
      }

      return res.status(200).json({
        success: true,
        message: "User profile fetched successfully",
        user,
      });
    } catch (error) {
      console.error("Profile Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch profile",
      });
    }
  }
);

export default router;