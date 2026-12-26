"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";
import NotificationPermission from "../NotificationPermission";
import NotificationBell from "../components/NotificationBell";

interface Hospital {
  id: string;
  name: string;
  address: string;
  city: string;
  totalBeds: number;
  availableBeds: number;
  totalIcuBeds: number;
  availableIcuBeds: number;
  availabilityStatus: string;
  availabilityVerifiedAt: string | null;
  availabilityVerifiedBy: {
    name: string;
  } | null;
}

interface EmergencyRequest {
  id: string;
  symptoms: string | null;
  severity: string | null;
  severityScore: number | null;
  latitude: number;
  longitude: number;
  status: string;
  createdAt: string;
  patient: {
    name: string;
    phone: string;
  } | null;
}

interface HospitalResponse {
  id: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
  emergency: EmergencyRequest;
  hospital: {
    id: string;
    name: string;
    address: string;
  };
}

export default function HospitalDashboard() {
  const router = useRouter();
  const unauthorizedHandled = useRef(false);

  const handleUnauthorized = useCallback(() => {
    if (unauthorizedHandled.current) return;

    unauthorizedHandled.current = true;

    localStorage.removeItem("mediroute_token");
    localStorage.removeItem("mediroute_user");

    router.replace("/login");
  }, [router]);

  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [availableBeds, setAvailableBeds] = useState("");
  const [availableIcuBeds, setAvailableIcuBeds] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [refreshTime, setRefreshTime] = useState(Date.now());

  const [requests, setRequests] = useState<HospitalResponse[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const [requestError, setRequestError] = useState("");
  const [requestSuccess, setRequestSuccess] = useState("");

  const calculateAge = (date: string | null) => {
    if (!date) return null;

    return Math.max(
      0,
      (refreshTime - new Date(date).getTime()) / 60000
    );
  };

  const verificationAge = calculateAge(
    hospital?.availabilityVerifiedAt ?? null
  );

  const isVerified =
    hospital?.availabilityStatus === "VERIFIED" &&
    verificationAge !== null &&
    verificationAge < 30;

  // LOAD HOSPITAL DETAILS
  const loadHospital = useCallback(async () => {
    try {
      setError("");

      const savedToken = localStorage.getItem("mediroute_token");
      const savedUser = localStorage.getItem("mediroute_user");

      if (!savedToken || !savedUser) {
        handleUnauthorized();
        return;
      }

      let user;

      try {
        user = JSON.parse(savedUser);
      } catch {
        handleUnauthorized();
        return;
      }

      if (user.role !== "HOSPITAL_STAFF") {
        router.replace("/dashboard");
        return;
      }

      const response = await fetch(
        `${API_URL}/hospital-availability/my-hospital`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${savedToken}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.status === 403) {
        setError(data.message || "Hospital staff access required.");
        return;
      }

      if (!response.ok || !data.success) {
        setError(data.message || "Unable to load hospital details.");
        return;
      }

      setHospital(data.hospital);
      setAvailableBeds(String(data.hospital.availableBeds));
      setAvailableIcuBeds(String(data.hospital.availableIcuBeds));
    } catch {
      setError("Unable to connect to the MediRoute server.");
    } finally {
      setLoading(false);
    }
  }, [router, handleUnauthorized]);

  // LOAD INCOMING EMERGENCY REQUESTS
  const loadRequests = useCallback(async () => {
    try {
      const savedToken = localStorage.getItem("mediroute_token");

      if (!savedToken) {
        handleUnauthorized();
        setRequestsLoading(false);
        return;
      }

      const response = await fetch(
        `${API_URL}/hospital-responses/my-requests`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${savedToken}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.status === 403) {
        setRequestError(
          data.message || "Hospital staff access required."
        );
        return;
      }

      if (!response.ok || !data.success) {
        setRequestError(
          data.message || "Unable to load emergency requests."
        );
        return;
      }

      setRequests(data.requests || []);
      setRequestError("");
    } catch {
      setRequestError(
        "Unable to connect to emergency request service."
      );
    } finally {
      setRequestsLoading(false);
    }
  }, [handleUnauthorized]);

  // INITIAL LOAD AND AUTOMATIC REFRESH
  useEffect(() => {
    loadHospital();
    loadRequests();

    const requestInterval = setInterval(() => {
      loadRequests();
    }, 15000);

    const verificationInterval = setInterval(() => {
      setRefreshTime(Date.now());
    }, 30000);

    return () => {
      clearInterval(requestInterval);
      clearInterval(verificationInterval);
    };
  }, [loadHospital, loadRequests]);

  // VERIFY BED AVAILABILITY
  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const beds = Number(availableBeds);
    const icuBeds = Number(availableIcuBeds);

    if (
      !Number.isInteger(beds) ||
      !Number.isInteger(icuBeds) ||
      beds < 0 ||
      icuBeds < 0
    ) {
      setError("Please enter valid non-negative whole numbers.");
      return;
    }

    if (!hospital) return;

    if (beds > hospital.totalBeds) {
      setError("Available beds cannot exceed total beds.");
      return;
    }

    if (icuBeds > hospital.totalIcuBeds) {
      setError("Available ICU beds cannot exceed total ICU beds.");
      return;
    }

    try {
      setSaving(true);

      const savedToken = localStorage.getItem("mediroute_token");

      if (!savedToken) {
        handleUnauthorized();
        return;
      }

      const response = await fetch(
        `${API_URL}/hospital-availability/verify`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${savedToken}`,
          },
          body: JSON.stringify({
            availableBeds: beds,
            availableIcuBeds: icuBeds,
          }),
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.status === 403) {
        setError(data.message || "Hospital staff access required.");
        return;
      }

      if (!response.ok || !data.success) {
        setError(data.message || "Availability update failed.");
        return;
      }

      setHospital(data.hospital);
      setAvailableBeds(String(data.hospital.availableBeds));
      setAvailableIcuBeds(String(data.hospital.availableIcuBeds));

      setRefreshTime(Date.now());

      setSuccess(
        "Hospital availability successfully verified and updated."
      );
    } catch {
      setError("Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  // ACCEPT OR REJECT EMERGENCY
  const handleEmergencyResponse = async (
    responseId: string,
    status: "ACCEPTED" | "REJECTED"
  ) => {
    const confirmation =
      status === "ACCEPTED"
        ? "Are you sure your hospital can accept this emergency?"
        : "Are you sure you want to reject this emergency?";

    if (!window.confirm(confirmation)) return;

    try {
      setRespondingId(responseId);
      setRequestError("");
      setRequestSuccess("");

      const savedToken = localStorage.getItem("mediroute_token");

      if (!savedToken) {
        handleUnauthorized();
        return;
      }

      const response = await fetch(
        `${API_URL}/hospital-responses/${responseId}/respond`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${savedToken}`,
          },
          body: JSON.stringify({
            status,
            message:
              status === "ACCEPTED"
                ? "Hospital has accepted the emergency request."
                : "Hospital cannot accept this emergency request.",
          }),
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      if (response.status === 403) {
        setRequestError(
          data.message || "Hospital staff access required."
        );
        return;
      }

      if (!response.ok || !data.success) {
        setRequestError(
          data.message || "Unable to process hospital response."
        );

        await loadRequests();
        return;
      }

      setRequestSuccess(
        status === "ACCEPTED"
          ? "Emergency request accepted successfully."
          : "Emergency request rejected successfully."
      );

      await loadRequests();
    } catch {
      setRequestError(
        "Unable to connect to the hospital response service."
      );
    } finally {
      setRespondingId(null);
    }
  };

  // LOGOUT
  const handleLogout = () => {
    localStorage.removeItem("mediroute_token");
    localStorage.removeItem("mediroute_user");

    router.replace("/login");
  };

  // LOADING SCREEN
  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-blue-50">
        <p className="text-lg font-semibold text-blue-700">
          Loading Hospital Dashboard...
        </p>
      </main>
    );
  }

  // MAIN DASHBOARD
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="bg-white border-b shadow-sm">
        <div className="max-w-6xl mx-auto px-5 py-5 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-blue-700">
              MediRoute AI
            </h1>
            <p className="text-sm text-gray-500">
              Hospital Staff Portal
            </p>
          </div>

          <div className="flex items-center gap-4">
            <NotificationBell />

            <button
              onClick={handleLogout}
              className="bg-red-50 text-red-600 px-4 py-2 rounded-lg font-semibold hover:bg-red-100"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-5 md:p-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold text-gray-900">
            Hospital Dashboard
          </h2>

          <p className="text-gray-600 mt-2">
            Manage emergency requests and verify hospital bed availability.
          </p>
        </div>

        <section className="bg-white rounded-2xl shadow-sm p-5 mb-8 border border-blue-100">
          <h3 className="text-lg font-bold text-gray-800 mb-2">
            🔔 Emergency Notifications
          </h3>

          <p className="text-sm text-gray-600 mb-4">
            Enable browser notifications to receive new emergency alerts
            when you are logged in as hospital staff.
          </p>

          <NotificationPermission />
        </section>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6">
            {error}
          </div>
        )}

        {success && (
          <div className="bg-green-50 border border-green-200 text-green-700 p-4 rounded-xl mb-6">
            {success}
          </div>
        )}

        <section className="bg-white rounded-2xl shadow-sm border p-6 md:p-8 mb-8">
          <div className="flex flex-col sm:flex-row justify-between gap-3 mb-6">
            <div>
              <h3 className="text-2xl font-bold text-gray-900">
                🚨 Incoming Emergency Requests
              </h3>

              <p className="text-gray-500 text-sm mt-2">
                Review patient emergencies and respond to requests.
              </p>
            </div>

            <button
              onClick={loadRequests}
              disabled={requestsLoading}
              className="bg-blue-50 text-blue-700 px-5 py-2 rounded-lg font-semibold hover:bg-blue-100 disabled:opacity-50"
            >
              ↻ Refresh
            </button>
          </div>

          {requestError && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-5">
              {requestError}
            </div>
          )}

          {requestSuccess && (
            <div className="bg-green-50 border border-green-200 text-green-700 p-4 rounded-xl mb-5">
              {requestSuccess}
            </div>
          )}

          {requestsLoading ? (
            <div className="text-center py-10 text-blue-700 font-semibold">
              Loading emergency requests...
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-xl">
              <div className="text-5xl mb-4">🥳</div>

              <h4 className="text-lg font-bold text-gray-800">
                No Emergency Requests
              </h4>

              <p className="text-gray-500 text-sm mt-2">
                New emergency requests will appear here when available.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex justify-between items-center">
                <p className="text-gray-600 font-medium">
                  Total Requests: {requests.length}
                </p>

                <p className="text-sm text-gray-400">
                  Auto-refresh: 15 seconds
                </p>
              </div>

              {requests.map((request) => {
                const emergency = request.emergency;
                const severity = emergency.severity || "UNASSESSED";

                const severityColor =
                  severity === "CRITICAL"
                    ? "bg-red-100 text-red-700"
                    : severity === "HIGH"
                      ? "bg-orange-100 text-orange-700"
                      : severity === "MEDIUM"
                        ? "bg-yellow-100 text-yellow-700"
                        : "bg-blue-100 text-blue-700";

                const statusColor =
                  request.status === "ACCEPTED"
                    ? "bg-green-100 text-green-700"
                    : request.status === "REJECTED"
                      ? "bg-red-100 text-red-700"
                      : "bg-yellow-100 text-yellow-700";

                return (
                  <article
                    key={request.id}
                    className="border border-gray-200 rounded-2xl p-5 md:p-6"
                  >
                    <div className="flex flex-col sm:flex-row justify-between gap-3">
                      <div>
                        <p className="text-xs text-gray-500 font-semibold uppercase">
                          Emergency Request
                        </p>

                        <h4 className="text-lg font-bold text-gray-900 mt-1">
                          {emergency.id.slice(0, 8).toUpperCase()}
                        </h4>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold ${severityColor}`}
                        >
                          {severity}
                        </span>

                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold ${statusColor}`}
                        >
                          {request.status}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
                      {/* PATIENT INFORMATION */}
                      <div className="bg-slate-50 rounded-xl p-4">
                        <p className="text-xs text-gray-500 uppercase font-semibold">
                          Patient Information
                        </p>

                        {request.status === "ACCEPTED" &&
                        emergency.patient ? (
                          <>
                            <p className="font-bold text-gray-900 mt-2">
                              {emergency.patient.name}
                            </p>

                            <p className="text-gray-600 text-sm mt-1">
                              Phone: {emergency.patient.phone}
                            </p>
                          </>
                        ) : (
                          <p className="text-gray-500 text-sm mt-2">
                            Patient contact details are available only
                            after accepting the request.
                          </p>
                        )}
                      </div>

                      {/* EMERGENCY INFORMATION */}
                      <div className="bg-slate-50 rounded-xl p-4">
                        <p className="text-xs text-gray-500 uppercase font-semibold">
                          Emergency Information
                        </p>

                        <p className="font-semibold text-gray-900 mt-2">
                          Severity Score:{" "}
                          {emergency.severityScore ?? "Not assessed"}
                        </p>

                        <p className="text-gray-600 text-sm mt-2">
                          Submitted:{" "}
                          {new Date(emergency.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5">
                      <p className="text-sm font-bold text-gray-800 mb-2">
                        Patient Symptoms
                      </p>

                      <p className="bg-orange-50 border border-orange-100 text-gray-800 rounded-xl p-4">
                        {emergency.symptoms || "Symptoms not provided."}
                      </p>
                    </div>

                    <div className="mt-5">
                      <p className="text-sm font-bold text-gray-800 mb-2">
                        Emergency Location
                      </p>

                      <p className="text-sm text-gray-600">
                        Latitude: {emergency.latitude}
                      </p>

                      <p className="text-sm text-gray-600">
                        Longitude: {emergency.longitude}
                      </p>

                      <a
                        href={`https://www.google.com/maps?q=${emergency.latitude},${emergency.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block mt-2 text-blue-600 font-semibold text-sm hover:underline"
                      >
                        View Patient Location on Map →
                      </a>
                    </div>

                    {request.status === "PENDING" &&
                    emergency.status === "REQUESTED" ? (
                      <div className="flex flex-col sm:flex-row gap-3 mt-6">
                        <button
                          onClick={() =>
                            handleEmergencyResponse(
                              request.id,
                              "ACCEPTED"
                            )
                          }
                          disabled={respondingId !== null}
                          className="flex-1 bg-green-600 text-white py-3 rounded-xl font-bold hover:bg-green-700 disabled:opacity-50"
                        >
                          {respondingId === request.id
                            ? "Processing..."
                            : "✓ Accept Emergency"}
                        </button>

                        <button
                          onClick={() =>
                            handleEmergencyResponse(
                              request.id,
                              "REJECTED"
                            )
                          }
                          disabled={respondingId !== null}
                          className="flex-1 bg-red-600 text-white py-3 rounded-xl font-bold hover:bg-red-700 disabled:opacity-50"
                        >
                          {respondingId === request.id
                            ? "Processing..."
                            : "✕ Reject Emergency"}
                        </button>
                      </div>
                    ) : (
                      <div className="mt-6 bg-slate-50 rounded-xl p-4">
                        <p className="text-sm font-semibold text-gray-700">
                          Response Status: {request.status}
                        </p>

                        {request.message && (
                          <p className="text-sm text-gray-600 mt-2">
                            {request.message}
                          </p>
                        )}

                        {request.respondedAt && (
                          <p className="text-xs text-gray-500 mt-2">
                            Responded At:{" "}
                            {new Date(
                              request.respondedAt
                            ).toLocaleString()}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {hospital && (
          <>
            <section className="bg-white rounded-2xl shadow-sm border p-6 mb-6">
              <div className="flex flex-col md:flex-row justify-between gap-4">
                <div>
                  <p className="text-sm text-gray-500 mb-2">
                    Registered Hospital
                  </p>

                  <h3 className="text-2xl font-bold text-gray-900">
                    {hospital.name.trim()}
                  </h3>

                  <p className="text-gray-600 mt-2">
                    {hospital.address}, {hospital.city}
                  </p>
                </div>

                <div>
                  <span className="text-sm text-gray-500">
                    Availability Status
                  </span>

                  <div className="mt-2">
                    <span
                      className={`px-4 py-2 rounded-full text-sm font-bold ${
                        isVerified
                          ? "bg-green-100 text-green-700"
                          : hospital.availabilityStatus === "UNAVAILABLE"
                            ? "bg-red-100 text-red-700"
                            : "bg-yellow-100 text-yellow-700"
                      }`}
                    >
                      {isVerified
                        ? "VERIFIED"
                        : hospital.availabilityStatus === "UNAVAILABLE"
                          ? "UNAVAILABLE"
                          : "VERIFICATION REQUIRED"}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <p className="text-gray-500 font-medium">
                  Total General Beds
                </p>

                <h3 className="text-4xl font-bold text-blue-700 mt-3">
                  {hospital.totalBeds}
                </h3>

                <p className="text-gray-500 text-sm mt-2">
                  Registered hospital capacity
                </p>
              </div>

              <div className="bg-white rounded-2xl border shadow-sm p-6">
                <p className="text-gray-500 font-medium">
                  Total ICU Beds
                </p>

                <h3 className="text-4xl font-bold text-purple-700 mt-3">
                  {hospital.totalIcuBeds}
                </h3>

                <p className="text-gray-500 text-sm mt-2">
                  Registered ICU capacity
                </p>
              </div>
            </section>

            <section className="bg-white rounded-2xl shadow-sm border p-6 md:p-8 mb-6">
              <h3 className="text-xl font-bold text-gray-900">
                Update Bed Availability
              </h3>

              <p className="text-gray-600 text-sm mt-2 mb-6">
                Enter the current available beds and verify the information.
              </p>

              <form onSubmit={handleVerify}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-gray-800 font-semibold mb-2">
                      Available General Beds
                    </label>

                    <input
                      type="number"
                      min="0"
                      max={hospital.totalBeds}
                      step="1"
                      required
                      value={availableBeds}
                      onChange={(e) =>
                        setAvailableBeds(e.target.value)
                      }
                      className="w-full border border-gray-300 rounded-xl p-4 text-gray-900 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />

                    <p className="text-sm text-gray-500 mt-2">
                      Maximum: {hospital.totalBeds}
                    </p>
                  </div>

                  <div>
                    <label className="block text-gray-800 font-semibold mb-2">
                      Available ICU Beds
                    </label>

                    <input
                      type="number"
                      min="0"
                      max={hospital.totalIcuBeds}
                      step="1"
                      required
                      value={availableIcuBeds}
                      onChange={(e) =>
                        setAvailableIcuBeds(e.target.value)
                      }
                      className="w-full border border-gray-300 rounded-xl p-4 text-gray-900 bg-white focus:ring-2 focus:ring-purple-500 outline-none"
                    />

                    <p className="text-sm text-gray-500 mt-2">
                      Maximum: {hospital.totalIcuBeds}
                    </p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full md:w-auto mt-8 bg-blue-600 text-white px-8 py-4 rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving
                    ? "Verifying..."
                    : "✓ Verify Availability"}
                </button>
              </form>
            </section>

            <section className="bg-white rounded-2xl shadow-sm border p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-5">
                Verification Information
              </h3>

              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                  <span className="text-gray-600">
                    Last Verified At
                  </span>

                  <span className="font-semibold text-gray-900">
                    {hospital.availabilityVerifiedAt
                      ? new Date(
                          hospital.availabilityVerifiedAt
                        ).toLocaleString()
                      : "Not yet verified"}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                  <span className="text-gray-600">
                    Verified By
                  </span>

                  <span className="font-semibold text-gray-900">
                    {hospital.availabilityVerifiedBy?.name ||
                      "Not available"}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                  <span className="text-gray-600">
                    Verification Validity
                  </span>

                  <span className="font-semibold text-gray-900">
                    30 Minutes
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                  <span className="text-gray-600">
                    Verification Age
                  </span>

                  <span className="font-semibold text-gray-900">
                    {verificationAge !== null
                      ? `${verificationAge.toFixed(1)} minutes`
                      : "Not available"}
                  </span>
                </div>

                <div className="border-t pt-4">
                  {isVerified ? (
                    <p className="text-green-700 bg-green-50 p-4 rounded-xl font-medium">
                      ✓ Your bed availability verification is currently valid.
                    </p>
                  ) : (
                    <p className="text-orange-700 bg-orange-50 p-4 rounded-xl font-medium">
                      ⚠ Availability verification is pending or expired.
                      Please verify the current bed availability.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </>
        )}

        <p className="text-center text-gray-500 text-sm mt-8">
          MediRoute AI — Hospital Coordination Portal
        </p>

        <p className="text-center text-gray-400 text-xs mt-2">
          Availability is staff-reported information and is not independently confirmed live.
        </p>

        <p className="text-center text-gray-400 text-xs mt-2">
          Emergency notifications are prototype alerts, not a substitute for emergency services.
        </p>
      </div>
    </main>
  );
}