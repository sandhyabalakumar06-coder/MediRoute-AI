import { Router, Request, Response } from "express";
import OpenAI from "openai";
import { PrismaClient } from "@prisma/client";
import authMiddleware from "../middleware/authMiddleware";
import { rateLimit } from "express-rate-limit";

const router = Router();
const prisma = new PrismaClient();

const aiChatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many AI chat requests. Please try again after 15 minutes.",
  },
});
router.use(authMiddleware);
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    role: string;
  };
}

const getConversationId = (req: Request): string => {
  const value = req.params.conversationId;
  return Array.isArray(value) ? value[0] : value;
};

const AI_INSTRUCTIONS = `
You are MediRoute AI Medical Assistant.

Your role is to provide general health information and emergency guidance.

IMPORTANT SAFETY RULES:

1. Do not diagnose diseases.
2. Do not prescribe medicines.
3. Do not recommend specific medication dosages.
4. Do not replace doctors or medical professionals.
5. Do not claim that your response is a confirmed medical diagnosis.
6. For severe symptoms such as chest pain, difficulty breathing,
   unconsciousness, severe bleeding, or suspected stroke,
   advise the user to seek immediate emergency medical assistance.
7. In India, the emergency number is 112.
8. Encourage users to consult qualified healthcare professionals.
9. Do not provide misleading or unverified medical information.
10. Clearly explain when symptoms may require urgent medical attention.

You can communicate in English, Tamil, and Tanglish.

Always be polite, clear, and easy to understand.

This is a rule-based decision-support prototype.
Your responses are for general information only.
`;

/* =====================================================
   1. GET ALL CONVERSATIONS
   GET /api/assistant/conversations
===================================================== */

router.get("/conversations", async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthenticatedRequest;

    const conversations = await prisma.aIConversation.findMany({
      where: {
        userId: authReq.user.userId,
      },
      orderBy: {
        updatedAt: "desc",
      },
      select: {
        id: true,
        title: true,
        updatedAt: true,
        messages: {
          select: {
            id: true,
            role: true,
            content: true,
            createdAt: true,
          },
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
    console.error("GET CONVERSATIONS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load conversations.",
    });
  }
});

/* =====================================================
   2. CREATE NEW CONVERSATION
   POST /api/assistant/conversations
===================================================== */

router.post("/conversations", async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const body = req.body;

    const title =
      typeof body?.title === "string"
        ? body.title.trim().slice(0, 100)
        : "New Conversation";

    const conversation = await prisma.aIConversation.create({
      data: {
        userId: authReq.user.userId,
        title: title || "New Conversation",
      },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.status(201).json({
      success: true,
      conversation,
    });
  } catch (error) {
    console.error("CREATE CONVERSATION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create conversation.",
    });
  }
});

/* =====================================================
   3. GET SINGLE CONVERSATION
   GET /api/assistant/conversations/:conversationId
===================================================== */

router.get(
  "/conversations/:conversationId",
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const conversationId = getConversationId(req);

      if (!conversationId || typeof conversationId !== "string") {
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
        select: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
          messages: {
            select: {
              id: true,
              role: true,
              content: true,
              createdAt: true,
            },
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
      console.error("GET CONVERSATION ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to load conversation.",
      });
    }
  }
);

/* =====================================================
   4. DELETE CONVERSATION
   DELETE /api/assistant/conversations/:conversationId
===================================================== */

router.delete(
  "/conversations/:conversationId",
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const conversationId = getConversationId(req);

      if (!conversationId || typeof conversationId !== "string") {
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
      console.error("DELETE CONVERSATION ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to delete conversation.",
      });
    }
  }
);

/* =====================================================
   5. AI CHAT
   POST /api/assistant/chat
===================================================== */

router.post("/chat", aiChatLimiter, async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const body = req.body;

    if (
      !body ||
      typeof body.message !== "string" ||
      !body.message.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Message is required.",
      });
    }

    const message = body.message.trim();

    if (message.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Message must not exceed 2000 characters.",
      });
    }

    let conversationId: string | undefined;

    if (body.conversationId !== undefined) {
      if (
        typeof body.conversationId !== "string" ||
        !body.conversationId.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      const validatedConversationId = body.conversationId.trim();

      if (validatedConversationId.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID.",
        });
      }

      conversationId = validatedConversationId;
    }

    let conversation;

    if (conversationId) {
      conversation = await prisma.aIConversation.findFirst({
        where: {
          id: conversationId,
          userId: authReq.user.userId,
        },
        select: {
          id: true,
        },
      });

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found.",
        });
      }
    } else {
      conversation = await prisma.aIConversation.create({
        data: {
          userId: authReq.user.userId,
          title: message.slice(0, 60),
        },
        select: {
          id: true,
        },
      });

      conversationId = conversation.id;
    }

    const previousMessages = await prisma.aIChatMessage.findMany({
      where: {
        conversationId: conversationId!,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 20,
      select: {
        role: true,
        content: true,
      },
    });

    const chatHistory = previousMessages.reverse();

    await prisma.aIChatMessage.create({
      data: {
        conversationId: conversationId!,
        role: "user",
        content: message,
      },
    });

    const input = [
      ...chatHistory.map((item) => ({
        role: item.role as "user" | "assistant",
        content: item.content,
      })),
      {
        role: "user" as const,
        content: message,
      },
    ];

    const aiResponse = await openai.responses.create({
      model: "gpt-6-luna",
      instructions: AI_INSTRUCTIONS,
      input,
    });

    const reply =
      aiResponse.output_text?.trim() ||
      "Sorry, I could not generate a response. Please try again.";

    await prisma.aIChatMessage.create({
      data: {
        conversationId: conversationId!,
        role: "assistant",
        content: reply,
      },
    });

    await prisma.aIConversation.updateMany({
      where: {
        id: conversationId!,
        userId: authReq.user.userId,
      },
      data: {
        updatedAt: new Date(),
      },
    });

    return res.status(200).json({
      success: true,
      conversationId,
      reply,
    });
  } catch (error) {
    console.error("AI CHAT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to process your message. Please try again.",
    });
  }
});

export default router;


