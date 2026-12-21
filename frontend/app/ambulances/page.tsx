"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import API_URL from "../lib/api";


interface Ambulance {
id: string;
vehicleNumber: string;
driverName: string;
latitude: number | null;
longitude: number | null;
isAvailable: boolean;
}

export default function AmbulanceDashboard() {
const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState("");

const fetchAmbulances = useCallback(async () => {
try {
setError("");

  const response = await fetch(
    `${API_URL}/ambulance/available`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new Error("Unable to fetch ambulance details");
  }

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || "Something went wrong");
  }

  setAmbulances(data.ambulances ?? []);
} catch (err) {
  setError(
    err instanceof Error ? err.message : "Backend connection failed"
  );
} finally {
  setLoading(false);
}

}, []);

useEffect(() => {
fetchAmbulances();

const interval = setInterval(fetchAmbulances, 15000);

return () => clearInterval(interval);

}, [fetchAmbulances]);

const availableCount = ambulances.filter(
(item) => item.isAvailable
).length;

const assignedCount = ambulances.length - availableCount;

return (
<main className="min-h-screen bg-slate-950 px-5 py-8 text-white">
<div className="mx-auto max-w-7xl">
<header className="mb-8 flex flex-wrap items-center justify-between gap-4">
<div>
<h1 className="text-3xl font-bold text-cyan-400">
MediRoute AI
</h1>
<p className="mt-2 text-slate-400">
Ambulance Management Dashboard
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
          className="rounded-lg border border-slate-600 px-5 py-3"
        >
          Dashboard
        </Link>
      </div>
    </header>

    {/* Statistics */}
    <section className="mb-8 grid gap-5 sm:grid-cols-3">
      <div className="rounded-xl border border-slate-700 bg-slate-900 p-6">
        <p className="text-slate-400">Total Ambulances</p>
        <h2 className="mt-3 text-4xl font-bold">
          {loading ? "..." : ambulances.length}
        </h2>
      </div>

      <div className="rounded-xl border border-green-800 bg-slate-900 p-6">
        <p className="text-green-400">Available Ambulances</p>
        <h2 className="mt-3 text-4xl font-bold text-green-400">
          {loading ? "..." : availableCount}
        </h2>
      </div>

      <div className="rounded-xl border border-orange-800 bg-slate-900 p-6">
        <p className="text-orange-400">Assigned Ambulances</p>
        <h2 className="mt-3 text-4xl font-bold text-orange-400">
          {loading ? "..." : assignedCount}
        </h2>
      </div>
    </section>

    {/* Ambulance Cards */}
    <section className="rounded-xl border border-slate-700 bg-slate-900 p-6">
      <h2 className="mb-6 text-xl font-bold">
        Ambulance Fleet
      </h2>

      {loading && (
        <p className="py-8 text-center text-cyan-400">
          Loading ambulances...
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

      {!loading && !error && ambulances.length === 0 && (
        <p className="py-8 text-center text-slate-400">
          No ambulances found.
        </p>
      )}

      {!loading && !error && ambulances.length > 0 && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {ambulances.map((ambulance) => (
            <div
              key={ambulance.id}
              className="rounded-xl border border-slate-700 bg-slate-800 p-5"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-3xl" aria-hidden="true">
                  🚑
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    ambulance.isAvailable
                      ? "bg-green-950 text-green-400"
                      : "bg-orange-950 text-orange-400"
                  }`}
                >
                  {ambulance.isAvailable ? "AVAILABLE" : "ASSIGNED"}
                </span>
              </div>

              <h3 className="text-lg font-bold">
                {ambulance.vehicleNumber}
              </h3>

              <p className="mt-2 text-sm text-slate-300">
                Driver: {ambulance.driverName?.trim() || "Not assigned"}
              </p>

              <div className="mt-4 rounded-lg bg-slate-900 p-3">
                <p className="text-xs text-slate-400">
                  GPS Coordinates
                </p>

                {ambulance.latitude !== null &&
                ambulance.longitude !== null ? (
                  <>
                    <p className="mt-2 text-sm">
                      Latitude: {ambulance.latitude}
                    </p>
                    <p className="text-sm">
                      Longitude: {ambulance.longitude}
                    </p>

                    <a
                      href={`https://www.google.com/maps?q=${ambulance.latitude},${ambulance.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-block text-sm text-cyan-400 underline"
                    >
                      View on Map ↗
                    </a>
                  </>
                ) : (
                  <p className="mt-2 text-yellow-400">
                    Location unavailable
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>

    <p className="mt-6 text-center text-xs text-slate-500">
      Prototype dashboard • Simulated GPS locations • Refreshes every
      15 seconds
    </p>
  </div>
</main>

);
}