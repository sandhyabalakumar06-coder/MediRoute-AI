import express, { Request, Response } from "express";
import OpenAI from "openai";
import { PrismaClient } from "@prisma/client";

import authMiddleware, {
  AuthenticatedRequest,
} from "../middleware/authMiddleware";

const router = express.Router();

const prisma = new PrismaClient();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const AI_INSTRUCTIONS = `
You are MediRoute AI, a general health information assistant.

Rules:
1. Provide simple, understandable health information.
2. Never diagnose diseases or prescribe medicines.
3. Never recommend changing medication or treatment.
4. Do not claim to know a patient's medical condition.
5. For serious or potentially life-threatening symptoms,
   advise the user to call India's emergency number 112
   or visit the nearest emergency department immediately.
6. Do not delay emergency care by asking unnecessary questions.
7. Explain that you are an AI assistant, not a doctor.
8. Respond in the language used by the user.
9. Be empathetic, clear and concise.
10. Do not claim that you have contacted an ambulance or hospital.
11. Do not replace professional medical advice.
`;

// Helper: Safely read Express 5 route parameter
const getConversationId = (req: Request): string | null => {
  const value = req.params.conversationId;

  if (Array.isArray(value)) {
    return value[0] || null;
  }

  return typeof value === "string" ? value : null;
};

// ==========================================
// 1. GET ALL CONVERSATIONS
// ==========================================

router.get(
  "/conversations",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthenticatedRequest;

      if (!authReq.user) {
        return res.status(401).json({
          success: false,
          message: "Please login.",
        });
      }

      const conversations = await prisma.aIConversation.findMany({
        where: {
          userId: authReq.user.userId,
        },
        orderBy: {
          updatedAt: "desc",
        },
        include: {
          messages: {
            orderBy: {
              createdAt: "desc",
            },
            take: 1,
          },
        },
      });

      return res.status(200).json({
        success: true,
        total: conversations.length,
        conversations,
      });
    } catch (error) {
      console.error("Fetch Conversations Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to fetch conversations.",
      });
    }
  }
);

// ==========================================
// 2. CREATE NEW CONVERSATION
// ==========================================

router.post(
  "/conversations",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthenticatedRequest;

      if (!authReq.user) {
        return res.status(401).json({
          success: false,
          message: "Please login.",
        });
      }

      const title =
        typeof req.body?.title === "string"
          ? req.body.title.trim().slice(0, 100)
          : "New Conversation";

      const conversation = await prisma.aIConversation.create({
        data: {
          userId: authReq.user.userId,
          title: title || "New Conversation",
        },
      });

      return res.status(201).json({
        success: true,
        message: "New conversation created.",
        conversation,
      });
    } catch (error) {
      console.error("Create Conversation Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to create conversation.",
      });
    }
  }
);

// ==========================================
// 3. GET SINGLE CONVERSATION
// ==========================================

router.get(
  "/conversations/:conversationId",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const conversationId = getConversationId(req);

      if (!authReq.user) {
        return res.status(401).json({
          success: false,
          message: "Please login.",
        });
      }

      if (!conversationId) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      const conversation = await prisma.aIConversation.findFirst({
        where: {
          id: conversationId,
          userId: authReq.user.userId,
        },
        include: {
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      });

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }

      return res.status(200).json({
        success: true,
        conversation,
      });
    } catch (error) {
      console.error("Fetch Conversation Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to load conversation.",
      });
    }
  }
);

// ==========================================
// 4. DELETE CONVERSATION
// ==========================================

router.delete(
  "/conversations/:conversationId",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const conversationId = getConversationId(req);

      if (!authReq.user) {
        return res.status(401).json({
          success: false,
          message: "Please login.",
        });
      }

      if (!conversationId) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      const result = await prisma.aIConversation.deleteMany({
        where: {
          id: conversationId,
          userId: authReq.user.userId,
        },
      });

      if (result.count === 0) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Conversation deleted successfully.",
      });
    } catch (error) {
      console.error("Delete Conversation Error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to delete conversation.",
      });
    }
  }
);

// ==========================================
// 5. AI CHAT WITH DATABASE HISTORY
// ==========================================

router.post(
  "/chat",
  authMiddleware,
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthenticatedRequest;

      if (!authReq.user) {
        return res.status(401).json({
          success: false,
          message: "Please login to use AI Assistant.",
        });
      }

      const message = req.body?.message;
      const conversationId = req.body?.conversationId;

      if (
        typeof message !== "string" ||
        !message.trim() ||
        message.length > 2000
      ) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid message (maximum 2000 characters).",
        });
      }

      if (
        conversationId !== undefined &&
        (typeof conversationId !== "string" ||
          !conversationId.trim())
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({
          success: false,
          message: "AI Assistant configuration is missing.",
        });
      }

      let conversation;

      // Find existing conversation
      if (conversationId) {
        conversation = await prisma.aIConversation.findFirst({
          where: {
            id: conversationId,
            userId: authReq.user.userId,
          },
        });

        if (!conversation) {
          return res.status(404).json({
            success: false,
            message: "Conversation not found.",
          });
        }
      } else {
        // Automatically create a new conversation
        conversation = await prisma.aIConversation.create({
          data: {
            userId: authReq.user.userId,
            title: message.trim().slice(0, 60),
          },
        });
      }

      // Fetch previous 20 messages
      const previousMessages = await prisma.aIChatMessage.findMany({
        where: {
          conversationId: conversation.id,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 20,
      });

      // Reverse to chronological order
      previousMessages.reverse();

      const conversationContext = previousMessages
        .map((item) => {
          const speaker =
            item.role === "assistant" ? "MediRoute AI" : "User";

          return `${speaker}: ${item.content}`;
        })
        .join("\n\n");

      // Save user message
      await prisma.aIChatMessage.create({
        data: {
          conversationId: conversation.id,
          role: "user",
          content: message.trim(),
        },
      });

      // Generate AI response
      const response = await openai.responses.create({
        model: "gpt-6-luna",
        instructions: AI_INSTRUCTIONS,
        input: `
Previous conversation:
${conversationContext || "This is the beginning of the conversation."}

User: ${message.trim()}

MediRoute AI:
`,
      });

      const aiReply = response.output_text;

      if (!aiReply) {
        throw new Error("AI returned an empty response.");
      }

      // Save AI response
      await prisma.aIChatMessage.create({
        data: {
          conversationId: conversation.id,
          role: "assistant",
          content: aiReply,
        },
      });

      // Update conversation timestamp
      await prisma.aIConversation.update({
        where: {
          id: conversation.id,
        },
        data: {
          updatedAt: new Date(),
        },
      });

      return res.status(200).json({
        success: true,
        conversationId: conversation.id,
        reply: aiReply,
      });
    } catch (error) {
      console.error("AI Assistant Error:", error);

      return res.status(500).json({
        success: false,
        message:
          "AI Assistant is temporarily unavailable. Please try again.",
      });
    }
  }
);

export default router;