"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import NotificationPermission from "../NotificationPermission";
import NotificationBell from "../components/NotificationBell";
import API_URL from "../lib/api";

interface Statistics {
emergencies: {
total: number;
requested: number;
accepted: number;
ambulanceAssigned: number;
pickedUp: number;
completed: number;
cancelled: number;
};

ambulances: {
total: number;
available: number;
busy: number;
};

hospitals: {
total: number;
verified: number;
pending: number;
};

users: {
drivers: number;
hospitalStaff: number;
pendingRegistrations?: number;
};

hospitalResponses: {
pending: number;
accepted: number;
rejected: number;
};
}

interface Emergency {
id: string;
symptoms: string;
severity: string;
severityScore: number;
status: string;
createdAt: string;

patient?: {
name: string;
phone: string;
};

ambulance?: {
vehicleNumber: string;
driverName: string;
} | null;

hospitalResponses?: {
status: string;
hospital?: {
name: string;
city: string;
};
}[];
}

interface Ambulance {
id: string;
vehicleNumber: string;
driverName: string;
phone: string;
latitude: number;
longitude: number;
isAvailable: boolean;
}

interface RegistrationRequest {
id: string;
name: string;
email: string | null;
phone: string;
role: "HOSPITAL_STAFF" | "AMBULANCE_DRIVER";
createdAt: string;
hospital?: {
name: string;
city?: string;
} | null;
}

interface DashboardData {
statistics: Statistics;
recentEmergencies: Emergency[];
ambulances: Ambulance[];
}

export default function AdminDashboard() {
const router = useRouter();
const unauthorizedHandled = useRef(false);

const [data, setData] = useState<DashboardData | null>(null);
const [loading, setLoading] = useState(true);
const [error, setError] = useState("");
const [lastUpdated, setLastUpdated] = useState("");

const [selectedAmbulances, setSelectedAmbulances] = useState<Record<string, string>>({});

const [assigningId, setAssigningId] = useState("");
const [assignmentMessage, setAssignmentMessage] = useState("");
const [assignmentError, setAssignmentError] = useState("");

// Registration approval states
const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequest[]>([]);
const [registrationLoading, setRegistrationLoading] = useState(true);
const [processingRequestId, setProcessingRequestId] = useState("");
const [registrationMessage, setRegistrationMessage] = useState("");
const [registrationError, setRegistrationError] = useState("");
// Ambulance registration states
const [vehicleNumber, setVehicleNumber] = useState("");
const [driverPhone, setDriverPhone] = useState("");
const [ambulanceSubmitting, setAmbulanceSubmitting] = useState(false);
const [ambulanceMessage, setAmbulanceMessage] = useState("");
const [ambulanceError, setAmbulanceError] = useState("");
// Handle unauthorized access
const handleUnauthorized = useCallback(() => {
if (unauthorizedHandled.current) return;

unauthorizedHandled.current = true;

localStorage.removeItem("mediroute_token");
localStorage.removeItem("mediroute_user");

router.replace("/login");

}, [router]);

// Fetch dashboard
const fetchDashboard = useCallback(async () => {
try {
const token = localStorage.getItem("mediroute_token");

  if (!token) {
    handleUnauthorized();
    return;
  }

  const response = await fetch(`${API_URL}/admin/dashboard`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  const result = await response.json();

  if (!response.ok) {
    if (response.status === 401) {
      handleUnauthorized();
      return;
    }

    if (response.status === 403) {
      setError(result.message || "Admin access required.");
      return;
    }

    throw new Error(result.message || "Unable to load dashboard.");
  }

  if (result.success) {
    setData({
      statistics: result.statistics,
      recentEmergencies: result.recentEmergencies || [],
      ambulances: result.ambulances || [],
    });

    setLastUpdated(new Date().toLocaleTimeString());
    setError("");
  }
} catch (err) {
  console.error("Admin dashboard error:", err);

  setError(
    "Unable to connect to the server. Please check your backend."
  );
} finally {
  setLoading(false);
}

}, [handleUnauthorized]);

// Fetch pending registration requests
const fetchRegistrationRequests = useCallback(async () => {
try {
const token = localStorage.getItem("mediroute_token");

  if (!token) {
    handleUnauthorized();
    return;
  }

  const response = await fetch(
    `${API_URL}/admin/registration-requests`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  const result = await response.json();

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  if (response.status === 403) {
    throw new Error(result.message || "Admin access required.");
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Unable to load registration requests."
    );
  }

  setRegistrationRequests(result.requests || []);
  setRegistrationError("");
} catch (err) {
  console.error("Registration requests error:", err);

  setRegistrationError(
    err instanceof Error
      ? err.message
      : "Unable to load registration requests."
  );
} finally {
  setRegistrationLoading(false);
}

}, [handleUnauthorized]);

// Approve or reject registration
const handleRegistrationAction = async (
requestId: string,
action: "approve" | "reject"
) => {
const actionText = action === "approve" ? "approve" : "reject";

const confirmed = window.confirm(
  `Are you sure you want to ${actionText} this registration?`
);

if (!confirmed) return;

try {
  setProcessingRequestId(requestId);
  setRegistrationMessage("");
  setRegistrationError("");

  const token = localStorage.getItem("mediroute_token");

  if (!token) {
    handleUnauthorized();
    return;
  }

  const response = await fetch(
    `${API_URL}/admin/registration-requests/${requestId}/${action}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const result = await response.json();

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  if (response.status === 403) {
    throw new Error(result.message || "Admin access required.");
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || `Unable to ${actionText} registration.`
    );
  }

  setRegistrationMessage(
    result.message ||
      `Registration ${
        action === "approve" ? "approved" : "rejected"
      } successfully.`
  );

  await fetchRegistrationRequests();
  await fetchDashboard();
} catch (err) {
  console.error("Registration action error:", err);

  setRegistrationError(
    err instanceof Error
      ? err.message
      : "Unable to process registration."
  );
} finally {
  setProcessingRequestId("");
}

};
// Register new ambulance
const handleRegisterAmbulance = async (
  event: React.FormEvent<HTMLFormElement>
) => {
  event.preventDefault();

  setAmbulanceMessage("");
  setAmbulanceError("");

  const normalizedVehicle = vehicleNumber.trim().toUpperCase();
  const normalizedPhone = driverPhone.trim();

  if (!normalizedVehicle || !normalizedPhone) {
    setAmbulanceError("Please enter vehicle number and driver phone.");
    return;
  }

  setAmbulanceSubmitting(true);

  try {
    const token = localStorage.getItem("mediroute_token");

    if (!token) {
      handleUnauthorized();
      return;
    }

    const response = await fetch(`${API_URL}/admin/ambulances`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        vehicleNumber: normalizedVehicle,
        phone: normalizedPhone,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Unable to register ambulance.");
    }

    setAmbulanceMessage("Ambulance registered successfully!");
    setVehicleNumber("");
    setDriverPhone("");

    await fetchDashboard();
  } catch (err) {
    setAmbulanceError(
      err instanceof Error
        ? err.message
        : "Unable to register ambulance."
    );
  } finally {
    setAmbulanceSubmitting(false);
  }
};
// Automatic refresh
useEffect(() => {
fetchDashboard();
fetchRegistrationRequests();

const interval = setInterval(() => {
  fetchDashboard();
  fetchRegistrationRequests();
}, 15000);

return () => clearInterval(interval);

}, [fetchDashboard, fetchRegistrationRequests]);

// Logout
const handleLogout = () => {
localStorage.removeItem("mediroute_token");
localStorage.removeItem("mediroute_user");

router.replace("/login");

};

// Select ambulance
const handleAmbulanceChange = (
emergencyId: string,
ambulanceId: string
) => {
setSelectedAmbulances((previous) => ({
...previous,
[emergencyId]: ambulanceId,
}));
};

// Assign ambulance
const handleAssignAmbulance = async (emergencyId: string) => {
const ambulanceId = selectedAmbulances[emergencyId];

if (!ambulanceId) {
  setAssignmentError("Please select an available ambulance.");
  setAssignmentMessage("");
  return;
}

const confirmed = window.confirm(
  "Are you sure you want to assign this ambulance to the emergency?"
);

if (!confirmed) return;

try {
  setAssigningId(emergencyId);
  setAssignmentMessage("");
  setAssignmentError("");

  const token = localStorage.getItem("mediroute_token");

  if (!token) {
    handleUnauthorized();
    return;
  }

  const response = await fetch(
    `${API_URL}/assignment/${emergencyId}/assign`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ambulanceId,
      }),
    }
  );

  const result = await response.json();

  if (response.status === 401) {
    handleUnauthorized();
    return;
  }

  if (response.status === 403) {
    throw new Error(result.message || "Admin access required.");
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Unable to assign ambulance."
    );
  }

  setAssignmentMessage(
    `Ambulance ${
      result.assignment?.ambulance?.vehicleNumber || ""
    } assigned successfully!`
  );

  setSelectedAmbulances((previous) => {
    const updated = { ...previous };
    delete updated[emergencyId];
    return updated;
  });

  await fetchDashboard();
} catch (err) {
  console.error("Ambulance assignment error:", err);

  setAssignmentError(
    err instanceof Error
      ? err.message
      : "Unable to assign ambulance."
  );

  await fetchDashboard();
} finally {
  setAssigningId("");
}

};

// Status styles
const getStatusStyle = (status: string) => {
switch (status) {
case "REQUESTED":
case "PENDING":
return "bg-yellow-100 text-yellow-800";

  case "ACCEPTED":
    return "bg-blue-100 text-blue-800";

  case "AMBULANCE_ASSIGNED":
    return "bg-purple-100 text-purple-800";

  case "PICKED_UP":
    return "bg-indigo-100 text-indigo-800";

  case "COMPLETED":
  case "CLOSED":
    return "bg-green-100 text-green-800";

  case "REJECTED":
  case "CANCELLED":
    return "bg-red-100 text-red-800";

  default:
    return "bg-gray-100 text-gray-700";
}

};

// Severity styles
const getSeverityStyle = (severity: string) => {
switch (severity) {
case "CRITICAL":
return "bg-red-100 text-red-800";

  case "HIGH":
    return "bg-orange-100 text-orange-800";

  case "MEDIUM":
    return "bg-yellow-100 text-yellow-800";

  default:
    return "bg-green-100 text-green-800";
}

};

// Loading screen
if (loading) {
return (
<div className="min-h-screen flex items-center justify-center bg-slate-50">
<div className="text-center">
<div className="animate-spin rounded-full h-12 w-12 border-b-4 border-blue-600 mx-auto mb-4"></div>

      <p className="text-gray-600 font-medium">
        Loading Admin Dashboard...
      </p>
    </div>
  </div>
);

}

// Dashboard unavailable
if (!data) {
return (
<div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
<div className="bg-white rounded-2xl shadow p-8 max-w-md w-full text-center">
<div className="text-5xl mb-4">⚠️</div>

      <h2 className="text-xl font-bold text-gray-800 mb-2">
        Dashboard Unavailable
      </h2>

      <p className="text-red-600 mb-6">
        {error || "Unable to load dashboard data."}
      </p>

      <button
        onClick={fetchDashboard}
        className="bg-blue-600 text-white px-6 py-3 rounded-xl"
      >
        Try Again
      </button>

      <button
        onClick={handleLogout}
        className="block w-full mt-3 text-gray-500"
      >
        Logout
      </button>
    </div>
  </div>
);

}

const stats = data.statistics;

const availableAmbulances = data.ambulances.filter(
(ambulance) => ambulance.isAvailable
);

// Statistics cards
const cards = [
{
title: "Total Emergencies",
value: stats.emergencies.total,
icon: "🚨",
color: "border-red-500",
},
{
title: "New Requests",
value: stats.emergencies.requested,
icon: "📩",
color: "border-yellow-500",
},
{
title: "Accepted",
value: stats.emergencies.accepted,
icon: "🤝",
color: "border-blue-500",
},
{
title: "Ambulance Assigned",
value: stats.emergencies.ambulanceAssigned,
icon: "🚑",
color: "border-purple-500",
},
{
title: "Patients Picked Up",
value: stats.emergencies.pickedUp,
icon: "🏥",
color: "border-indigo-500",
},
{
title: "Completed",
value: stats.emergencies.completed,
icon: "✅",
color: "border-green-500",
},
{
title: "Cancelled",
value: stats.emergencies.cancelled,
icon: "❌",
color: "border-gray-500",
},
];

return (
<main className="min-h-screen bg-slate-50">
{/* HEADER */}
<header className="bg-white shadow-sm border-b">
<div className="max-w-7xl mx-auto px-5 py-4 flex flex-wrap justify-between items-center gap-4">
<div>
<h1 className="text-2xl font-extrabold text-blue-700">
MediRoute AI
</h1>

        <p className="text-sm text-gray-500">
          Admin Dashboard
        </p>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <p className="text-sm font-semibold text-gray-700">
          Administrator
        </p>

        <NotificationBell />

        <button
          onClick={() => {
            fetchDashboard();
            fetchRegistrationRequests();
          }}
          className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg hover:bg-blue-100"
        >
          ↻ Refresh
        </button>

        <button
          onClick={handleLogout}
          className="bg-red-50 text-red-600 px-4 py-2 rounded-lg hover:bg-red-100"
        >
          Logout
        </button>
      </div>
    </div>
  </header>

  <div className="max-w-7xl mx-auto p-5 md:p-8">
    {/* WELCOME */}
    <section className="mb-8">
      <h2 className="text-2xl font-bold text-gray-800">
        Welcome, Administrator! 👋
      </h2>

      <p className="text-gray-500 mt-1">
        Monitor emergency requests, hospitals and ambulance operations.
      </p>

      <p className="text-xs text-gray-400 mt-2">
        Last updated: {lastUpdated} · Automatic refresh every 15 seconds
      </p>
    </section>

    {/* REGISTRATION APPROVAL */}
    <section className="mb-10">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <div>
          <h3 className="text-lg font-bold text-gray-800">
            Registration Approval Requests
          </h3>

          <p className="text-sm text-gray-500 mt-1">
            Review and approve Hospital Staff and Ambulance Driver accounts.
          </p>
        </div>

        <span className="bg-orange-100 text-orange-700 px-4 py-2 rounded-full text-sm font-bold">
          Pending: {registrationRequests.length}
        </span>
      </div>

      {registrationMessage && (
        <div className="bg-green-50 border border-green-200 text-green-700 p-4 rounded-xl mb-4">
          {registrationMessage}
        </div>
      )}

      {registrationError && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-4">
          {registrationError}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {registrationLoading ? (
          <p className="p-8 text-center text-gray-500">
            Loading registration requests...
          </p>
        ) : registrationRequests.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-semibold text-gray-700">
              No pending registration requests.
            </p>

            <p className="text-sm text-gray-500 mt-1">
              New Hospital Staff and Ambulance Driver requests will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-gray-600">
                <tr>
                  <th className="p-4">Applicant</th>
                  <th className="p-4">Phone</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Hospital</th>
                  <th className="p-4">Requested On</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>

              <tbody>
                {registrationRequests.map((request) => (
                  <tr
                    key={request.id}
                    className="border-t hover:bg-slate-50"
                  >
                    <td className="p-4 font-semibold text-gray-800">
                      {request.name}
                    </td>

                    <td className="p-4 text-gray-700">
                      {request.phone}
                    </td>

                    <td className="p-4 text-gray-700">
                      {request.email || "-"}
                    </td>

                    <td className="p-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          request.role === "HOSPITAL_STAFF"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-purple-100 text-purple-700"
                        }`}
                      >
                        {request.role === "HOSPITAL_STAFF"
                          ? "Hospital Staff"
                          : "Ambulance Driver"}
                      </span>
                    </td>

                    <td className="p-4 text-gray-700">
                      {request.role === "HOSPITAL_STAFF"
                        ? request.hospital?.name || "Not specified"
                        : "Not applicable"}
                    </td>

                    <td className="p-4 text-gray-500 whitespace-nowrap">
                      {new Date(request.createdAt).toLocaleString()}
                    </td>

                    <td className="p-4">
                      <div className="flex flex-col gap-2 min-w-[110px]">
                        <button
                          onClick={() =>
                            handleRegistrationAction(request.id, "approve")
                          }
                          disabled={processingRequestId === request.id}
                          className="bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white px-3 py-2 rounded-lg text-xs font-semibold"
                        >
                          {processingRequestId === request.id
                            ? "Processing..."
                            : "Approve"}
                        </button>

                        <button
                          onClick={() =>
                            handleRegistrationAction(request.id, "reject")
                          }
                          disabled={processingRequestId === request.id}
                          className="bg-red-600 hover:bg-red-700 disabled:bg-gray-300 text-white px-3 py-2 rounded-lg text-xs font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>

    {/* ADMIN PUSH NOTIFICATION SETTINGS */}
    <section className="bg-white rounded-2xl shadow-sm p-5 mb-8 border border-blue-100">
      <h3 className="text-lg font-bold text-gray-800 mb-2">
        🔔 Emergency Notifications
      </h3>

      <p className="text-sm text-gray-600 mb-4">
        Enable browser notifications to receive new emergency alerts
        when you are logged in as administrator.
      </p>

      <NotificationPermission />
    </section>

    {/* DASHBOARD ERROR */}
    {error && (
      <div className="bg-red-50 text-red-700 p-4 rounded-xl mb-6">
        {error}
      </div>
    )}

    {/* ASSIGNMENT SUCCESS */}
    {assignmentMessage && (
      <div className="bg-green-50 border border-green-200 text-green-800 p-4 rounded-xl mb-6">
        <p className="font-semibold">
          ✅ {assignmentMessage}
        </p>
      </div>
    )}

    {/* ASSIGNMENT ERROR */}
    {assignmentError && (
      <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6">
        <p className="font-semibold">
          ⚠️ {assignmentError}
        </p>

        <button
          onClick={() => setAssignmentError("")}
          className="text-sm underline mt-2"
        >
          Dismiss
        </button>
      </div>
    )}

    {/* EMERGENCY STATISTICS */}
    <section className="mb-10">
      <h3 className="text-lg font-bold text-gray-800 mb-4">
        🚨 Emergency Overview
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {cards.map((card) => (
          <div
            key={card.title}
            className={`bg-white rounded-2xl shadow-sm p-6 border-l-4 ${card.color}`}
          >
            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm text-gray-500">
                  {card.title}
                </p>

                <h3 className="text-3xl font-extrabold text-gray-800 mt-2">
                  {card.value}
                </h3>
              </div>

              <span className="text-4xl">
                {card.icon}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>

    {/* RESOURCE STATISTICS */}
    <section className="mb-10">
      <h3 className="text-lg font-bold text-gray-800 mb-4">
        📊 Resource Overview
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* AMBULANCES */}
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <div className="text-3xl mb-3">
            🚑
          </div>

          <h4 className="font-semibold text-gray-600">
            Ambulance Fleet
          </h4>

          <p className="text-3xl font-bold text-gray-800 mt-2">
            {stats.ambulances.total}
          </p>

          <div className="flex justify-between mt-4 text-sm">
            <span className="text-green-600">
              Available: {stats.ambulances.available}
            </span>

            <span className="text-red-600">
              Busy: {stats.ambulances.busy}
            </span>
          </div>
        </div>

        {/* HOSPITALS */}
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <div className="text-3xl mb-3">
            🏥
          </div>

          <h4 className="font-semibold text-gray-600">
            Registered Hospitals
          </h4>

          <p className="text-3xl font-bold text-gray-800 mt-2">
            {stats.hospitals.total}
          </p>

          <div className="flex justify-between mt-4 text-sm">
            <span className="text-green-600">
              Verified: {stats.hospitals.verified}
            </span>

            <span className="text-orange-600">
              Pending: {stats.hospitals.pending}
            </span>
          </div>
        </div>

        {/* STAFF */}
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <div className="text-3xl mb-3">
            👨‍⚕️
          </div>

          <h4 className="font-semibold text-gray-600">
            Registered Staff
          </h4>

          <div className="flex justify-between mt-5">
            <div>
              <p className="text-2xl font-bold text-gray-800">
                {stats.users.drivers}
              </p>

              <p className="text-xs text-gray-500">
                Ambulance Drivers
              </p>
            </div>

            <div>
              <p className="text-2xl font-bold text-gray-800">
                {stats.users.hospitalStaff}
              </p>

              <p className="text-xs text-gray-500">
                Hospital Staff
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    {/* HOSPITAL RESPONSES */}
    <section className="mb-10">
      <h3 className="text-lg font-bold text-gray-800 mb-4">
        📋 Hospital Responses
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white rounded-xl p-5 shadow-sm">
          <p className="text-gray-500 text-sm">
            Pending Responses
          </p>

          <p className="text-3xl font-bold text-yellow-600 mt-2">
            {stats.hospitalResponses.pending}
          </p>
        </div>

        <div className="bg-white rounded-xl p-5 shadow-sm">
          <p className="text-gray-500 text-sm">
            Accepted Responses
          </p>

          <p className="text-3xl font-bold text-green-600 mt-2">
            {stats.hospitalResponses.accepted}
          </p>
        </div>

        <div className="bg-white rounded-xl p-5 shadow-sm">
          <p className="text-gray-500 text-sm">
            Rejected Responses
          </p>

          <p className="text-3xl font-bold text-red-600 mt-2">
            {stats.hospitalResponses.rejected}
          </p>
        </div>
      </div>
    </section>

    {/* RECENT EMERGENCIES */}
    <section className="mb-10">
      <h3 className="text-lg font-bold text-gray-800 mb-4">
        🚨 Recent Emergency Requests
      </h3>

      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {data.recentEmergencies.length === 0 ? (
          <p className="p-8 text-center text-gray-500">
            No emergency requests found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-gray-600">
                <tr>
                  <th className="p-4">Patient</th>
                  <th className="p-4">Symptoms</th>
                  <th className="p-4">Severity</th>
                  <th className="p-4">Score</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Ambulance Assignment</th>
                </tr>
              </thead>

              <tbody>
                {data.recentEmergencies.map((emergency) => (
                  <tr
                    key={emergency.id}
                    className="border-t hover:bg-slate-50"
                  >
                    <td className="p-4">
                      <p className="font-semibold text-gray-800">
                        {emergency.patient?.name || "Unknown"}
                      </p>

                      <p className="text-xs text-gray-500">
                        {emergency.patient?.phone || "-"}
                      </p>
                    </td>

                    <td className="p-4 max-w-xs">
                      <p className="text-gray-700">
                        {emergency.symptoms}
                      </p>
                    </td>

                    <td className="p-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${getSeverityStyle(
                          emergency.severity
                        )}`}
                      >
                        {emergency.severity}
                      </span>
                    </td>

                    <td className="p-4 font-semibold text-gray-800">
                      {emergency.severityScore}/100
                    </td>

                    <td className="p-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusStyle(
                          emergency.status
                        )}`}
                      >
                        {emergency.status.replaceAll("_", " ")}
                      </span>
                    </td>

                    <td className="p-4 text-gray-500 whitespace-nowrap">
                      {new Date(
                        emergency.createdAt
                      ).toLocaleString()}
                    </td>

                    <td className="p-4 min-w-[260px]">
                      {emergency.status === "ACCEPTED" ? (
                        <div className="space-y-3">
                          <select
                            value={
                              selectedAmbulances[emergency.id] || ""
                            }
                            onChange={(e) =>
                              handleAmbulanceChange(
                                emergency.id,
                                e.target.value
                              )
                            }
                            disabled={
                              assigningId === emergency.id ||
                              availableAmbulances.length === 0
                            }
                            className="w-full border border-gray-300 rounded-lg p-2 text-gray-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                          >
                            <option value="">
                              Select Available Ambulance
                            </option>

                            {availableAmbulances.map((ambulance) => (
                              <option
                                key={ambulance.id}
                                value={ambulance.id}
                              >
                                {ambulance.vehicleNumber} -{" "}
                                {ambulance.driverName}
                              </option>
                            ))}
                          </select>

                          <button
                            onClick={() =>
                              handleAssignAmbulance(emergency.id)
                            }
                            disabled={
                              !selectedAmbulances[emergency.id] ||
                              assigningId === emergency.id ||
                              availableAmbulances.length === 0
                            }
                            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold px-4 py-2 rounded-lg transition"
                          >
                            {assigningId === emergency.id
                              ? "Assigning..."
                              : "🚑 Confirm Assignment"}
                          </button>

                          {availableAmbulances.length === 0 && (
                            <p className="text-xs text-red-600">
                              No available ambulances.
                            </p>
                          )}
                        </div>
                      ) : emergency.status === "AMBULANCE_ASSIGNED" ||
                        emergency.status === "PICKED_UP" ||
                        emergency.status === "COMPLETED" ? (
                        <div>
                          <span className="text-green-700 font-semibold text-sm">
                            ✓ Assigned
                          </span>

                          <p className="text-gray-700 font-medium mt-1">
                            {emergency.ambulance?.vehicleNumber ||
                              "Ambulance assigned"}
                          </p>

                          <p className="text-xs text-gray-500">
                            {emergency.ambulance?.driverName || ""}
                          </p>
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs">
                          Waiting for hospital acceptance
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
    {/* REGISTER AMBULANCE */}
<section className="mb-8">
  <h3 className="text-lg font-bold text-gray-800 mb-4">
    Register New Ambulance
  </h3>

  <form
    onSubmit={handleRegisterAmbulance}
    className="bg-white rounded-2xl shadow-sm p-6 space-y-4"
  >
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        Vehicle Number
      </label>

      <input
        type="text"
        value={vehicleNumber}
        onChange={(e) => setVehicleNumber(e.target.value)}
        placeholder="Example: TN 39 AB 1234"
        required
        maxLength={20}
        className="w-full border border-gray-300 rounded-lg p-3 text-gray-800"
      />
    </div>

    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        Approved Driver Phone Number
      </label>

      <input
        type="tel"
        value={driverPhone}
        onChange={(e) => setDriverPhone(e.target.value)}
        placeholder="Enter registered driver phone"
        required
        maxLength={15}
        className="w-full border border-gray-300 rounded-lg p-3 text-gray-800"
      />
    </div>

    <button
      type="submit"
      disabled={ambulanceSubmitting}
      className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-semibold px-6 py-3 rounded-lg"
    >
      {ambulanceSubmitting ? "Registering..." : "Register Ambulance"}
    </button>

    {ambulanceMessage && (
      <p className="text-sm text-green-700 font-medium">
        {ambulanceMessage}
      </p>
    )}

    {ambulanceError && (
      <p className="text-sm text-red-600 font-medium">
        {ambulanceError}
      </p>
    )}
  </form>
</section>
    {/* AMBULANCE MANAGEMENT */}
    <section className="mb-10">
      <h3 className="text-lg font-bold text-gray-800 mb-4">
        🚑 Ambulance Fleet Management
      </h3>

      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-gray-600">
              <tr>
                <th className="p-4">Vehicle Number</th>
                <th className="p-4">Driver</th>
                <th className="p-4">Phone</th>
                <th className="p-4">Location</th>
                <th className="p-4">Availability</th>
              </tr>
            </thead>

            <tbody>
              {data.ambulances.map((ambulance) => (
                <tr
                  key={ambulance.id}
                  className="border-t hover:bg-slate-50"
                >
                  <td className="p-4 font-bold text-gray-800">
                    {ambulance.vehicleNumber}
                  </td>

                  <td className="p-4 text-gray-800 font-medium">
                    {ambulance.driverName}
                  </td>

                  <td className="p-4 text-gray-800 font-medium">
                    {ambulance.phone}
                  </td>

                  <td className="p-4">
                    <a
                      href={`https://www.google.com/maps?q=${ambulance.latitude},${ambulance.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline"
                    >
                      View Location →
                    </a>
                  </td>

                  <td className="p-4">
                    {ambulance.isAvailable ? (
                      <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs font-semibold">
                        ● Available
                      </span>
                    ) : (
                      <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-xs font-semibold">
                        ● Busy
                      </span>
                    )}
                  </td>
                </tr>
              ))}

              {data.ambulances.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="p-8 text-center text-gray-500"
                  >
                    No ambulances registered.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    {/* PROTOTYPE NOTICE */}
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
      <p className="text-sm text-amber-800 font-medium">
        ⚠️ Prototype Notice: Ambulance assignments are simulated
        within MediRoute. This system does not dispatch real
        ambulances. For actual emergencies in India, call 112.
      </p>
    </div>

    {/* FOOTER */}
    <footer className="text-center text-xs text-gray-400 py-6">
      MediRoute AI · Emergency Response Administration
      <br />
      Prototype dashboard — operational data is based on connected system records.
    </footer>
  </div>
</main>

);
}