"use client";

import { useState, FormEvent, useRef, useEffect, useCallback } from "react";
import API_URL from "../lib/api";
import { useRouter } from "next/navigation";

interface ChatMessage {
id: string | number;
role: "user" | "assistant";
content: string;
createdAt?: string;
}

interface Conversation {
id: string;
title: string;
updatedAt: string;
messages: ChatMessage[];
}

const WELCOME_MESSAGE: ChatMessage = {
id: "welcome",
role: "assistant",
content:
"Hello! Hello! Welcome to MediRoute AI Medical Assistant.\n\nI can help you understand general health information and emergency-related guidance.\n\nHow can I help you today?",
};

export default function AssistantPage() {
const router = useRouter();
const [messages, setMessages] = useState<ChatMessage[]>([
WELCOME_MESSAGE,
]);

const [input, setInput] = useState("");
const [loading, setLoading] = useState(false);
const [error, setError] = useState("");

const [conversations, setConversations] = useState<Conversation[]>([]);
const [conversationId, setConversationId] = useState<string | null>(null);

const [historyLoading, setHistoryLoading] = useState(true);
const [sidebarOpen, setSidebarOpen] = useState(false);

const chatEndRef = useRef<HTMLDivElement>(null);

const unauthorizedHandled = useRef(false);

const handleUnauthorized = useCallback(() => {
  if (unauthorizedHandled.current) return;

  unauthorizedHandled.current = true;

  localStorage.removeItem("mediroute_token");
  localStorage.removeItem("mediroute_user");

  router.replace("/login");
}, [router]);

const getToken = () => {
return localStorage.getItem("mediroute_token");
};

// SCROLL TO LATEST MESSAGE
useEffect(() => {
chatEndRef.current?.scrollIntoView({
behavior: "smooth",
});
}, [messages, loading]);

// LOAD CONVERSATION LIST
const loadConversations = useCallback(async () => {
const token = getToken();

if (!token) {
  handleUnauthorized();
  setHistoryLoading(false);
  return;
}

try {
  const response = await fetch(
    `${API_URL}/assistant/conversations`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Unable to load chat history."
    );
  }

  setConversations(data.conversations || []);
} catch (err) {
  console.error("Conversation History Error:", err);

  setError(
    err instanceof Error
      ? err.message
      : "Unable to load chat history."
  );
} finally {
  setHistoryLoading(false);
}

}, [handleUnauthorized]);

// LOAD HISTORY WHEN PAGE OPENS
useEffect(() => {
loadConversations();
}, [loadConversations]);

// START NEW CHAT
const startNewChat = () => {
if (loading) return;

setConversationId(null);

setMessages([
  {
    ...WELCOME_MESSAGE,
    id: `welcome-${Date.now()}`,
  },
]);

setInput("");
setError("");
setSidebarOpen(false);

};

// OPEN PREVIOUS CONVERSATION
const openConversation = async (id: string) => {
if (loading) return;

const token = getToken();

if (!token) {
  handleUnauthorized();
  return;
}

try {
  setError("");

  const response = await fetch(
    `${API_URL}/assistant/conversations/${encodeURIComponent(id)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Unable to open conversation."
    );
  }

  const conversation = data.conversation;

  setConversationId(conversation.id);

  if (conversation.messages?.length > 0) {
    setMessages(conversation.messages);
  } else {
    setMessages([
      {
        ...WELCOME_MESSAGE,
        id: `welcome-${Date.now()}`,
      },
    ]);
  }

  setInput("");
  setSidebarOpen(false);
} catch (err) {
  setError(
    err instanceof Error
      ? err.message
      : "Unable to open conversation."
  );
}

};

// DELETE CONVERSATION
const deleteConversation = async (
id: string,
e: React.MouseEvent<HTMLButtonElement>
) => {
e.stopPropagation();

if (loading) return;

const confirmed = window.confirm(
  "Are you sure you want to delete this conversation?"
);

if (!confirmed) return;

const token = getToken();

if (!token) {
  handleUnauthorized();
  return;
}

try {
  const response = await fetch(
    `${API_URL}/assistant/conversations/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Unable to delete conversation."
    );
  }

  setConversations((previous) =>
    previous.filter((item) => item.id !== id)
  );

  if (conversationId === id) {
    startNewChat();
  }
} catch (err) {
  setError(
    err instanceof Error
      ? err.message
      : "Unable to delete conversation."
  );
}

};

// SEND MESSAGE
const sendMessage = async (e?: FormEvent) => {
e?.preventDefault();

const message = input.trim();

if (!message || loading) return;

const token = getToken();

if (!token) {
  handleUnauthorized();
  return;
}

const userMessage: ChatMessage = {
  id: `user-${Date.now()}`,
  role: "user",
  content: message,
};

setMessages((previous) => [
  ...previous,
  userMessage,
]);

setInput("");
setError("");
setLoading(true);

try {
  const response = await fetch(
    `${API_URL}/assistant/chat`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        message,
        ...(conversationId
          ? { conversationId }
          : {}),
      }),
    }
  );

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Unable to get AI response."
    );
  }

  if (!data.conversationId || !data.reply) {
    throw new Error("Invalid AI response received.");
  }

  setConversationId(data.conversationId);

  const assistantMessage: ChatMessage = {
    id: `assistant-${Date.now()}`,
    role: "assistant",
    content: data.reply,
  };

  setMessages((previous) => [
    ...previous,
    assistantMessage,
  ]);

  // Refresh sidebar after successful response
  await loadConversations();
} catch (err) {
  const errorMessage =
    err instanceof Error
      ? err.message
      : "Something went wrong.";

  setError(errorMessage);
} finally {
  setLoading(false);
}

};

// SUGGESTED QUESTIONS
const suggestions = [
"What are the common symptoms of dehydration?",
"What should I do during a medical emergency?",
"How can I maintain a healthy lifestyle?",
"What is first aid?",
];

// FORMAT DATE
const formatDate = (date: string) => {
return new Date(date).toLocaleDateString("en-IN", {
day: "2-digit",
month: "short",
year: "numeric",
});
};

// MAIN UI
return (
<main className="min-h-screen bg-slate-50 px-3 py-5 sm:px-5">
<div className="mx-auto max-w-7xl">
{/* HEADER */}
<header className="mb-5 flex flex-wrap items-center justify-between gap-4">
<div>
<button
onClick={() =>
(window.location.href = "/dashboard")
}
className="mb-3 text-sm font-medium text-blue-600 hover:text-blue-800"
>
← Back to Dashboard
</button>

        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          MediRoute AI Assistant
        </h1>

        <p className="mt-2 text-sm text-slate-600">
          Your AI-powered general health information assistant.
        </p>
      </div>

      <button
        onClick={startNewChat}
        disabled={loading}
        className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
      >
        + New Chat
      </button>
    </header>

    {/* MOBILE HISTORY BUTTON */}
    <button
      onClick={() => setSidebarOpen(!sidebarOpen)}
      className="mb-4 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-700 lg:hidden"
    >
      ≡ Chat History
      <span className="ml-2 text-slate-400">
        ({conversations.length})
      </span>
    </button>

    {/* MAIN LAYOUT */}
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_1fr]">
      {/* SIDEBAR */}
      <aside
        className={`${
          sidebarOpen ? "block" : "hidden"
        } rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:block`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">
            Chat History
          </h2>

          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
            {conversations.length}
          </span>
        </div>

        <button
          onClick={startNewChat}
          disabled={loading}
          className="mb-4 w-full rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-left text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
        >
          * Start a New Conversation
        </button>

        <div className="max-h-[500px] space-y-2 overflow-y-auto">
          {historyLoading && (
            <p className="py-5 text-center text-sm text-slate-500">
              Loading conversations...
            </p>
          )}

          {!historyLoading &&
            conversations.length === 0 && (
              <div className="py-8 text-center">
                <div className="mb-2 text-3xl">
                  Chat
                </div>

                <p className="text-sm font-medium text-slate-600">
                  No conversations yet
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Your chats will appear here.
                </p>
              </div>
            )}

          {conversations.map((conversation) => (
            <div
              key={conversation.id}
              onClick={() =>
                openConversation(conversation.id)
              }
              className={`group cursor-pointer rounded-xl border p-3 transition ${
                conversationId === conversation.id
                  ? "border-blue-300 bg-blue-50"
                  : "border-slate-100 bg-white hover:border-blue-200 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {conversation.title || "New Conversation"}
                  </p>

                  <p className="mt-1 truncate text-xs text-slate-500">
                    {conversation.messages?.[0]?.content ||
                      "No messages yet"}
                  </p>

                  <p className="mt-2 text-[11px] text-slate-400">
                    {formatDate(conversation.updatedAt)}
                  </p>
                </div>

                <button
                  onClick={(e) =>
                    deleteConversation(
                      conversation.id,
                      e
                    )
                  }
                  title="Delete conversation"
                  disabled={loading}
                  className="rounded-lg px-2 py-1 text-sm text-slate-400 opacity-100 transition hover:bg-red-100 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 disabled:opacity-30"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* CHAT AREA */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        {/* CHAT HEADER */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-2xl">
              MR
            </div>

            <div>
              <h2 className="font-bold text-slCE:ate-900">
                AI Health Assistant
              </h2>

              <p className="text-xs text-green-600">
                ● AI Service
              </p>
            </div>
          </div>

          <button
            onClick={startNewChat}
            disabled={loading}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            Clear / New
          </button>
        </div>

        {/* MEDICAL SAFETY NOTICE */}
        <div className="border-b border-amber-200 bg-amber-50 p-3 sm:p-4">
          <p className="text-sm font-semibold text-amber-900">
            NOTICE: Important Medical Notice
          </p>

          <p className="mt-1 text-xs leading-6 text-amber-800 sm:text-sm">
            This AI assistant provides general health
            information only. It cannot diagnose diseases
            or prescribe medicines. Always consult a
            qualified healthcare professional.
          </p>

          <p className="mt-1 text-xs font-bold text-red-700 sm:text-sm">
            EMERGENCY: For real emergencies in India, call 112 immediately.
          </p>
        </div>

        {/* MESSAGES */}
        <div className="h-[430px] space-y-5 overflow-y-auto bg-slate-50 p-4 sm:h-[480px] sm:p-5">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${
                message.role === "user"
                  ? "justify-end"
                  : "justify-start"
              }`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[85%] ${
                  message.role === "user"
                    ? "rounded-br-sm bg-blue-600 text-white"
                    : "rounded-bl-sm border border-slate-200 bg-white text-slate-800"
                }`}
              >
                <p className="mb-1 text-xs font-semibold opacity-70">
                  {message.role === "user"
                    ? "You"
                    : "MediRoute AI"}
                </p>

                <p className="whitespace-pre-wrap break-words text-sm leading-7">
                  {message.content}
                </p>
              </div>
            </div>
          ))}

          {/* LOADING */}
          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-white px-5 py-4 shadow-sm">
                <p className="text-sm font-medium text-slate-600">
                  MediRoute AI is thinking...
                </p>

                <div className="mt-2 flex gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-blue-500" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-blue-500 [animation-delay:150ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-blue-500 [animation-delay:300ms]" />
                </div>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* ERROR */}
        {error && (
          <div className="border-t border-red-200 bg-red-50 px-5 py-3">
            <p className="text-sm text-red-700">
              Warning: {error}
            </p>
          </div>
        )}

        {/* SUGGESTED QUESTIONS */}
        {messages.length === 1 && (
          <div className="border-t border-slate-200 p-4">
            <p className="mb-3 text-sm font-semibold text-slate-700">
              Suggested Questions
            </p>

            <div className="flex flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                  className="rounded-full border border-blue-200 bg-blue-50 px-3 py-2 text-left text-xs text-blue-700 transition hover:bg-blue-100"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* MESSAGE INPUT */}
        <form
          onSubmit={sendMessage}
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 sm:gap-3 sm:p-4"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask your health-related question..."
            maxLength={2000}
            disabled={loading}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 sm:px-4"
          />

          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:px-6"
          >
            Send 
          </button>
        </form>
      </section>
    </div>

    {/* FOOTER */}
    <p className="mt-5 text-center text-xs leading-6 text-slate-500">
      MediRoute AI is an experimental information assistant.
      It does not replace professional medical care.
    </p>
  </div>
</main>

);
}

