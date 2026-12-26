"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";

type UserRole =
  | "PATIENT"
  | "FAMILY"
  | "HOSPITAL_STAFF"
  | "AMBULANCE_DRIVER";

interface Hospital {
  id: string;
  name: string;
  city: string;
}

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [role, setRole] = useState<UserRole>("PATIENT");
  const [hospitalId, setHospitalId] = useState("");

  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [hospitalLoading, setHospitalLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ======================================
  // FETCH ACTIVE HOSPITALS
  // ======================================

  useEffect(() => {
    if (role !== "HOSPITAL_STAFF") {
      setHospitalId("");
      return;
    }

    const fetchHospitals = async () => {
      setHospitalLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API_URL}/auth/hospitals`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to fetch hospitals."
          );
        }

        setHospitals(data.hospitals || []);
      } catch {
        setError(
          "Unable to load hospitals. Please try again."
        );
      } finally {
        setHospitalLoading(false);
      }
    };

    fetchHospitals();
  }, [role]);

  // ======================================
  // REGISTER USER
  // ======================================

  const handleRegister = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError(
        "Please enter a valid 10-digit Indian phone number."
      );
      return;
    }

    if (password.length < 8) {
      setError(
        "Password must contain at least 8 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (
      role === "HOSPITAL_STAFF" &&
      !hospitalId
    ) {
      setError("Please select a hospital.");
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
            role,
            ...(role === "HOSPITAL_STAFF"
              ? { hospitalId }
              : {}),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(
          data.message || "Registration failed."
        );
        return;
      }

      if (
        data.user?.approvalStatus === "PENDING"
      ) {
        setSuccess(
          "Registration submitted successfully! Your account is waiting for Admin approval. You can log in after approval."
        );
      } else {
        setSuccess(
          "Registration successful! You can now log in."
        );
      }

      setTimeout(() => {
        router.push("/login");
      }, 4000);
    } catch {
      setError(
        "Unable to connect to server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ======================================
  // USER INTERFACE
  // ======================================

  return (
    <main className="min-h-screen bg-blue-50 flex items-center justify-center p-5">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-lg p-8">

        {/* BRAND */}

        <h1 className="text-3xl font-bold text-blue-700 text-center">
          MediRoute AI
        </h1>

        <p className="text-gray-600 text-center mt-2">
          Emergency Care, One Step Closer.
        </p>

        {/* HEADING */}

        <h2 className="text-2xl font-semibold text-gray-900 mt-8 mb-2">
          Create Account
        </h2>

        <p className="text-gray-600 mb-6">
          Register to access MediRoute services.
        </p>

        <form onSubmit={handleRegister}>

          {/* FULL NAME */}

          <label className="block font-medium text-gray-900 mb-2">
            Full Name
          </label>

          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your full name"
            required
            className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900 bg-white"
          />

          {/* PHONE */}

          <label className="block font-medium text-gray-900 mb-2">
            Phone Number
          </label>

          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Enter your phone number"
            required
            pattern="[6-9][0-9]{9}"
            maxLength={10}
            className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900 bg-white"
          />

          {/* EMAIL */}

          <label className="block font-medium text-gray-900 mb-2">
            Email Address (Optional)
          </label>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email address"
            className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900 bg-white"
          />

          {/* ROLE */}

          <label className="block font-medium text-gray-900 mb-2">
            Register As
          </label>

          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value as UserRole)
            }
            className="w-full border border-gray-300 rounded-lg p-3 mb-4 text-gray-900 bg-white"
          >
            <option value="PATIENT">Patient</option>

            <option value="FAMILY">Family Member</option>

            <option value="HOSPITAL_STAFF">
              Hospital Staff
            </option>

            <option value="AMBULANCE_DRIVER">
              Ambulance Driver
            </option>
          </select>

          {/* HOSPITAL SELECTION */}

          {role === "HOSPITAL_STAFF" && (
            <>
              <label className="block font-medium text-gray-900 mb-2">
                Select Hospital
              </label>

              <select
                value={hospitalId}
                onChange={(e) =>
                  setHospitalId(e.target.value)
                }
                required
                disabled={
                  hospitalLoading ||
                  hospitals.length === 0
                }
                className="w-full border border-gray-300 rounded-lg p-3 mb-3 text-gray-900 bg-white disabled:opacity-50"
              >
                <option value="">
                  {hospitalLoading
                    ? "Loading hospitals..."
                    : hospitals.length === 0
                    ? "No active hospitals available"
                    : "Select your hospital"}
                </option>

                {hospitals.map((hospital) => (
                  <option
                    key={hospital.id}
                    value={hospital.id}
                  >
                    {hospital.name}
                    {hospital.city
                      ? ` - ${hospital.city}`
                      : ""}
                  </option>
                ))}
              </select>

              <p className="text-sm text-orange-600 mb-4">
                Your registration requires Admin approval.
              </p>
            </>
          )}

          {/* DRIVER INFORMATION */}

          {role === "AMBULANCE_DRIVER" && (
            <p className="text-sm text-orange-600 mb-4">
              Your registration requires Admin approval.
              Ambulance assignment will be handled separately
              by the Admin.
            </p>
          )}

          {/* PASSWORD */}

          <label className="block font-medium text-gray-900 mb-2">
            Password
          </label>

          <div className="relative mb-4">
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) =>
                setPassword(e.target.value)
              }
              placeholder="Minimum 8 characters"
              required
              minLength={8}
              className="w-full border border-gray-300 rounded-lg p-3 pr-20 text-gray-900 bg-white"
            />

            <button
              type="button"
              onClick={() =>
                setShowPassword(!showPassword)
              }
              className="absolute right-3 top-3 text-blue-600 font-medium"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          {/* CONFIRM PASSWORD */}

          <label className="block font-medium text-gray-900 mb-2">
            Confirm Password
          </label>

          <div className="relative mb-5">
            <input
              type={
                showConfirmPassword
                  ? "text"
                  : "password"
              }
              value={confirmPassword}
              onChange={(e) =>
                setConfirmPassword(e.target.value)
              }
              placeholder="Re-enter your password"
              required
              className="w-full border border-gray-300 rounded-lg p-3 pr-20 text-gray-900 bg-white"
            />

            <button
              type="button"
              onClick={() =>
                setShowConfirmPassword(
                  !showConfirmPassword
                )
              }
              className="absolute right-3 top-3 text-blue-600 font-medium"
            >
              {showConfirmPassword ? "Hide" : "Show"}
            </button>
          </div>

          {/* ERROR */}

          {error && (
            <p className="text-red-600 text-sm mb-4">
              {error}
            </p>
          )}

          {/* SUCCESS */}

          {success && (
            <p className="text-green-600 text-sm mb-4">
              {success}
            </p>
          )}

          {/* REGISTER BUTTON */}

          <button
            type="submit"
            disabled={
              loading ||
              (role === "HOSPITAL_STAFF" &&
                (hospitalLoading ||
                  hospitals.length === 0))
            }
            className="w-full bg-blue-600 text-white p-3 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {loading
              ? "Creating Account..."
              : "Create Account"}
          </button>

        </form>

        {/* LOGIN LINK */}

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