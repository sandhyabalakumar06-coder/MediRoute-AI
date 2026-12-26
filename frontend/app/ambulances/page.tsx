"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import API_URL from "../lib/api";

interface AmbulanceStatistics {
  total: number;
  available: number;
  assigned: number;
}

export default function AmbulanceDashboard() {
    const router = useRouter();

  const unauthorizedHandled = useRef(false);

  const handleUnauthorized = useCallback(() => {
    if (unauthorizedHandled.current) return;

    unauthorizedHandled.current = true;

    localStorage.removeItem("mediroute_token");
    localStorage.removeItem("mediroute_user");

    router.replace("/login");
  }, [router]);
  const [statistics, setStatistics] =
    useState<AmbulanceStatistics | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAmbulances = useCallback(async () => {
    try {
      setError("");

      const token = localStorage.getItem("mediroute_token");

      if (!token) {
  handleUnauthorized();
  return;
}

      const response = await fetch(
        `${API_URL}/ambulance/available`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      );

      if (response.status === 401) {
  handleUnauthorized();
  return;
}
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to fetch ambulance availability"
        );
      }

      setStatistics(data.statistics);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Backend connection failed"
      );
    } finally {
      setLoading(false);
    }
    }, [handleUnauthorized]);

  useEffect(() => {
    fetchAmbulances();

    const interval = setInterval(fetchAmbulances, 15000);

    return () => clearInterval(interval);
  }, [fetchAmbulances]);

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-8 text-white">
      <div className="mx-auto max-w-7xl">

        {/* Header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-cyan-400">
              MediRoute AI
            </h1>

            <p className="mt-2 text-slate-400">
              Ambulance Availability Dashboard
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => {
                setLoading(true);
                fetchAmbulances();
              }}
              disabled={loading}
              className="rounded-lg bg-cyan-600 px-5 py-3 font-semibold hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            <Link
              href="/dashboard"
              className="rounded-lg border border-slate-600 px-5 py-3 hover:bg-slate-800"
            >
              Dashboard
            </Link>
          </div>
        </header>

        {/* Statistics */}
        <section className="mb-8 grid gap-5 sm:grid-cols-3">

          <div className="rounded-xl border border-slate-700 bg-slate-900 p-6">
            <p className="text-slate-400">
              Total Ambulances
            </p>

            <h2 className="mt-3 text-4xl font-bold">
              {loading ? "..." : statistics?.total ?? 0}
            </h2>
          </div>

          <div className="rounded-xl border border-green-800 bg-slate-900 p-6">
            <p className="text-green-400">
              Available Ambulances
            </p>

            <h2 className="mt-3 text-4xl font-bold text-green-400">
              {loading ? "..." : statistics?.available ?? 0}
            </h2>
          </div>

          <div className="rounded-xl border border-orange-800 bg-slate-900 p-6">
            <p className="text-orange-400">
              Assigned Ambulances
            </p>

            <h2 className="mt-3 text-4xl font-bold text-orange-400">
              {loading ? "..." : statistics?.assigned ?? 0}
            </h2>
          </div>

        </section>

        {/* Availability Information */}
        <section className="rounded-xl border border-slate-700 bg-slate-900 p-6">

          <h2 className="mb-4 text-xl font-bold">
            Ambulance Availability
          </h2>

          {loading && (
            <p className="py-8 text-center text-cyan-400">
              Loading ambulance availability...
            </p>
          )}

          {error && (
            <div className="rounded-lg bg-red-950 p-4 text-red-300">
              <p>{error}</p>

              <button
                onClick={() => {
                  setLoading(true);
                  fetchAmbulances();
                }}
                className="mt-3 rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold hover:bg-red-700"
              >
                Try Again
              </button>
            </div>
          )}

          {!loading && !error && statistics && (
            <div className="space-y-5">

              <div className="rounded-lg border border-green-800 bg-green-950/30 p-5">
                <h3 className="text-lg font-semibold text-green-400">
                  Availability Overview
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Currently, {statistics.available} out of{" "}
                  {statistics.total} ambulances are marked as
                  available in the system.
                </p>
              </div>

              <div className="rounded-lg border border-slate-700 bg-slate-800 p-5">
                <h3 className="font-semibold text-cyan-400">
                  Privacy Protection
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Driver names, vehicle registration numbers and
                  exact ambulance GPS locations are protected.
                  Only general availability statistics are displayed.
                </p>
              </div>

              <div className="rounded-lg border border-slate-700 bg-slate-800 p-5">
                <h3 className="font-semibold text-white">
                  Need Emergency Assistance?
                </h3>

                <p className="mt-2 text-sm text-slate-300">
                  Use the Emergency SOS feature from your dashboard
                  to submit an emergency request through MediRoute.
                </p>

                <Link
                  href="/emergency"
                  className="mt-4 inline-block rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-500"
                >
                  Emergency SOS
                </Link>
              </div>

            </div>
          )}
        </section>

        <p className="mt-6 text-center text-xs text-slate-500">
          Prototype availability information • Refreshes every
          15 seconds • Not a guarantee of real-time ambulance dispatch
        </p>

      </div>
    </main>
  );
}