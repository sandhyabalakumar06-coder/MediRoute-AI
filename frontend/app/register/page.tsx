"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";
export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!/^[0-9]{10}$/.test(phone)) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/auth/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name,
            phone,
            email: email || undefined,
            password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || "Registration failed.");
        return;
      }

      setSuccess(
        "Registration successful! Redirecting to login..."
      );

      setTimeout(() => {
        router.push("/login");
      }, 2000);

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

        {/* Brand */}

        <h1 className="text-3xl font-bold text-blue-700 text-center">
          MediRoute AI
        </h1>

        <p className="text-gray-600 text-center mt-2">
          Emergency Care, One Step Closer.
        </p>

        {/* Heading */}

        <h2 className="text-2xl font-semibold text-gray-900 mt-8 mb-2">
          Create Account
        </h2>

        <p className="text-gray-600 mb-6">
          Register to access MediRoute services.
        </p>

        <form onSubmit={handleRegister}>

          {/* Full Name */}

          <label className="block font-medium text-gray-900 mb-2">
            Full Name
          </label>

          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your full name"
            required
            className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900 placeholder:text-gray-400 bg-white"
          />

          {/* Phone Number */}

          <label className="block font-medium text-gray-900 mb-2">
            Phone Number
          </label>

          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Enter your phone number"
            required
            pattern="[0-9]{10}"
            maxLength={10}
            title="Enter a valid 10-digit phone number"
            className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900 placeholder:text-gray-400 bg-white"
          />

          {/* Email */}

          <label className="block font-medium text-gray-900 mb-2">
            Email Address (Optional)
          </label>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email address"
            className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900 placeholder:text-gray-400 bg-white"
          />

          {/* Password */}

          <label className="block font-medium text-gray-900 mb-2">
            Password
          </label>

          <div className="relative mb-4">

            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              required
              minLength={8}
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

          {/* Confirm Password */}

          <label className="block font-medium text-gray-900 mb-2">
            Confirm Password
          </label>

          <div className="relative mb-5">

            <input
              type={showConfirmPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              required
              className="w-full border border-gray-300 rounded-lg p-3 pr-20 text-gray-900 placeholder:text-gray-400 bg-white"
            />

            <button
              type="button"
              onClick={() =>
                setShowConfirmPassword(!showConfirmPassword)
              }
              className="absolute right-3 top-3 text-blue-600 font-medium"
            >
              {showConfirmPassword ? "Hide" : "Show"}
            </button>

          </div>

          {/* Error Message */}

          {error && (
            <p className="text-red-600 text-sm mb-4">
              {error}
            </p>
          )}

          {/* Success Message */}

          {success && (
            <p className="text-green-600 text-sm mb-4">
              {success}
            </p>
          )}

          {/* Register Button */}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white p-3 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Creating Account..." : "Create Account"}
          </button>

        </form>

        {/* Login Link */}

        <p className="text-center text-gray-600 mt-6">
          Already have an account?{" "}

          <a
            href="/login"
            className="text-blue-600 font-semibold hover:underline"
          >
            Login
          </a>
        </p>

      </div>

    </main>
  );
}