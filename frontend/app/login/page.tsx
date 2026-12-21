"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";

export default function LoginPage() {
const router = useRouter();

const [phone, setPhone] = useState("");
const [password, setPassword] = useState("");
const [showPassword, setShowPassword] = useState(false);
const [loading, setLoading] = useState(false);
const [error, setError] = useState("");

const handleLogin = async (e: React.FormEvent) => {
e.preventDefault();

setError("");
setLoading(true);

try {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      phone,
      password,
    }),
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    setError(data.message || "Login failed");
    return;
  }

  // Save authentication details
  localStorage.setItem("mediroute_token", data.token);

  localStorage.setItem(
    "mediroute_user",
    JSON.stringify(data.user)
  );

  // Role-based dashboard navigation
  if (data.user.role === "HOSPITAL_STAFF") {
    router.push("/hospital-dashboard");
  } else if (data.user.role === "ADMIN") {
    router.push("/admin-dashboard");
  } else if (data.user.role === "AMBULANCE_DRIVER") {
    router.push("/driver-dashboard");
  } else {
    router.push("/dashboard");
  }
} catch {
  setError(
    "Unable to connect to server. Please try again."
  );
} finally {
  setLoading(false);
}

};

return (
<main className="min-h-screen bg-blue-50 flex items-center justify-center p-5">
<div className="bg-white w-full max-w-md rounded-2xl shadow-lg p-8">
<h1 className="text-3xl font-bold text-blue-700 text-center">
MediRoute AI
</h1>

    <p className="text-gray-600 text-center mt-2">
      Emergency Care, One Step Closer.
    </p>

    <h2 className="text-2xl font-semibold text-gray-900 mt-8 mb-2">
      Welcome Back!
    </h2>

    <p className="text-gray-600 mb-6">
      Login to your MediRoute account.
    </p>

    <form onSubmit={handleLogin}>
      <label className="block font-medium text-gray-900 mb-2">
        Phone Number
      </label>

      <input
        type="tel"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="Enter your phone number"
        required
        maxLength={10}
        pattern="[0-9]{10}"
        className="w-full border border-gray-300 rounded-lg p-3 mb-5 text-gray-900 placeholder:text-gray-400 bg-white"
      />

      <label className="block font-medium text-gray-900 mb-2">
        Password
      </label>

      <div className="relative mb-5">
        <input
          type={showPassword ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          required
          className="w-full border border-gray-300 rounded-lg p-3 pr-20 text-gray-900 placeholder:text-gray-400 bg-white"
        />

        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="absolute right-3 top-3 text-blue-600 font-medium"
        >
          {showPassword ? "Hide" : "Show"}
        </button>
      </div>

      {error && (
        <p className="text-red-600 text-sm mb-4">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-blue-600 text-white p-3 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? "Logging in..." : "Login"}
      </button>
    </form>

    <p className="text-center text-gray-600 mt-6">
      New to MediRoute?{" "}
      <a
        href="/register"
        className="text-blue-600 font-semibold hover:underline"
      >
        Create Account
      </a>
    </p>
  </div>
</main>

);
}