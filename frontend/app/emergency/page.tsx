"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";

interface AIPrediction {
severity: string;
severityScore: number | null;
severityExplanation: string;
recommendedAction: string;
}

export default function EmergencyPage() {
const router = useRouter();

const unauthorizedHandled = useRef(false);

const handleUnauthorized = useCallback(() => {
  if (unauthorizedHandled.current) return;

  unauthorizedHandled.current = true;

  localStorage.removeItem("mediroute_token");
  localStorage.removeItem("mediroute_user");

  router.replace("/login");
}, [router]);

const [symptoms, setSymptoms] = useState("");
const [latitude, setLatitude] = useState<number | null>(null);
const [longitude, setLongitude] = useState<number | null>(null);

const [locationLoading, setLocationLoading] = useState(false);
const [submitting, setSubmitting] = useState(false);

const [message, setMessage] = useState("");
const [error, setError] = useState("");
const [emergencyId, setEmergencyId] = useState("");

const [aiPrediction, setAiPrediction] =
useState<AIPrediction | null>(null);

// GET CURRENT GPS LOCATION
const getLocation = () => {
setError("");
setMessage("");

if (!navigator.geolocation) {
  setError("GPS location is not supported by your browser.");
  return;
}

setLocationLoading(true);

navigator.geolocation.getCurrentPosition(
  (position) => {
    const lat = position.coords.latitude;
    const lng = position.coords.longitude;

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setError("Invalid GPS coordinates received. Please try again.");
      setLocationLoading(false);
      return;
    }

    setLatitude(lat);
    setLongitude(lng);

    setLocationLoading(false);
    setMessage("Your GPS location has been detected successfully.");
  },
  (gpsError) => {
    setLocationLoading(false);

    if (gpsError.code === gpsError.PERMISSION_DENIED) {
      setError(
        "Location permission denied. Please allow location access."
      );
    } else if (gpsError.code === gpsError.TIMEOUT) {
      setError("Location detection timed out. Please try again.");
    } else {
      setError("Unable to detect your location. Please try again.");
    }
  },
  {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  }
);

};

// GET SEVERITY COLORS
const getSeverityStyle = (severity: string) => {
switch (severity) {
case "CRITICAL":
return "bg-red-100 text-red-800 border-red-300";

  case "HIGH":
    return "bg-orange-100 text-orange-800 border-orange-300";

  case "MEDIUM":
    return "bg-yellow-100 text-yellow-800 border-yellow-300";

  case "LOW":
    return "bg-green-100 text-green-800 border-green-300";

  default:
    return "bg-gray-100 text-gray-800 border-gray-300";
}

};

// SUBMIT EMERGENCY REQUEST
const submitEmergency = async () => {
if (submitting || emergencyId) {
return;
}

setError("");
setMessage("");
setAiPrediction(null);

const token = localStorage.getItem("mediroute_token");

if (!token) {
  handleUnauthorized();
  return;
}

if (!symptoms.trim()) {
  setError("Please describe your emergency.");
  return;
}

if (latitude === null || longitude === null) {
  setError("Please detect your GPS location first.");
  return;
}

if (
  !Number.isFinite(latitude) ||
  !Number.isFinite(longitude) ||
  latitude < -90 ||
  latitude > 90 ||
  longitude < -180 ||
  longitude > 180
) {
  setError("Invalid GPS coordinates. Please detect your location again.");
  return;
}

setSubmitting(true);

try {
  const response = await fetch(`${API_URL}/emergency/request`, {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      symptoms: symptoms.trim(),
      latitude,
      longitude,
    }),
  });

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  let data: {
  message?: string;
  emergency?: {
    id?: string;
  };
  aiPrediction?: AIPrediction | null;
};

  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid response received from the server.");
  }

  if (response.status === 403) {
    throw new Error(
      data.message ||
        "You are not authorized to submit emergency requests."
    );
  }

  if (!response.ok) {
    throw new Error(
      data.message || "Emergency request failed. Please try again."
    );
  }

  if (!data?.emergency?.id) {
    throw new Error(
      "The server response did not contain a valid emergency ID."
    );
  }

  setEmergencyId(data.emergency.id);

  setAiPrediction(data.aiPrediction || null);

  setMessage(
    "Your emergency request has been recorded successfully."
  );

  setSymptoms("");
} catch (err) {
  setError(
    err instanceof Error
      ? err.message
      : "Something went wrong. Please try again."
  );
} finally {
  setSubmitting(false);
}

};

return (
<main className="min-h-screen bg-gray-100 px-4 py-10 text-gray-900">
<div className="mx-auto max-w-2xl">

    {/* HEADER */}
    <div className="mb-8 text-center">
      <h1 className="text-3xl font-bold text-red-600">
        Emergency SOS
      </h1>

      <p className="mt-2 text-gray-600">
        Request emergency assistance through MediRoute AI.
      </p>
    </div>

    {/* EMERGENCY CARD */}
    <div className="rounded-2xl bg-white p-6 shadow-lg sm:p-8">

      <div className="mb-6 rounded-xl bg-red-50 p-4">
        <h2 className="font-semibold text-red-700">
          Emergency Assistance
        </h2>

        <p className="mt-2 text-sm text-red-600">
          Provide your current location and describe your emergency.
        </p>
      </div>

      {/* SYMPTOMS */}
      <label className="mb-2 block font-semibold">
        Describe your emergency
      </label>

      <textarea
        value={symptoms}
        onChange={(e) => setSymptoms(e.target.value)}
        placeholder="Example: Accident, breathing difficulty, chest pain..."
        rows={4}
        maxLength={2000}
        disabled={submitting || Boolean(emergencyId)}
        className="mb-2 w-full rounded-xl border border-gray-300 bg-white p-4 text-gray-900 outline-none focus:border-red-500 disabled:opacity-60"
      />

      <p className="mb-6 text-xs text-gray-500">
        {symptoms.length}/2000 characters
      </p>

      {/* GPS LOCATION */}
      <div className="mb-6 rounded-xl border border-gray-200 p-4">

        <h3 className="font-semibold">
          Your Current Location
        </h3>

        {latitude !== null && longitude !== null ? (
          <div className="mt-3 text-sm text-green-700">
            <p>GPS location detected successfully!</p>

            <p className="mt-1">
              Latitude: {latitude.toFixed(6)}
            </p>

            <p>
              Longitude: {longitude.toFixed(6)}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-gray-500">
            Your GPS location has not been detected yet.
          </p>
        )}

        <button
          type="button"
          onClick={getLocation}
          disabled={locationLoading || submitting || Boolean(emergencyId)}
          className="mt-4 w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {locationLoading
            ? "Detecting Location..."
            : "Detect My Location"}
        </button>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* SUCCESS MESSAGE */}
      {message && (
        <div
          role="status"
          className="mb-4 rounded-lg bg-green-100 p-3 text-sm text-green-700"
        >
          {message}
        </div>
      )}

      {/* EMERGENCY ID */}
      {emergencyId && (
        <div className="mb-6 rounded-lg bg-blue-50 p-4 text-sm text-blue-800">
          <p className="font-semibold">
            Emergency Request ID
          </p>

          <p className="mt-2 break-all">
            {emergencyId}
          </p>

          <p className="mt-3 font-semibold">
            Status: REQUESTED
          </p>
        </div>
      )}

      {/* AI SEVERITY RESULT */}
      {aiPrediction && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-gray-200">

          <div className="bg-blue-700 p-4 text-white">
            <h2 className="text-xl font-bold">
              MediRoute AI Assessment
            </h2>

            <p className="mt-1 text-sm text-blue-100">
              Preliminary symptom-based urgency assessment
            </p>
          </div>

          <div className="space-y-5 p-5">

            {/* SEVERITY */}
            <div>
              <p className="mb-2 text-sm font-semibold text-gray-600">
                Emergency Severity Level
              </p>

              <span
                className={`inline-block rounded-lg border px-4 py-2 text-lg font-bold ${getSeverityStyle(
                  aiPrediction.severity
                )}`}
              >
                {aiPrediction.severity}
              </span>
            </div>

            {/* SCORE */}
            <div>
              <div className="mb-2 flex justify-between">
                <p className="text-sm font-semibold text-gray-600">
                  Severity Score
                </p>

                <p className="font-bold text-gray-900">
                  {aiPrediction.severityScore !== null &&
                  Number.isFinite(aiPrediction.severityScore)
                    ? `${aiPrediction.severityScore}/100`
                    : "Not assessed"}
                </p>
              </div>

              {aiPrediction.severityScore !== null &&
                Number.isFinite(aiPrediction.severityScore) && (
                  <div className="h-3 overflow-hidden rounded-full bg-gray-200">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, aiPrediction.severityScore)
                        )}%`,
                      }}
                    />
                  </div>
                )}
            </div>

            {/* EXPLANATION */}
            <div className="rounded-xl bg-blue-50 p-4">
              <h3 className="font-bold text-blue-800">
                Assessment Explanation
              </h3>

              <p className="mt-2 text-sm leading-6 text-blue-900">
                {aiPrediction.severityExplanation}
              </p>
            </div>

            {/* RECOMMENDED ACTION */}
            <div className="rounded-xl bg-orange-50 p-4">
              <h3 className="font-bold text-orange-800">
                Recommended Action
              </h3>

              <p className="mt-2 text-sm leading-6 text-orange-900">
                {aiPrediction.recommendedAction}
              </p>
            </div>

            {/* DISCLAIMER */}
            <p className="text-xs leading-5 text-gray-500">
              This is an experimental, keyword-based prototype assessment.
              It is not a medical diagnosis or a clinically validated triage
              tool. Do not use its score to decide whether to seek care.
            </p>

          </div>
        </div>
      )}

      {/* SOS BUTTON */}
      <button
        type="button"
        onClick={submitEmergency}
        disabled={
          submitting ||
          Boolean(emergencyId) ||
          locationLoading
        }
        className="w-full rounded-xl bg-red-600 py-4 text-lg font-bold text-white shadow-md hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting
          ? "Submitting Request..."
          : emergencyId
            ? "REQUEST RECORDED"
            : "SUBMIT EMERGENCY REQUEST"}
      </button>

      <button
        type="button"
        onClick={() => router.push("/dashboard")}
        className="mt-4 w-full rounded-xl border border-gray-300 py-3 font-semibold text-gray-700 hover:bg-gray-100"
      >
        Back to Dashboard
      </button>
    </div>

    {/* SAFETY NOTICE */}
    <div className="mt-6 rounded-xl bg-yellow-50 p-4 text-sm text-yellow-800">
      <strong>Important:</strong> This is currently a prototype.
      Your request is recorded in the MediRoute AI database.
      Actual ambulance dispatch and real-time hospital coordination are
      not connected. For an actual emergency in India, call 112.
    </div>

  </div>
</main>

);
}



