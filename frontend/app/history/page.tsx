"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";
import dynamic from "next/dynamic";



const AmbulanceRouteMap = dynamic(
  () => import("../components/AmbulanceRouteMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] items-center justify-center rounded-xl bg-gray-100">
        Loading live route map...
      </div>
    ),
  }
);

interface Hospital {
  id: string;
  name: string;
  address: string;
  city: string;
}

interface Ambulance {
  id: string;
  vehicleNumber: string;
  driverName: string;
  latitude: number | null;
  longitude: number | null;
  isAvailable: boolean;
}

type HospitalResponseStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "CLOSED";

interface HospitalResponse {
  id: string;
  status: HospitalResponseStatus;
  message: string | null;
  hospital: Hospital;
}

interface Emergency {
  id: string;
  symptoms: string | null;
  severity: string | null;
  severityScore: number | null;
  severityExplanation: string | null;
  recommendedAction: string | null;
  latitude: number;
  longitude: number;
  status: string;
  createdAt: string;
  ambulance: Ambulance | null;
  hospitalResponses: HospitalResponse[];
}

interface RouteInfo {
  distanceKm: number;
  durationMinutes: number;
  etaMinutes: number | null;
  routingMethod: "OSRM" | "HAVERSINE_FALLBACK";
  coordinates: [number, number][] | null;
}

interface RouteResponse {
  success: boolean;
  message: string;
  route: RouteInfo;
}

interface AmbulanceLocation {
  id: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
}

interface LocationHistoryResponse {
  success: boolean;
  message: string;
  totalLocations: number;
  locations: AmbulanceLocation[];
}

export default function EmergencyHistoryPage() {
  const router = useRouter();
    const unauthorizedHandled = useRef(false);

  const handleUnauthorized = useCallback(() => {
    if (unauthorizedHandled.current) return;
 
    unauthorizedHandled.current = true;

    localStorage.removeItem("mediroute_token");
    localStorage.removeItem("mediroute_user");

    router.replace("/login");
  }, [router]);
  const [emergencies, setEmergencies] = useState<Emergency[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [notification, setNotification] = useState("");

  const [routeInformation, setRouteInformation] =
    useState<Record<string, RouteInfo>>({});

  // GPS history for each emergency.
  // Leaflet coordinate format: [latitude, longitude].
  const [locationHistory, setLocationHistory] =
    useState<Record<string, [number, number][]>>({});

  const [locationCounts, setLocationCounts] =
    useState<Record<string, number>>({});

  const previousStatuses = useRef<Record<string, string>>({});
  const firstFetch = useRef(true);
  const lastRouteFetch = useRef<Record<string, number>>({});

  useEffect(() => {
    const token = localStorage.getItem("mediroute_token");

    if (!token) {
      router.push("/login");
      return;
    }

    let isMounted = true;

    // ==========================================
    // FETCH OSRM ROAD ROUTE
    // ==========================================

    const fetchRouteInformation = async (emergency: Emergency) => {
      if (
        !emergency.ambulance ||
        typeof emergency.ambulance.latitude !== "number" ||
        typeof emergency.ambulance.longitude !== "number" ||
        !Number.isFinite(emergency.ambulance.latitude) ||
        !Number.isFinite(emergency.ambulance.longitude)
      ) {
        return;
      }

      const now = Date.now();
      const lastFetch = lastRouteFetch.current[emergency.id] || 0;

      if (now - lastFetch < 30000) {
        return;
      }

      lastRouteFetch.current[emergency.id] = now;

      try {
        const response = await fetch(
          `${API_URL}/emergency/${emergency.id}/route`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (response.status === 401) {
  handleUnauthorized();
  return;
}
        const data: RouteResponse = await response.json();

        if (!response.ok || !data.success || !data.route) {
          throw new Error(data.message || "Unable to calculate route");
        }

        if (!isMounted) return;

        setRouteInformation((previous) => ({
          ...previous,
          [emergency.id]: data.route,
        }));
      } catch (err) {
        console.error(
          `Route calculation failed for ${emergency.id}:`,
          err
        );

        lastRouteFetch.current[emergency.id] = Date.now() - 25000;
      }
    };

    // ==========================================
    // FETCH SAVED AMBULANCE GPS HISTORY
    // ==========================================

    const fetchLocationHistory = async (emergency: Emergency) => {
      if (
        !emergency.ambulance ||
        !["AMBULANCE_ASSIGNED", "PICKED_UP"].includes(
          emergency.status
        )
      ) {
        return;
      }

      try {
        const response = await fetch(
          `${API_URL}/emergency/${emergency.id}/locations`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );if (response.status === 401) {
  handleUnauthorized();
  return;
}

        const data: LocationHistoryResponse = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Unable to fetch GPS history"
          );
        }

        if (!isMounted) return;

        const coordinates: [number, number][] = (
          data.locations || []
        )
          .filter(
            (location) =>
              Number.isFinite(location.latitude) &&
              Number.isFinite(location.longitude)
          )
          .map((location) => [
            location.latitude,
            location.longitude,
          ]);

        setLocationHistory((previous) => ({
          ...previous,
          [emergency.id]: coordinates,
        }));

        setLocationCounts((previous) => ({
          ...previous,
          [emergency.id]: data.totalLocations ?? coordinates.length,
        }));
      } catch (err) {
        console.error(
          `GPS history fetch failed for ${emergency.id}:`,
          err
        );
      }
    };

    // ==========================================
    // FETCH EMERGENCY HISTORY
    // ==========================================

    const fetchHistory = async (initialLoad = false) => {
      try {
        const response = await fetch(
          `${API_URL}/emergency/my-requests`,
          {
            method: "GET",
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
          throw new Error(data.message || "Unable to fetch history");
        }

        if (!isMounted) return;

        const updatedEmergencies: Emergency[] =
          data.emergencies || [];

        // Hospital status notifications.
        if (!firstFetch.current) {
          for (const emergency of updatedEmergencies) {
            for (const hospitalResponse of emergency.hospitalResponses || []) {
              const responseKey =
                `${emergency.id}_${hospitalResponse.id}`;

              const previousStatus =
                previousStatuses.current[responseKey];

              if (
                previousStatus &&
                previousStatus !== hospitalResponse.status
              ) {
                if (hospitalResponse.status === "ACCEPTED") {
                  setNotification(
                    `${hospitalResponse.hospital.name} has accepted your emergency request.`
                  );
                }

                if (hospitalResponse.status === "REJECTED") {
                  setNotification(
                    `${hospitalResponse.hospital.name} could not accept your emergency request.`
                  );
                }

                if (hospitalResponse.status === "CLOSED") {
                  setNotification(
                    `${hospitalResponse.hospital.name}: Another hospital accepted your emergency.`
                  );
                }
              }

              previousStatuses.current[responseKey] =
                hospitalResponse.status;
            }
          }
        } else {
          for (const emergency of updatedEmergencies) {
            for (const hospitalResponse of emergency.hospitalResponses || []) {
              const responseKey =
                `${emergency.id}_${hospitalResponse.id}`;

              previousStatuses.current[responseKey] =
                hospitalResponse.status;
            }
          }

          firstFetch.current = false;
        }

        setEmergencies(updatedEmergencies);
        setError("");
        setLastUpdated(new Date());

        // Fetch route and GPS history for active emergencies.
        for (const emergency of updatedEmergencies) {
          if (
            ["AMBULANCE_ASSIGNED", "PICKED_UP"].includes(
              emergency.status
            )
          ) {
            void fetchRouteInformation(emergency);
            void fetchLocationHistory(emergency);
          }
        }
      } catch (err) {
        if (!isMounted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong"
        );
      } finally {
        if (isMounted && initialLoad) {
          setLoading(false);
        }
      }
    };

    void fetchHistory(true);

    const interval = setInterval(() => {
      void fetchHistory();
    }, 5000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
 }, [router, handleUnauthorized]);

  // ==========================================
  // STATUS COLORS
  // ==========================================

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "ACCEPTED":
        return "bg-green-100 text-green-800";
      case "REJECTED":
        return "bg-red-100 text-red-800";
      case "PENDING":
        return "bg-yellow-100 text-yellow-800";
      case "CLOSED":
        return "bg-gray-200 text-gray-800";
      case "COMPLETED":
        return "bg-blue-100 text-blue-800";
      case "AMBULANCE_ASSIGNED":
        return "bg-purple-100 text-purple-800";
      case "PICKED_UP":
        return "bg-indigo-100 text-indigo-800";
      case "CANCELLED":
        return "bg-gray-200 text-gray-700";
      default:
        return "bg-orange-100 text-orange-800";
    }
  };

  // ==========================================
  // STATUS LABELS
  // ==========================================

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "ACCEPTED":
        return "Hospital Accepted";
      case "REJECTED":
        return "Hospital Rejected";
      case "PENDING":
        return "Waiting for response";
      case "CLOSED":
        return "Closed - Another Hospital Accepted";
      case "COMPLETED":
        return "Completed";
      case "AMBULANCE_ASSIGNED":
        return "Ambulance Assigned";
      case "PICKED_UP":
        return "Patient Picked Up";
      case "CANCELLED":
        return "Cancelled";
      case "REQUESTED":
        return "Request Submitted";
      default:
        return status.replaceAll("_", " ");
    }
  };

  // ==========================================
  // SEVERITY COLORS
  // ==========================================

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
        return "bg-gray-100 text-gray-700 border-gray-300";
    }
  };

  // ==========================================
  // LIVE AMBULANCE TRACKING
  // ==========================================

  const renderAmbulanceTracking = (emergency: Emergency) => {
    const ambulance = emergency.ambulance;
    const route = routeInformation[emergency.id];

    const travelledCoordinates =
      locationHistory[emergency.id] || [];

    const totalGPSPoints =
      locationCounts[emergency.id] || travelledCoordinates.length;

    if (
      !ambulance ||
      !["AMBULANCE_ASSIGNED", "PICKED_UP"].includes(
        emergency.status
      )
    ) {
      return null;
    }

    const hasGPS =
      typeof ambulance.latitude === "number" &&
      typeof ambulance.longitude === "number" &&
      Number.isFinite(ambulance.latitude) &&
      Number.isFinite(ambulance.longitude);

    const hasEmergencyLocation =
      Number.isFinite(emergency.latitude) &&
      Number.isFinite(emergency.longitude);

    const googleMapsUrl = hasGPS
      ? `https://www.google.com/maps?q=${ambulance.latitude},${ambulance.longitude}`
      : "";

    const directionsUrl =
      hasGPS && hasEmergencyLocation
        ? `https://www.google.com/maps/dir/${ambulance.latitude},${ambulance.longitude}/${emergency.latitude},${emergency.longitude}`
        : "";

    return (
      <div className="rounded-xl border-2 border-blue-300 bg-blue-50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-bold text-blue-900">
            🚑 Live Ambulance Tracking
          </h3>

          <span className="flex items-center gap-2 rounded-full bg-green-100 px-3 py-2 text-xs font-bold text-green-800">
            <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" />
            AUTO REFRESH ACTIVE
          </span>
        </div>

        {/* AMBULANCE DETAILS */}

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg bg-white p-4">
            <p className="text-sm text-gray-500">
              Ambulance Vehicle Number
            </p>
            <p className="mt-2 text-xl font-bold text-blue-800">
              {ambulance.vehicleNumber}
            </p>
          </div>

          <div className="rounded-lg bg-white p-4">
            <p className="text-sm text-gray-500">Driver Name</p>
            <p className="mt-2 text-xl font-bold text-gray-900">
              {ambulance.driverName}
            </p>
          </div>
        </div>

        {/* ROAD DISTANCE AND ETA */}

        <div className="mt-5 rounded-xl border-2 border-green-300 bg-white p-5">
          <h4 className="text-lg font-bold text-green-900">
            🛣️ Ambulance to Patient Route
          </h4>

          {route ? (
            <>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg bg-blue-50 p-4">
                  <p className="text-sm font-medium text-gray-600">
                    Remaining Road Distance
                  </p>
                  <p className="mt-2 text-3xl font-bold text-blue-800">
                    {route.distanceKm.toFixed(2)} km
                  </p>
                </div>

                <div className="rounded-lg bg-green-50 p-4">
                  <p className="text-sm font-medium text-gray-600">
                    Estimated Travel Time
                  </p>
                  <p className="mt-2 text-3xl font-bold text-green-800">
                    {route.etaMinutes !== null
                      ? `${route.etaMinutes} min`
                      : "Unavailable"}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-lg bg-gray-50 p-3">
                <p className="text-sm text-gray-700">
                  Routing Method: <strong>{route.routingMethod}</strong>
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  {route.routingMethod === "OSRM"
                    ? "Road distance and estimated duration calculated using road-network data."
                    : "Straight-line fallback distance. Road travel time is unavailable."}
                </p>
              </div>
            </>
          ) : (
            <div className="mt-4 rounded-lg bg-yellow-50 p-4">
              <p className="font-semibold text-yellow-900">
                Calculating ambulance route...
              </p>
              <p className="mt-2 text-sm text-yellow-800">
                Distance and estimated travel time will appear when route calculation is available.
              </p>
            </div>
          )}

          <p className="mt-3 text-xs text-gray-500">
            Route information refreshes approximately every 30 seconds.
          </p>
        </div>

        {/* GPS LOCATION */}

        <div className="mt-4 rounded-lg bg-white p-4">
          <h4 className="font-bold text-gray-800">
            📍 Ambulance GPS Location
          </h4>

          {hasGPS ? (
            <>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500">Latitude</p>
                  <p className="font-semibold text-gray-900">
                    {ambulance.latitude!.toFixed(6)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Longitude</p>
                  <p className="font-semibold text-gray-900">
                    {ambulance.longitude!.toFixed(6)}
                  </p>
                </div>
              </div>

              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
              >
                View Ambulance on Google Maps
              </a>
            </>
          ) : (
            <p className="mt-3 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
              Waiting for the ambulance driver&apos;s GPS location. The driver must enable location tracking from the MediRoute Driver Dashboard.
            </p>
          )}
        </div>

        {/* GPS HISTORY SUMMARY */}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-green-200 bg-green-50 p-4">
            <p className="text-sm font-medium text-green-800">
              Saved GPS History Points
            </p>
            <p className="mt-2 text-2xl font-bold text-green-900">
              {totalGPSPoints}
            </p>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
            <p className="text-sm font-medium text-blue-800">
              GPS History Status
            </p>
            <p className="mt-2 font-bold text-blue-900">
              {totalGPSPoints > 0
                ? "GPS history available"
                : "Waiting for GPS history"}
            </p>
          </div>
        </div>

        {/* LIVE LEAFLET ROAD MAP */}

        {hasGPS && hasEmergencyLocation && (
          <div className="mt-5">
            <h4 className="mb-3 font-bold text-gray-800">
              🗺️ Live Ambulance Road Map
            </h4>

            <AmbulanceRouteMap
              ambulancePosition={[
                ambulance.latitude!,
                ambulance.longitude!,
              ]}
              destinationPosition={[
                emergency.latitude,
                emergency.longitude,
              ]}
              routeCoordinates={route?.coordinates ?? null}
              travelledCoordinates={travelledCoordinates}
            />

            {/* MAP LEGEND */}

            <div className="mt-3 flex flex-wrap gap-4 rounded-lg bg-white p-3 text-sm">
              <span className="flex items-center gap-2 text-gray-700">
                <span className="h-3 w-3 rounded-full bg-blue-600" />
                Ambulance
              </span>

              <span className="flex items-center gap-2 text-gray-700">
                <span className="h-3 w-3 rounded-full bg-red-600" />
                Patient Location
              </span>

              <span className="flex items-center gap-2 text-gray-700">
                <span className="h-1 w-6 rounded bg-blue-600" />
                Remaining Road Route
              </span>

              <span className="flex items-center gap-2 text-gray-700">
                <span className="h-1 w-6 rounded bg-green-600" />
                Travelled GPS Path
              </span>
            </div>

            {travelledCoordinates.length < 2 && (
              <p className="mt-2 rounded-lg bg-yellow-50 p-3 text-xs text-yellow-800">
                GPS history path will appear after at least two GPS location points have been recorded.
              </p>
            )}

            {!route?.coordinates?.length && (
              <p className="mt-2 text-xs text-yellow-800">
                Road route geometry is not currently available. The map still shows both locations.
              </p>
            )}
          </div>
        )}

        {/* PATIENT EMERGENCY LOCATION */}

        <div className="mt-5 rounded-lg border border-red-200 bg-white p-4">
          <h4 className="font-bold text-red-800">
            📌 Patient Emergency Location
          </h4>

          {hasEmergencyLocation ? (
            <>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500">Latitude</p>
                  <p className="font-semibold text-gray-900">
                    {emergency.latitude}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Longitude</p>
                  <p className="font-semibold text-gray-900">
                    {emergency.longitude}
                  </p>
                </div>
              </div>

              <a
                href={`https://www.google.com/maps?q=${emergency.latitude},${emergency.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
              >
                View Emergency Location
              </a>

              {directionsUrl && (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block rounded-lg bg-green-600 px-4 py-2 font-semibold text-white hover:bg-green-700 sm:ml-3"
                >
                  View Directions
                </a>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-gray-600">
              Emergency location is unavailable.
            </p>
          )}
        </div>

        <p className="mt-4 text-xs leading-5 text-gray-600">
          Tracking is based on GPS coordinates sent by the driver&apos;s device.
          Location accuracy and update frequency depend on device permissions
          and connectivity. Estimated travel time is a routing estimate,
          not a guaranteed arrival time. This prototype does not provide
          verified ambulance dispatch. For an actual emergency in India,
          call 112.
        </p>
      </div>
    );
  };

  // ==========================================
  // MAIN PAGE
  // ==========================================

  return (
    <main className="min-h-screen bg-gray-100 px-4 py-10 text-gray-900">
      <div className="mx-auto max-w-4xl">

        {/* HEADER */}

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-blue-700">
              Emergency History
            </h1>

            <p className="mt-2 text-gray-600">
              Track your emergency requests, hospital responses, and ambulance location.
            </p>
          </div>

          <button
            onClick={() => router.push("/dashboard")}
            className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Dashboard
          </button>
        </div>

        {/* NOTIFICATION */}

        {notification && (
          <div className="mb-6 rounded-xl border-2 border-green-300 bg-green-50 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex gap-3">
                <span className="text-3xl">🔔</span>

                <div>
                  <h2 className="font-bold text-green-900">
                    Emergency Status Update
                  </h2>

                  <p className="mt-2 text-sm text-green-800">
                    {notification}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setNotification("")}
                className="text-xl font-bold text-green-800"
                aria-label="Close notification"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* REFRESH INDICATOR */}

        {!loading && !error && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 animate-pulse rounded-full bg-green-500" />

              <p className="text-sm font-semibold text-green-800">
                Automatic refresh active (every 5 seconds)
              </p>
            </div>

            <p className="text-xs text-green-700">
              {lastUpdated
                ? `Last updated: ${lastUpdated.toLocaleTimeString()}`
                : "Updating..."}
            </p>
          </div>
        )}

        {/* LOADING */}

        {loading && (
          <div className="rounded-xl bg-white p-8 text-center shadow">
            Loading emergency history...
          </div>
        )}

        {/* ERROR */}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
            <h2 className="font-bold">
              Unable to Load History
            </h2>

            <p className="mt-2">{error}</p>

            <button
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700"
            >
              Try Again
            </button>
          </div>
        )}

        {/* EMPTY STATE */}

        {!loading && !error && emergencies.length === 0 && (
          <div className="rounded-xl bg-white p-10 text-center shadow">
            <div className="text-5xl">📋</div>

            <h2 className="mt-4 text-xl font-bold">
              No Emergency Requests Found
            </h2>

            <p className="mt-2 text-gray-500">
              Your emergency request history will appear here.
            </p>
          </div>
        )}

        {/* EMERGENCY HISTORY */}

        {!loading && !error && emergencies.length > 0 && (
          <div className="space-y-6">
            <div className="rounded-xl bg-white p-6 shadow">
              <p className="text-gray-500">
                Total Emergency Requests
              </p>

              <h2 className="mt-2 text-3xl font-bold text-blue-700">
                {emergencies.length}
              </h2>
            </div>

            {emergencies.map((emergency) => {
              const acceptedHospital =
                emergency.hospitalResponses?.find(
                  (response) => response.status === "ACCEPTED"
                );

              return (
                <div
                  key={emergency.id}
                  className="overflow-hidden rounded-xl bg-white shadow"
                >
                  {/* EMERGENCY HEADER */}

                  <div className="border-b bg-gray-50 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-lg font-bold">
                        🚨 Emergency Request
                      </h2>

                      <span
                        className={`rounded-full px-4 py-2 text-sm font-bold ${getStatusStyle(
                          emergency.status
                        )}`}
                      >
                        {getStatusLabel(emergency.status)}
                      </span>
                    </div>

                    <p className="mt-3 break-all text-xs text-gray-500">
                      Request ID: {emergency.id}
                    </p>
                  </div>

                  {/* DETAILS */}

                  <div className="space-y-5 p-5">
                    <div>
                      <p className="text-sm text-gray-500">
                        Symptoms
                      </p>

                      <p className="mt-1 font-semibold">
                        {emergency.symptoms || "Not provided"}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-sm text-gray-500">
                          Severity
                        </p>

                        <p className="mt-1 font-semibold">
                          {emergency.severity || "Not specified"}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm text-gray-500">
                          Request Date
                        </p>

                        <p className="mt-1 font-semibold">
                          {new Date(
                            emergency.createdAt
                          ).toLocaleString()}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm text-gray-500">
                          Latitude
                        </p>

                        <p className="mt-1 font-semibold">
                          {emergency.latitude}
                        </p>
                      </div>

                      <div>
                        <p className="text-sm text-gray-500">
                          Longitude
                        </p>

                        <p className="mt-1 font-semibold">
                          {emergency.longitude}
                        </p>
                      </div>
                    </div>

                    {/* AMBULANCE LIVE TRACKING */}

                    {renderAmbulanceTracking(emergency)}

                    {/* AI SEVERITY ASSESSMENT */}

                    <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-lg font-bold text-blue-900">
                          🤖 MediRoute AI Assessment
                        </h3>

                        <span
                          className={`rounded-full border px-4 py-2 text-sm font-bold ${getSeverityStyle(
                            emergency.severity || ""
                          )}`}
                        >
                          {emergency.severity || "UNASSESSED"}
                        </span>
                      </div>

                      <div className="mt-5">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold text-gray-700">
                            Severity Score
                          </p>

                          <p className="font-bold text-blue-900">
                            {emergency.severityScore !== null &&
                            emergency.severityScore !== undefined
                              ? `${emergency.severityScore}/100`
                              : "Not available"}
                          </p>
                        </div>

                        {emergency.severityScore !== null &&
                          emergency.severityScore !== undefined && (
                            <div className="mt-2 h-3 overflow-hidden rounded-full bg-gray-200">
                              <div
                                className={`h-full rounded-full ${
                                  emergency.severity === "CRITICAL"
                                    ? "bg-red-600"
                                    : emergency.severity === "HIGH"
                                    ? "bg-orange-500"
                                    : emergency.severity === "MEDIUM"
                                    ? "bg-yellow-500"
                                    : "bg-green-500"
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(
                                      0,
                                      emergency.severityScore
                                    )
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                      </div>

                      <div className="mt-5 rounded-lg bg-white p-4">
                        <h4 className="font-bold text-gray-800">
                          Assessment Explanation
                        </h4>

                        <p className="mt-2 text-sm leading-6 text-gray-700">
                          {emergency.severityExplanation ||
                            "No assessment explanation is available."}
                        </p>
                      </div>

                      <div className="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-4">
                        <h4 className="font-bold text-orange-900">
                          Recommended Action
                        </h4>

                        <p className="mt-2 text-sm leading-6 text-orange-900">
                          {emergency.recommendedAction ||
                            "Please contact a healthcare professional for guidance."}
                        </p>
                      </div>

                      <p className="mt-4 text-xs leading-5 text-gray-600">
                        Disclaimer: This is an experimental, keyword-based software assessment. It is not a medical diagnosis or clinically validated triage system. Do not delay emergency care based on this assessment.
                      </p>
                    </div>

                    {/* ACCEPTED HOSPITAL */}

                    {acceptedHospital && (
                      <div className="rounded-xl border-2 border-green-300 bg-green-50 p-5">
                        <h3 className="text-lg font-bold text-green-800">
                          ✅ Hospital Accepted Request
                        </h3>

                        <h4 className="mt-3 text-xl font-bold text-green-900">
                          {acceptedHospital.hospital.name}
                        </h4>

                        <p className="mt-2 text-sm text-green-800">
                          📍 {acceptedHospital.hospital.address},{" "}
                          {acceptedHospital.hospital.city}
                        </p>

                        {acceptedHospital.message && (
                          <p className="mt-3 rounded-lg bg-white p-3 text-sm text-gray-700">
                            {acceptedHospital.message}
                          </p>
                        )}
                      </div>
                    )}

                    {/* HOSPITAL RESPONSES */}

                    {emergency.hospitalResponses &&
                      emergency.hospitalResponses.length > 0 && (
                        <div className="border-t pt-5">
                          <h3 className="mb-4 text-lg font-bold">
                            🏥 Hospital Responses
                          </h3>

                          <div className="space-y-3">
                            {emergency.hospitalResponses.map(
                              (response) => (
                                <div
                                  key={response.id}
                                  className="rounded-xl border border-gray-200 p-4"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <h4 className="font-bold">
                                      {response.hospital.name}
                                    </h4>

                                    <span
                                      className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusStyle(
                                        response.status
                                      )}`}
                                    >
                                      {getStatusLabel(response.status)}
                                    </span>
                                  </div>

                                  <p className="mt-2 text-sm text-gray-600">
                                    📍 {response.hospital.address},{" "}
                                    {response.hospital.city}
                                  </p>

                                  {response.message && (
                                    <p className="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                                      {response.message}
                                    </p>
                                  )}

                                  {response.status === "CLOSED" && (
                                    <p className="mt-2 text-xs font-medium text-gray-600">
                                      This hospital no longer needs to respond because another hospital accepted the emergency.
                                    </p>
                                  )}
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      )}

                    {(!emergency.hospitalResponses ||
                      emergency.hospitalResponses.length === 0) && (
                      <div className="rounded-lg bg-gray-50 p-4">
                        <p className="text-sm text-gray-600">
                          No hospital responses are available for this request.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* NEW EMERGENCY */}

        <button
          onClick={() => router.push("/emergency")}
          className="mt-8 w-full rounded-xl bg-red-600 py-4 font-bold text-white hover:bg-red-700"
        >
          🚨 Create New Emergency Request
        </button>

        {/* NOTICE */}

        <div className="mt-6 rounded-xl border border-yellow-300 bg-yellow-50 p-4">
          <p className="text-sm leading-6 text-yellow-900">
            <strong>Prototype Notice:</strong> Hospital responses and availability shown here are development data. They do not confirm actual hospital acceptance, available beds, or emergency service readiness. GPS tracking depends on the drivers device, permissions, and internet connection. Route estimates are not guaranteed arrival times. For actual emergencies in India, call 112.
          </p>
        </div>
      </div>
    </main>
  );
}