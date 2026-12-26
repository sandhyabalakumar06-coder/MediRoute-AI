"use client";

import { useState } from "react";
import API_URL from "./lib/api";
function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);

  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);

  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

export default function NotificationPermission() {
  const [permission, setPermission] = useState(
    typeof Notification !== "undefined"
      ? Notification.permission
      : "default"
  );

  const [loading, setLoading] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState("");

  const enableNotifications = async () => {
    try {
      setLoading(true);
      setError("");

      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        throw new Error("Your browser does not support push notifications.");
      }

      const token = localStorage.getItem("mediroute_token");

      if (!token) {
        throw new Error("Please login before enabling notifications.");
      }

      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

      if (!publicKey) {
        throw new Error("VAPID public key is missing.");
      }

      const result = await Notification.requestPermission();

      setPermission(result);

      if (result !== "granted") {
        throw new Error("Notification permission was not granted.");
      }

      const registration = await navigator.serviceWorker.ready;

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const response = await fetch(
        `${API_URL}/push/subscribe`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
  endpoint: subscription.endpoint,
  keys: subscription.toJSON().keys,
}),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to save subscription.");
      }

      setSubscribed(true);

      alert("MediRoute push notifications enabled successfully!");

    } catch (error) {
      console.error("Push Notification Error:", error);

      setError(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-md">
      <div className="flex items-center gap-3">
        <span className="text-3xl">🔔</span>

        <h2 className="text-xl font-bold text-gray-900">
          Emergency Notifications
        </h2>
      </div>

      <p className="mt-3 text-sm leading-6 text-gray-700">
        Receive updates when a hospital responds to your emergency request.
      </p>

      {subscribed ? (
        <p className="mt-4 font-semibold text-green-700">
          ✓ Push Notifications Enabled
        </p>
      ) : (
        <button
          onClick={enableNotifications}
          disabled={loading}
          className="mt-4 rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
        >
          {loading ? "Enabling..." : "🔔 Enable Notifications"}
        </button>
      )}

      {permission === "denied" && (
        <p className="mt-3 text-sm text-red-600">
          Notifications are blocked. Enable them in browser settings.
        </p>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}