"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";

interface Notification {
  id: string;
  title: string;
  body: string;
  url: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationResponse {
  success: boolean;
  unreadCount: number;
  notifications: Notification[];
}

export default function NotificationBell() {
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fetch notifications
  const fetchNotifications = async () => {
    const token = localStorage.getItem("mediroute_token");

    if (!token) return;

    try {
      const response = await fetch(`${API_URL}/notifications`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) return;

      const data: NotificationResponse = await response.json();

      if (data.success) {
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (error) {
      console.error("Notification fetch failed:", error);
    }
  };

  // Automatic refresh every 10 seconds
  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(fetchNotifications, 10000);

    return () => clearInterval(interval);
  }, []);

  // Close dropdown outside click and Escape
  useEffect(() => {
    const handleOutsideClick = (event: globalThis.MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Mark one notification as read
  const markAsRead = async (notificationId: string) => {
    const token = localStorage.getItem("mediroute_token");

    if (!token) return;

    try {
      const response = await fetch(
        `${API_URL}/notifications/${notificationId}/read`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        await fetchNotifications();
      }
    } catch (error) {
      console.error("Unable to mark notification as read:", error);
    }
  };

  // Mark all as read
  const markAllAsRead = async () => {
    const token = localStorage.getItem("mediroute_token");

    if (!token) return;

    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/notifications/read-all`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        await fetchNotifications();
      }
    } catch (error) {
      console.error("Unable to mark all as read:", error);
    } finally {
      setLoading(false);
    }
  };

  // Delete notification
  const deleteNotification = async (
    notificationId: string,
    event: MouseEvent
  ) => {
    event.stopPropagation();

    const token = localStorage.getItem("mediroute_token");

    if (!token) return;

    try {
      const response = await fetch(
        `${API_URL}/notifications/${notificationId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.ok) {
        await fetchNotifications();
      }
    } catch (error) {
      console.error("Unable to delete notification:", error);
    }
  };

  // Open notification
  const openNotification = async (notification: Notification) => {
    if (!notification.isRead) {
      await markAsRead(notification.id);
    }

    setIsOpen(false);

    const targetUrl =
      notification.url &&
      notification.url.startsWith("/") &&
      !notification.url.startsWith("//")
        ? notification.url
        : "/dashboard";

    router.push(targetUrl);
  };

  // Format date and time
  const formatDate = (date: string) => {
    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Notification Bell */}
      <button
        type="button"
        onClick={() => setIsOpen((previous) => !previous)}
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-sm transition hover:bg-gray-100"
        aria-label="Notifications"
        aria-expanded={isOpen}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-6 w-6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M10 21h4"
          />
        </svg>

        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute right-0 z-50 mt-3 w-[350px] max-w-[90vw] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl sm:w-[400px]">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <div>
              <h3 className="text-base font-bold text-gray-900">
                Notifications
              </h3>

              <p className="text-xs text-gray-500">
                {unreadCount} unread notification(s)
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                disabled={loading}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50"
              >
                {loading ? "Please wait..." : "Mark all as read"}
              </button>
            )}
          </div>

          {/* Notification List */}
          <div className="max-h-[420px] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <div className="mb-2 text-3xl">🔔</div>

                <p className="font-semibold text-gray-700">
                  No notifications yet
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  New emergency updates will appear here.
                </p>
              </div>
            ) : (
              notifications.map((notification) => (
                <div
                  key={notification.id}
                  onClick={() => openNotification(notification)}
                  className={`flex cursor-pointer gap-3 border-b border-gray-100 px-4 py-3 transition hover:bg-gray-50 ${
                    !notification.isRead ? "bg-blue-50" : "bg-white"
                  }`}
                >
                  <div className="pt-1">
                    <span
                      className={`block h-2.5 w-2.5 rounded-full ${
                        notification.isRead
                          ? "bg-gray-300"
                          : "bg-blue-600"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-gray-900">
                      {notification.title}
                    </h4>

                    <p className="mt-1 break-words text-sm text-gray-600">
                      {notification.body}
                    </p>

                    <p className="mt-2 text-xs text-gray-400">
                      {formatDate(notification.createdAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(event) =>
                      deleteNotification(notification.id, event)
                    }
                    className="h-7 w-7 shrink-0 rounded-md text-gray-400 transition hover:bg-red-100 hover:text-red-600"
                    aria-label="Delete notification"
                    title="Delete notification"
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-gray-200 bg-gray-50 px-4 py-2 text-center">
            <p className="text-xs text-gray-500">
              MediRoute AI · Emergency Updates
            </p>
          </div>
        </div>
      )}
    </div>
  );
}