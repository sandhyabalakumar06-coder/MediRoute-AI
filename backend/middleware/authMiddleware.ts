import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import prisma from "../prisma";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET is missing or too short. Configure a strong secret in the backend .env file."
  );
}

const ALLOWED_ROLES = [
  "PATIENT",
  "FAMILY",
  "AMBULANCE_DRIVER",
  "HOSPITAL_STAFF",
  "ADMIN",
] as const;

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: string;
  };
}

const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: "Authentication token required",
    });
  }

  const bearerMatch = authHeader.match(/^Bearer\s+(\S+)$/i);

  if (!bearerMatch) {
    return res.status(401).json({
      success: false,
      message: "Invalid authorization header",
    });
  }

  const token = bearerMatch[1];

  let decoded: JwtPayload;

  try {
    const verified = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (typeof verified === "string") {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token",
      });
    }

    decoded = verified;
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }

  if (
    typeof decoded.userId !== "string" ||
    decoded.userId.trim().length === 0 ||
    typeof decoded.role !== "string" ||
    !ALLOWED_ROLES.includes(
      decoded.role as (typeof ALLOWED_ROLES)[number]
    ) ||
    typeof decoded.exp !== "number"
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid authentication token claims",
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: {
        id: decoded.userId,
      },
      select: {
        id: true,
        role: true,
        approvalStatus: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    if (user.role !== decoded.role) {
      return res.status(401).json({
        success: false,
        message: "Authentication role mismatch. Please login again.",
      });
    }

    // Block accounts that are not approved.
    if (user.approvalStatus !== "APPROVED") {
      return res.status(403).json({
        success: false,
        message:
          user.approvalStatus === "PENDING"
            ? "Your account is awaiting admin approval."
            : "Your account has been rejected. Please contact the administrator.",
      });
    }

    const authenticatedRequest = req as AuthenticatedRequest;

    authenticatedRequest.user = {
      userId: user.id,
      role: user.role,
    };

    return next();
  } catch (error) {
    console.error("Authentication Database Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify user authentication",
    });
  }
};

export default authMiddleware;