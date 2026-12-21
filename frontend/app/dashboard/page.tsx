"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import NotificationPermission from "../NotificationPermission";
import NotificationBell from "../components/NotificationBell";
import API_URL from "../lib/api";

interface User {
  id: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
}

export default function DashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [latestEmergencyId, setLatestEmergencyId] = useState("");

  useEffect(() => {
    const fetchProfile = async () => {
      const token = localStorage.getItem("mediroute_token");

      if (!token) {
        router.replace("/login");
        return;
      }

      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          localStorage.removeItem("mediroute_token");
          localStorage.removeItem("mediroute_user");
          router.replace("/login");
          return;
        }

        const currentUser: User = data.user;

        if (currentUser.role === "AMBULANCE_DRIVER") {
          router.replace("/driver-dashboard");
          return;
        }

        if (currentUser.role === "HOSPITAL_STAFF") {
          router.replace("/hospital-dashboard");
          return;
        }

        if (currentUser.role === "ADMIN") {
          router.replace("/admin-dashboard");
          return;
        }

        setUser(currentUser);

        try {
          const emergencyResponse = await fetch(
            `${API_URL}/emergency/my-requests`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

          const emergencyData = await emergencyResponse.json();

          if (emergencyResponse.ok) {
            const requests = emergencyData.emergencies || [];

            if (requests.length > 0) {
              setLatestEmergencyId(requests[0].id);
            }
          }
        } catch (error) {
          console.error("Emergency history loading failed:", error);
        }
      } catch (error) {
        console.error("Profile Error:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem("mediroute_token");
    localStorage.removeItem("mediroute_user");
    router.replace("/login");
  };

  const openRecommendationHistory = () => {
    if (!latestEmergencyId) {
      alert(
        "No emergency request found. Please create an emergency request first."
      );
      return;
    }

    router.push(
      `/recommendation-history?emergencyId=${encodeURIComponent(
        latestEmergencyId
      )}`
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-blue-50">
        <p className="text-lg font-semibold text-blue-700">
          Loading MediRoute...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-blue-50">
        <p className="text-gray-700">
          Unable to load your profile. Please login again.
        </p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      {/* Navigation Bar */}

      <nav className="flex items-center justify-between bg-white px-6 py-4 shadow-sm">
        <h1 className="text-2xl font-bold text-blue-700">
          MediRoute AI
        </h1>

        <div className="flex items-center gap-4">
          <NotificationBell />

          <span className="hidden text-gray-700 sm:block">
            {user.name}
          </span>

          <button
            onClick={handleLogout}
            className="rounded-lg bg-red-500 px-4 py-2 text-white hover:bg-red-600"
          >
            Logout
          </button>
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-5 py-8">
        {/* Welcome Section */}

        <section className="mb-8">
          <h2 className="text-3xl font-bold text-gray-900">
            Welcome, {user.name}! 👋
          </h2>

          <p className="mt-2 text-gray-600">
            Your health and safety matter to us.
            How can we help you today?
          </p>
        </section>

        {/* Emergency SOS */}

        <section className="mb-8 rounded-2xl border border-red-200 bg-red-50 p-6">
          <div className="flex flex-col items-center justify-between gap-5 md:flex-row">
            <div>
              <h3 className="text-2xl font-bold text-red-700">
                Need Emergency Help?
              </h3>

              <p className="mt-2 text-gray-700">
                Access emergency assistance and share your location.
              </p>
            </div>

            <button
              onClick={() => router.push("/emergency")}
              className="rounded-xl bg-red-600 px-10 py-4 text-xl font-bold text-white shadow-md hover:bg-red-700"
            >
              🚨 SOS EMERGENCY
            </button>
          </div>
        </section>

        {/* Browser Push Notifications */}

        <section className="mb-8">
          <NotificationPermission />
        </section>

        {/* Services */}

        <section>
          <h3 className="mb-5 text-2xl font-bold text-gray-900">
            Our Services
          </h3>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {/* Find Hospitals */}

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <div className="mb-4 text-4xl">🏥</div>

              <h4 className="text-xl font-bold text-gray-900">
                Find Hospitals
              </h4>

              <p className="mb-5 mt-2 text-gray-600">
                Explore nearby hospitals and emergency facilities.
              </p>

              <button
                onClick={() => router.push("/find-hospital")}
                className="font-semibold text-blue-600 hover:underline"
              >
                Find Hospitals →
              </button>
            </div>

            {/* Hospital Recommendation History */}

            <div className="rounded-xl border border-indigo-200 bg-white p-6 shadow-sm">
              <div className="mb-4 text-4xl">📊</div>

              <h4 className="text-xl font-bold text-gray-900">
                Hospital Recommendation History
              </h4>

              <p className="mb-5 mt-2 text-gray-600">
                Track hospital recommendation scores, ranking changes,
                bed verification updates and previous recommendations.
              </p>

              <button
                onClick={openRecommendationHistory}
                disabled={!latestEmergencyId}
                className="rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-400"
              >
                View Recommendation History →
              </button>

              {!latestEmergencyId && (
                <p className="mt-3 text-xs text-orange-700">
                  Create an emergency request to view recommendation history.
                </p>
              )}
            </div>

            {/* Request Ambulance */}

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <div className="mb-4 text-4xl">🚑</div>

              <h4 className="text-xl font-bold text-gray-900">
                Request Ambulance
              </h4>

              <p className="mb-5 mt-2 text-gray-600">
                Submit an ambulance assistance request.
              </p>

              <button
                onClick={() => router.push("/ambulances")}
                className="font-semibold text-blue-600 hover:underline"
              >
                Request Ambulance →
              </button>
            </div>

            {/* AI Medical Assistant */}

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <div className="mb-4 text-4xl">🤖</div>

              <h4 className="text-xl font-bold text-gray-900">
                AI Medical Assistant
              </h4>

              <p className="mb-5 mt-2 text-gray-600">
                Get general emergency guidance in your language.
              </p>

              <button
                onClick={() => router.push("/assistant")}
                className="font-semibold text-blue-600 hover:underline"
              >
                Talk to AI →
              </button>
            </div>

            {/* Live Tracking */}

            <div className="rounded-xl border border-green-200 bg-white p-6 shadow-sm">
              <div className="mb-4 text-4xl">📍</div>

              <h4 className="text-xl font-bold text-gray-900">
                Live Ambulance Tracking
              </h4>

              <p className="mb-5 mt-2 text-gray-600">
                Monitor your assigned ambulance location, travelled route,
                remaining distance and estimated arrival time.
              </p>

              <button
                onClick={() => router.push("/tracking")}
                className="font-semibold text-green-700 hover:underline"
              >
                View Live Tracking →
              </button>
            </div>

            {/* Emergency History */}

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <div className="mb-4 text-4xl">📋</div>

              <h4 className="text-xl font-bold text-gray-900">
                My Emergency History
              </h4>

              <p className="mb-5 mt-2 text-gray-600">
                Review your previous emergency requests, statuses and
                ambulance details.
              </p>

              <button
                onClick={() => router.push("/history")}
                className="font-semibold text-blue-600 hover:underline"
              >
                View Emergency History →
              </button>
            </div>

            {/* My Profile */}

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <div className="mb-4 text-4xl">👤</div>

              <h4 className="text-xl font-bold text-gray-900">
                My Profile
              </h4>

              <div className="mt-3 space-y-1 text-sm text-gray-700">
                <p>Name: {user.name}</p>
                <p>Phone: {user.phone}</p>
                <p>Role: {user.role}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}

        <footer className="mt-12 pb-5 text-center text-gray-500">
          © 2026 MediRoute AI. Intelligent Emergency Response System.
        </footer>
      </div>
    </main>
  );
}