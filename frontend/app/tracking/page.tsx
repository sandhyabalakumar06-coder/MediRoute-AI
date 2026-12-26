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

interface Ambulance {
  id: string;
  vehicleNumber: string;
  driverName: string;
  latitude: number | null;
  longitude: number | null;
  isAvailable: boolean;
}

interface Emergency {
  id: string;
  symptoms: string | null;
  severity: string | null;
  latitude: number;
  longitude: number;
  status: string;
  createdAt: string;
  ambulance: Ambulance | null;
}

interface RouteInfo {
  distanceKm: number;
  durationMinutes: number;
  etaMinutes: number | null;
  routingMethod: "OSRM" | "HAVERSINE_FALLBACK";
  coordinates: [number, number][] | null;
}

interface AmbulanceLocation {
  id: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
}

export default function LiveTrackingPage() {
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
  const [routes, setRoutes] = useState<Record<string, RouteInfo>>({});
  const [gpsHistory, setGpsHistory] = useState<
    Record<string, [number, number][]>
  >({});
  const [gpsCounts, setGpsCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const lastRouteFetch = useRef<Record<string, number>>({});

  const fetchTrackingData = useCallback(async () => {
    const token = localStorage.getItem("mediroute_token");

    if (!token) {
      router.push("/login");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/emergency/my-requests`,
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
        throw new Error(data.message || "Unable to load emergencies");
      }

      const activeEmergencies: Emergency[] = (
        data.emergencies || []
      ).filter(
        (emergency: Emergency) =>
          emergency.ambulance &&
          ["AMBULANCE_ASSIGNED", "PICKED_UP"].includes(
            emergency.status
          )
      );

      setEmergencies(activeEmergencies);
      setError("");
      setLastUpdated(new Date());

      for (const emergency of activeEmergencies) {
        const ambulance = emergency.ambulance;

        if (!ambulance) continue;

        // Fetch road route every 30 seconds.
        const now = Date.now();
        const lastFetch =
          lastRouteFetch.current[emergency.id] || 0;

        if (
          typeof ambulance.latitude === "number" &&
          typeof ambulance.longitude === "number" &&
          now - lastFetch >= 30000
        ) {
          lastRouteFetch.current[emergency.id] = now;

          try {
            const routeResponse = await fetch(
              `${API_URL}/emergency/${emergency.id}/route`,
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              }
            );
            if (routeResponse.status === 401) {
  handleUnauthorized();
  return;
}
            const routeData = await routeResponse.json();

            if (routeResponse.ok && routeData.success) {
              setRoutes((previous) => ({
                ...previous,
                [emergency.id]: routeData.route,
              }));
            }
          } catch (routeError) {
            console.error("Route fetch failed:", routeError);
            lastRouteFetch.current[emergency.id] =
              Date.now() - 25000;
          }
        }

        // Fetch GPS history every 5 seconds.
        try {
          const gpsResponse = await fetch(
            `${API_URL}/emergency/${emergency.id}/locations`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );
          if (gpsResponse.status === 401) {
  handleUnauthorized();
  return;
}
          const gpsData = await gpsResponse.json();

          if (gpsResponse.ok && gpsData.success) {
            const coordinates: [number, number][] = (
              gpsData.locations || []
            )
              .filter(
                (location: AmbulanceLocation) =>
                  Number.isFinite(location.latitude) &&
                  Number.isFinite(location.longitude)
              )
              .map((location: AmbulanceLocation) => [
                location.latitude,
                location.longitude,
              ]);

            setGpsHistory((previous) => ({
              ...previous,
              [emergency.id]: coordinates,
            }));

            setGpsCounts((previous) => ({
              ...previous,
              [emergency.id]:
                gpsData.totalLocations ?? coordinates.length,
            }));
          }
        } catch (gpsError) {
          console.error("GPS history fetch failed:", gpsError);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load live tracking"
      );
    } finally {
      setLoading(false);
    }
  }, [router, handleUnauthorized]);

  useEffect(() => {
    const token = localStorage.getItem("mediroute_token");

    if (!token) {
      router.push("/login");
      return;
    }

    void fetchTrackingData();

    const interval = setInterval(() => {
      void fetchTrackingData();
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchTrackingData, router]);

  return (
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl">

        {/* HEADER */}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              onClick={() => router.push("/dashboard")}
              className="mb-3 font-semibold text-blue-600 hover:underline"
            >
              ← Back to Dashboard
            </button>

            <h1 className="text-3xl font-bold text-gray-900">
              Live Ambulance Tracking
            </h1>

            <p className="mt-2 text-gray-600">
              Monitor your assigned ambulance location and journey.
            </p>
          </div>

          <div className="rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-800">
            <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-green-500" />
            AUTO REFRESH ACTIVE
          </div>
        </div>

        {/* LAST UPDATED */}

        {lastUpdated && (
          <p className="mb-5 text-sm text-gray-500">
            Last updated: {lastUpdated.toLocaleTimeString()}
          </p>
        )}

        {/* LOADING */}

        {loading && (
          <div className="rounded-xl bg-white p-10 text-center shadow">
            <p className="text-lg font-semibold text-gray-700">
              Loading live tracking information...
            </p>
          </div>
        )}

        {/* ERROR */}

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
            {error}
          </div>
        )}

        {/* NO ACTIVE EMERGENCY */}

        {!loading && !error && emergencies.length === 0 && (
          <div className="rounded-xl border bg-white p-10 text-center shadow-sm">
            <div className="mb-4 text-5xl">🚑</div>

            <h2 className="text-xl font-bold text-gray-900">
              No Active Ambulance Tracking
            </h2>

            <p className="mt-3 text-gray-600">
              Live tracking will appear here after an ambulance
              has been assigned to your emergency request.
            </p>

            <button
              onClick={() => router.push("/history")}
              className="mt-6 rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
            >
              View Emergency History
            </button>
          </div>
        )}

        {/* ACTIVE EMERGENCIES */}

        <div className="space-y-8">
          {emergencies.map((emergency) => {
            const ambulance = emergency.ambulance!;
            const route = routes[emergency.id];

            const travelledCoordinates =
              gpsHistory[emergency.id] || [];

            const totalGPSPoints =
              gpsCounts[emergency.id] ||
              travelledCoordinates.length;

            const hasGPS =
              typeof ambulance.latitude === "number" &&
              typeof ambulance.longitude === "number" &&
              Number.isFinite(ambulance.latitude) &&
              Number.isFinite(ambulance.longitude);

            const hasDestination =
              Number.isFinite(emergency.latitude) &&
              Number.isFinite(emergency.longitude);

            return (
              <section
                key={emergency.id}
                className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7"
              >
                {/* EMERGENCY DETAILS */}

                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">
                      Emergency Tracking
                    </h2>

                    <p className="mt-1 break-all text-xs text-gray-500">
                      ID: {emergency.id}
                    </p>
                  </div>

                  <span className="rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-800">
                    {emergency.status.replaceAll("_", " ")}
                  </span>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-blue-50 p-4">
                    <p className="text-sm text-gray-600">
                      Emergency Severity
                    </p>
                    <p className="mt-2 text-xl font-bold text-blue-900">
                      {emergency.severity || "Not specified"}
                    </p>
                  </div>

                  <div className="rounded-xl bg-gray-50 p-4">
                    <p className="text-sm text-gray-600">
                      Request Date
                    </p>
                    <p className="mt-2 font-bold text-gray-900">
                      {new Date(
                        emergency.createdAt
                      ).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* AMBULANCE DETAILS */}

                <h3 className="mb-3 text-lg font-bold text-gray-900">
                  🚑 Ambulance Details
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border p-4">
                    <p className="text-sm text-gray-500">
                      Vehicle Number
                    </p>
                    <p className="mt-2 text-xl font-bold text-blue-800">
                      {ambulance.vehicleNumber}
                    </p>
                  </div>

                  <div className="rounded-xl border p-4">
                    <p className="text-sm text-gray-500">
                      Driver Name
                    </p>
                    <p className="mt-2 text-xl font-bold text-gray-900">
                      {ambulance.driverName}
                    </p>
                  </div>
                </div>

                {/* DISTANCE AND ETA */}

                <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-5">
                  <h3 className="text-lg font-bold text-green-900">
                    Ambulance to Patient Route
                  </h3>

                  {route ? (
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-lg bg-white p-4">
                        <p className="text-sm text-gray-600">
                          Remaining Road Distance
                        </p>
                        <p className="mt-2 text-3xl font-bold text-blue-800">
                          {route.distanceKm.toFixed(2)} km
                        </p>
                      </div>

                      <div className="rounded-lg bg-white p-4">
                        <p className="text-sm text-gray-600">
                          Estimated Travel Time
                        </p>
                        <p className="mt-2 text-3xl font-bold text-green-800">
                          {route.etaMinutes !== null
                            ? `${route.etaMinutes} min`
                            : "Unavailable"}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-yellow-800">
                      Calculating ambulance route...
                    </p>
                  )}

                  {route && (
                    <p className="mt-3 text-xs text-gray-600">
                      Routing Method: {route.routingMethod}
                    </p>
                  )}
                </div>

                {/* GPS LOCATION */}

                <div className="mt-5 rounded-xl border p-5">
                  <h3 className="font-bold text-gray-900">
                    📍 Ambulance GPS Location
                  </h3>

                  {hasGPS ? (
                    <>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <p className="text-sm text-gray-500">
                            Latitude
                          </p>
                          <p className="font-semibold text-gray-900">
                            {ambulance.latitude!.toFixed(6)}
                          </p>
                        </div>

                        <div>
                          <p className="text-sm text-gray-500">
                            Longitude
                          </p>
                          <p className="font-semibold text-gray-900">
                            {ambulance.longitude!.toFixed(6)}
                          </p>
                        </div>
                      </div>

                      <a
                        href={`https://www.google.com/maps?q=${ambulance.latitude},${ambulance.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
                      >
                        View Ambulance on Google Maps
                      </a>
                    </>
                  ) : (
                    <p className="mt-3 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
                      Waiting for the driver to enable GPS tracking.
                    </p>
                  )}
                </div>

                {/* GPS HISTORY */}

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-green-50 p-4">
                    <p className="text-sm text-green-800">
                      Saved GPS History Points
                    </p>
                    <p className="mt-2 text-3xl font-bold text-green-900">
                      {totalGPSPoints}
                    </p>
                  </div>

                  <div className="rounded-xl bg-blue-50 p-4">
                    <p className="text-sm text-blue-800">
                      GPS History Status
                    </p>
                    <p className="mt-2 font-bold text-blue-900">
                      {totalGPSPoints > 0
                        ? "GPS history available"
                        : "Waiting for GPS history"}
                    </p>
                  </div>
                </div>

                {/* LIVE MAP */}

                {hasGPS && hasDestination && (
                  <div className="mt-6">
                    <h3 className="mb-3 text-lg font-bold text-gray-900">
                      🗺️ Live Ambulance Road Map
                    </h3>

                    <AmbulanceRouteMap
                      ambulancePosition={[
                        ambulance.latitude!,
                        ambulance.longitude!,
                      ]}
                      destinationPosition={[
                        emergency.latitude,
                        emergency.longitude,
                      ]}
                      routeCoordinates={
                        route?.coordinates ?? null
                      }
                      travelledCoordinates={
                        travelledCoordinates
                      }
                    />

                    <div className="mt-3 flex flex-wrap gap-4 rounded-lg bg-gray-50 p-4 text-sm">
                      <span>🔵 Ambulance</span>
                      <span>🔴 Patient Location</span>
                      <span>🔵 Remaining Road Route</span>
                      <span>🟢 Travelled GPS Path</span>
                    </div>

                    {travelledCoordinates.length < 2 && (
                      <p className="mt-3 rounded-lg bg-yellow-50 p-3 text-xs text-yellow-800">
                        Travelled GPS path appears after at least
                        two GPS points are recorded.
                      </p>
                    )}
                  </div>
                )}

                {/* DESTINATION */}

                <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
                  <h3 className="font-bold text-red-900">
                    Patient Emergency Location
                  </h3>

                  <p className="mt-2 text-sm text-gray-700">
                    Latitude: {emergency.latitude}
                  </p>

                  <p className="text-sm text-gray-700">
                    Longitude: {emergency.longitude}
                  </p>

                  <a
                    href={`https://www.google.com/maps?q=${emergency.latitude},${emergency.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
                  >
                    View Patient Location
                  </a>
                </div>

                <p className="mt-5 text-xs leading-5 text-gray-500">
                  GPS tracking depends on the driver&apos;s device,
                  location permissions and internet connection.
                  Distance and ETA are estimates, not guaranteed
                  arrival times. This prototype does not provide
                  verified ambulance dispatch. For actual emergencies
                  in India, call 112.
                </p>
              </section>
            );
          })}
        </div>

        {/* FOOTER */}

        <div className="mt-8 text-center">
          <button
            onClick={() => router.push("/history")}
            className="font-semibold text-blue-600 hover:underline"
          >
            View My Emergency History →
          </button>
        </div>

      </div>
    </main>
  );
}