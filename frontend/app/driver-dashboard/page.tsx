"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import NotificationBell from "../components/NotificationBell";
import API_URL from "../lib/api";

interface Patient {
  id?: string;
  name?: string;
  phone?: string;
}

interface Ambulance {
  id: string;
  vehicleNumber: string;
  driverName: string;
  phone?: string;
  latitude?: number | null;
  longitude?: number | null;
}

interface Assignment {
  id: string;
  symptoms?: string;
  severity?: string;
  severityScore?: number;
  severityExplanation?: string;
  recommendedAction?: string;
  latitude: number;
  longitude: number;
  status: string;
  createdAt: string;
  patient?: Patient;
  ambulance?: Ambulance;
}

export default function DriverDashboard() {
  const router = useRouter();
 const unauthorizedHandled = useRef(false);

const handleUnauthorized = useCallback(() => {
  if (unauthorizedHandled.current) return;

  unauthorizedHandled.current = true;

  localStorage.removeItem("mediroute_token");
  localStorage.removeItem("mediroute_user");

  trackingRef.current = false;
  setTrackingEnabled(false);

  router.replace("/login");
}, [router]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [gpsStatus, setGpsStatus] = useState("GPS not started");
  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const [trackingEnabled, setTrackingEnabled] = useState(false);

  const trackingRef = useRef(false);
  const locationBusyRef = useRef(false);

  const getToken = () => {
    return localStorage.getItem("mediroute_token");
  };

  // Fetch driver assignments
  const fetchAssignments = useCallback(async () => {
    const token = getToken();
if (!token) {
  handleUnauthorized();
  return;
}

    try {
      const response = await fetch(`${API_URL}/driver/my-assignments`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = await response.json();

      if (response.status === 401) {
  handleUnauthorized();
  return;
}

if (response.status === 403) {
  setError(data.message || "Driver access required.");
  return;
}
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to fetch assignments");
      }

      setAssignments(data.assignments || []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    fetchAssignments();

    const interval = window.setInterval(fetchAssignments, 15000);

    return () => window.clearInterval(interval);
  }, [fetchAssignments]);

  // Update GPS location in backend
  const sendLocationToBackend = useCallback(
    async (latitude: number, longitude: number) => {
      const token = getToken();

      if (!token) {
  handleUnauthorized();
  return;
}

      const response = await fetch(`${API_URL}/driver/location`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          latitude,
          longitude,
        }),
      });

      const data = await response.json();
     if (response.status === 401) {
  handleUnauthorized();
  return;
}

if (response.status === 403) {
  throw new Error(data.message || "Driver access required.");
}
      if (!response.ok || !data.success) {
        throw new Error(data.message || "GPS update failed");
      }
    },
    [handleUnauthorized]
  );

  // Read GPS and update backend
  const updateGPSLocation = useCallback(async () => {
    if (!trackingRef.current || locationBusyRef.current) {
      return;
    }

    if (!navigator.geolocation) {
      setGpsStatus("GPS is not supported by this browser");
      setTrackingEnabled(false);
      trackingRef.current = false;
      return;
    }

    locationBusyRef.current = true;

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const latitude = position.coords.latitude;
          const longitude = position.coords.longitude;

          setCurrentLocation({
            latitude,
            longitude,
          });

          await sendLocationToBackend(latitude, longitude);

          setGpsStatus(
            `Live location updated at ${new Date().toLocaleTimeString()}`
          );
        } catch (err) {
          setGpsStatus(
            err instanceof Error ? err.message : "GPS update failed"
          );
        } finally {
          locationBusyRef.current = false;
        }
      },
      (gpsError) => {
        locationBusyRef.current = false;

        switch (gpsError.code) {
          case gpsError.PERMISSION_DENIED:
            setGpsStatus("Location permission denied. Enable GPS access.");
            break;

          case gpsError.POSITION_UNAVAILABLE:
            setGpsStatus("Current GPS location unavailable.");
            break;

          case gpsError.TIMEOUT:
            setGpsStatus("GPS request timed out. Retrying...");
            break;

          default:
            setGpsStatus("Unable to detect GPS location.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, [sendLocationToBackend]);

  // Start GPS tracking
  const startTracking = () => {
    if (!navigator.geolocation) {
      setGpsStatus("GPS is not supported by this browser.");
      return;
    }

    trackingRef.current = true;
    setTrackingEnabled(true);
    setGpsStatus("Requesting GPS permission...");

    updateGPSLocation();
  };

  // Stop GPS tracking
  const stopTracking = () => {
    trackingRef.current = false;
    setTrackingEnabled(false);
    setGpsStatus("GPS tracking stopped.");
  };

  // Automatic GPS updates every 5 seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (trackingRef.current) {
        updateGPSLocation();
      }
    }, 5000);

    return () => window.clearInterval(interval);
  }, [updateGPSLocation]);

  // Stop tracking when no active assignment remains
  useEffect(() => {
    const hasActiveAssignment = assignments.some(
      (item) =>
        item.status === "AMBULANCE_ASSIGNED" ||
        item.status === "PICKED_UP"
    );

    if (!hasActiveAssignment && trackingRef.current) {
      stopTracking();
    }
  }, [assignments]);

  // Pickup / Complete actions
  const updateEmergency = async (
    emergencyId: string,
    action: "pickup" | "complete"
  ) => {
    const token = getToken();

    if (!token) {
  handleUnauthorized();
  return;
}

    const confirmed = window.confirm(
      action === "pickup"
        ? "Confirm that the patient has been picked up?"
        : "Confirm that the emergency journey is completed?"
    );

    if (!confirmed) return;

    setActionLoading(emergencyId);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/driver/${emergencyId}/${action}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const data = await response.json();
      if (response.status === 401) {
  handleUnauthorized();
  return;
}

if (response.status === 403) {
  throw new Error(data.message || "Driver access required.");
}
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update emergency");
      }

      setMessage(
        action === "pickup"
          ? "Patient pickup status updated successfully."
          : "Journey completed. Ambulance released successfully."
      );

      if (action === "complete") {
        stopTracking();
      }

      await fetchAssignments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong"
      );
    } finally {
      setActionLoading(null);
    }
  };

  // Logout
  const handleLogout = () => {
    stopTracking();

    localStorage.removeItem("mediroute_token");
    localStorage.removeItem("mediroute_user");

    router.replace("/login");
  };

  // Open Google Maps
  const openLocation = (latitude: number, longitude: number) => {
    window.open(
      `https://www.google.com/maps?q=${latitude},${longitude}`,
      "_blank"
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-lg font-semibold text-blue-700">
          Loading Driver Dashboard...
        </p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100">
      {/* Navigation */}
      <nav className="flex items-center justify-between bg-white px-5 py-4 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-blue-700">
            MediRoute AI
          </h1>

          <p className="text-sm text-gray-500">
            Driver Dashboard
          </p>
        </div>

        <div className="flex items-center gap-4">
          <NotificationBell />

          <button
            onClick={handleLogout}
            className="rounded-lg bg-red-500 px-5 py-2 text-white hover:bg-red-600"
          >
            Logout
          </button>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-5 py-8">
        {/* Welcome */}
        <section className="mb-8">
          <h2 className="text-3xl font-bold text-gray-900">
            Welcome, Driver! 👋
          </h2>

          <p className="mt-2 text-gray-600">
            Manage your assigned emergency trips here.
          </p>
        </section>

        {/* Messages */}
        {message && (
          <div className="mb-5 rounded-xl border border-green-300 bg-green-100 p-4 text-green-800">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl border border-red-300 bg-red-100 p-4 text-red-800">
            {error}
          </div>
        )}

        {/* Summary */}
        <section className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-gray-500">Active Assignments</p>

            <h3 className="mt-2 text-3xl font-bold text-blue-700">
              {assignments.length}
            </h3>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-gray-500">Ambulance</p>

            <h3 className="mt-2 text-2xl font-bold text-green-700">
              {assignments[0]?.ambulance?.vehicleNumber || "Not assigned"}
            </h3>
          </div>
        </section>

        {/* GPS Tracking */}
        <section className="mb-8 rounded-2xl border bg-white p-6 shadow-sm">
          <h3 className="mb-3 text-2xl font-bold text-gray-900">
            📍 Live Ambulance GPS Tracking
          </h3>

          <p className="mb-4 text-sm text-gray-600">
            Allow location access to update your ambulance location.
          </p>

          <div className="mb-4 rounded-xl bg-slate-50 p-4">
            <p className="font-semibold text-gray-800">
              GPS Status
            </p>

            <p className="mt-2 text-sm text-gray-700">
              {gpsStatus}
            </p>

            {currentLocation && (
              <div className="mt-4 space-y-2">
                <p className="text-sm text-gray-700">
                  Latitude: {currentLocation.latitude.toFixed(6)}
                </p>

                <p className="text-sm text-gray-700">
                  Longitude: {currentLocation.longitude.toFixed(6)}
                </p>

                <button
                  onClick={() =>
                    openLocation(
                      currentLocation.latitude,
                      currentLocation.longitude
                    )
                  }
                  className="font-semibold text-blue-700 hover:underline"
                >
                  View Current Location on Google Maps →
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            {!trackingEnabled ? (
              <button
                onClick={startTracking}
                disabled={assignments.length === 0}
                className="rounded-xl bg-green-600 px-6 py-3 font-bold text-white hover:bg-green-700 disabled:opacity-50"
              >
                📍 Start Live Tracking
              </button>
            ) : (
              <button
                onClick={stopTracking}
                className="rounded-xl bg-red-600 px-6 py-3 font-bold text-white hover:bg-red-700"
              >
                Stop Tracking
              </button>
            )}
          </div>
          {assignments.length === 0 && (
  <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
    GPS tracking will be available when an emergency is assigned to your ambulance.
  </p>
)}
          <p className="mt-4 text-xs text-gray-500">
            GPS updates are sent to the MediRoute backend every 5 seconds
            while tracking is active. Keep this dashboard open.
          </p>
        </section>

        {/* Assignments */}
        <section>
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-2xl font-bold text-gray-900">
              My Assigned Emergencies
            </h3>

            <button
              onClick={fetchAssignments}
              className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
            >
              Refresh
            </button>
          </div>

          {assignments.length === 0 ? (
            <div className="rounded-xl bg-white p-10 text-center shadow-sm">
              <div className="mb-4 text-5xl">🚑</div>

              <h4 className="text-xl font-bold text-gray-800">
                No Active Assignments
              </h4>

              <p className="mt-2 text-gray-500">
                New assigned emergencies will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {assignments.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                >
                  {/* Card Header */}
                  <div className="flex flex-col justify-between gap-3 bg-blue-50 p-5 sm:flex-row">
                    <div>
                      <h4 className="text-xl font-bold text-gray-900">
                        Emergency Assignment
                      </h4>

                      <p className="mt-1 text-sm text-gray-500">
                        ID: {item.id}
                      </p>
                    </div>

                    <span className="h-fit rounded-full bg-blue-100 px-4 py-2 text-sm font-bold text-blue-800">
                      {item.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="p-6">
                    {/* Patient Details */}
                    <h5 className="mb-3 text-lg font-bold text-gray-800">
                      👤 Patient Information
                    </h5>

                    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-sm text-gray-500">
                          Patient Name
                        </p>

                        <p className="font-semibold text-gray-900">
                          {item.patient?.name || "Not available"}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm text-gray-500">
                          Patient Phone
                        </p>

                        <p className="font-semibold text-gray-900">
                          {item.patient?.phone || "Not available"}
                        </p>
                      </div>
                    </div>

                    {/* Emergency Details */}
                    <h5 className="mb-3 text-lg font-bold text-gray-800">
                      🚨 Emergency Details
                    </h5>

                    <div className="mb-5 rounded-xl bg-red-50 p-4">
                      <p className="text-sm text-gray-500">
                        Symptoms
                      </p>

                      <p className="font-semibold text-gray-900">
                        {item.symptoms || "Not provided"}
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-gray-500">
                            Severity
                          </p>

                          <p className="font-bold text-red-700">
                            {item.severity || "Not available"}
                          </p>
                        </div>

                        <div>
                          <p className="text-sm text-gray-500">
                            Severity Score
                          </p>

                          <p className="font-bold text-red-700">
                            {item.severityScore ?? "Not available"}
                          </p>
                        </div>
                      </div>

                      {item.severityExplanation && (
                        <p className="mt-3 text-sm text-gray-700">
                          {item.severityExplanation}
                        </p>
                      )}

                      {item.recommendedAction && (
                        <p className="mt-3 text-sm text-gray-700">
                          <strong>Recommended Action:</strong>{" "}
                          {item.recommendedAction}
                        </p>
                      )}

                      <p className="mt-3 text-xs text-gray-500">
                        AI severity is experimental and is not a medical diagnosis.
                      </p>
                    </div>

                    {/* Ambulance Details */}
                    <h5 className="mb-3 text-lg font-bold text-gray-800">
                      🚑 Ambulance Details
                    </h5>

                    <p className="mb-5 font-semibold text-gray-900">
                      Vehicle:{" "}
                      {item.ambulance?.vehicleNumber || "Not available"}
                    </p>

                    {/* Emergency Location */}
                    <h5 className="mb-3 text-lg font-bold text-gray-800">
                      📍 Emergency Location
                    </h5>

                    <div className="mb-6 rounded-xl bg-slate-50 p-4">
                      <p className="text-sm text-gray-700">
                        Latitude: {item.latitude}
                      </p>

                      <p className="text-sm text-gray-700">
                        Longitude: {item.longitude}
                      </p>

                      <button
                        onClick={() =>
                          openLocation(item.latitude, item.longitude)
                        }
                        className="mt-3 font-semibold text-blue-700 hover:underline"
                      >
                        Open Emergency Location in Google Maps →
                      </button>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col gap-4 sm:flex-row">
                      {item.status === "AMBULANCE_ASSIGNED" && (
                        <button
                          disabled={actionLoading === item.id}
                          onClick={() =>
                            updateEmergency(item.id, "pickup")
                          }
                          className="flex-1 rounded-xl bg-green-600 py-4 font-bold text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          {actionLoading === item.id
                            ? "Updating..."
                            : "✓ Confirm Patient Pickup"}
                        </button>
                      )}

                      {item.status === "PICKED_UP" && (
                        <button
                          disabled={actionLoading === item.id}
                          onClick={() =>
                            updateEmergency(item.id, "complete")
                          }
                          className="flex-1 rounded-xl bg-blue-600 py-4 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {actionLoading === item.id
                            ? "Updating..."
                            : "✓ Complete Journey"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-12 pb-5 text-center text-gray-500">
          © 2026 MediRoute AI. Driver Emergency Coordination System.
        </footer>
      </div>
    </main>
  );
}