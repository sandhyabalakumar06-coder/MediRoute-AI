"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import API_URL from "../lib/api";

interface Emergency {
  id: string;
  symptoms: string | null;
  severity: string | null;
  createdAt: string;
}

interface ScoreBreakdown {
  emergencyDepartment: number;
  specialistMatch: number;
  icuAvailability: number;
  generalBedAvailability: number;
  distance: number;
}

interface MatchingWeights {
  emergencyDepartment: number;
  specialistMatch: number;
  icuAvailability: number;
  generalBedAvailability: number;
  distance: number;
}

interface HospitalRecommendation {
  hospitalId: string;
  hospitalName: string;
  address: string;
  city: string;
  distanceKm: number;
  roadDistanceKm?: number | null;
  estimatedTravelTimeMinutes?: number | null;
  routingMethod?: "OSRM" | "HAVERSINE_FALLBACK";
  severity: string;
  availableBeds: number | null;
  availableIcuBeds: number | null;
  verifiedAvailableBeds?: number | null;
  verifiedAvailableIcuBeds?: number | null;
  availabilityStatus: string;
  availabilityConfidence?:
    | "VERIFIED_CURRENT"
    | "STALE"
    | "PENDING"
    | "UNAVAILABLE";
  verificationAgeMinutes?: number | null;
  availabilityVerifiedAt?: string | null;
  availabilityVerifiedBy?: string | { name?: string } | null;
  verificationValidityMinutes?: number;
  emergencyDepartment: boolean;
  emergencyCapable: boolean;
  capabilities: {
    cardiology: boolean;
    neurology: boolean;
    orthopedics: boolean;
    traumaCare: boolean;
  };
  matchedSpecialty: string | null;
  specialistAvailable: boolean | null;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  reasons: string[];
  warnings: string[];
}

const DEFAULT_WEIGHTS: MatchingWeights = {
  emergencyDepartment: 15,
  specialistMatch: 25,
  icuAvailability: 20,
  generalBedAvailability: 10,
  distance: 30,
};

type AvailabilityFilter =
  | "ALL"
  | "VERIFIED_CURRENT"
  | "PENDING"
  | "STALE"
  | "UNAVAILABLE";

type SpecialtyFilter =
  | "ALL"
  | "cardiology"
  | "neurology"
  | "orthopedics"
  | "traumaCare";

type SortFilter = "RECOMMENDED" | "SCORE" | "DISTANCE";

export default function FindHospitalPage() {
  const router = useRouter();
  const refreshInProgressRef = useRef(false);

  const [emergencies, setEmergencies] = useState<Emergency[]>([]);
  const [selectedEmergency, setSelectedEmergency] = useState("");

  const [recommendations, setRecommendations] =
    useState<HospitalRecommendation[]>([]);

  const [weights, setWeights] =
    useState<MatchingWeights>(DEFAULT_WEIGHTS);

  const [loading, setLoading] = useState(true);
  const [matchingLoading, setMatchingLoading] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [matchingNote, setMatchingNote] = useState("");

  // AUTHENTICATION HANDLER

  const handleUnauthorized = useCallback(() => {
  localStorage.removeItem("mediroute_token");
  localStorage.removeItem("mediroute_user");
  router.replace("/login");
}, [router]);

  // HOSPITAL COMPARISON

  const [selectedForComparison, setSelectedForComparison] =
    useState<string[]>([]);

  const selectedHospitals = recommendations.filter((hospital) =>
    selectedForComparison.includes(hospital.hospitalId)
  );

  // SMART FILTERS

  const [minimumScore, setMinimumScore] = useState("ALL");

  const [availabilityFilter, setAvailabilityFilter] =
    useState<AvailabilityFilter>("ALL");

  const [icuOnly, setIcuOnly] = useState(false);

  const [specialtyFilter, setSpecialtyFilter] =
    useState<SpecialtyFilter>("ALL");

  const [sortBy, setSortBy] =
    useState<SortFilter>("RECOMMENDED");

  // LOAD EMERGENCY HISTORY

  useEffect(() => {
    let isActive = true;

    const loadEmergencies = async () => {
      const authToken = localStorage.getItem("mediroute_token");

      if (!authToken) {
        router.replace("/login");
        return;
      }

      try {
        const response = await fetch(
          `${API_URL}/emergency/my-requests`,
          {
            cache: "no-store",
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          }
        );

        if (response.status === 401) {
          handleUnauthorized();
          return;
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to load emergency requests"
          );
        }

        if (!isActive) return;

        const requests: Emergency[] = Array.isArray(data.emergencies)
          ? data.emergencies
          : [];

        setEmergencies(requests);

        if (requests.length > 0) {
          setSelectedEmergency(requests[0].id);
        } else {
          setNotice(
            "No emergency request found. Please create an emergency request first."
          );
        }
      } catch (err) {
        if (!isActive) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load emergencies"
        );
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    loadEmergencies();

    return () => {
      isActive = false;
    };
  }, [router, handleUnauthorized]);

  // FIND HOSPITALS

  const findHospitals = async () => {
    const authToken = localStorage.getItem("mediroute_token");

    if (!authToken) {
      router.replace("/login");
      return;
    }

    if (!selectedEmergency) {
      setError("Please select an emergency request.");
      return;
    }

    setMatchingLoading(true);
    setError("");
    setNotice("");
    setMatchingNote("");
    setRecommendations([]);
    setSelectedForComparison([]);

    try {
      const response = await fetch(
        `${API_URL}/hospital-matching/recommend/${encodeURIComponent(
          selectedEmergency
        )}`,
        {
          method: "GET",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      );

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.message || "Hospital matching failed"
        );
      }

      const results: HospitalRecommendation[] =
        Array.isArray(data.recommendations)
          ? data.recommendations
          : [];

      setRecommendations(results);
      setMatchingNote(data.note || "");

      const backendWeights =
        data.matchingInformation?.weights;

      if (backendWeights) {
        setWeights({
          emergencyDepartment:
            backendWeights.emergencyDepartment ??
            DEFAULT_WEIGHTS.emergencyDepartment,

          specialistMatch:
            backendWeights.specialistMatch ??
            DEFAULT_WEIGHTS.specialistMatch,

          icuAvailability:
            backendWeights.icuAvailability ??
            DEFAULT_WEIGHTS.icuAvailability,

          generalBedAvailability:
            backendWeights.generalBedAvailability ??
            DEFAULT_WEIGHTS.generalBedAvailability,

          distance:
            backendWeights.distance ??
            DEFAULT_WEIGHTS.distance,
        });
      } else {
        setWeights(DEFAULT_WEIGHTS);
      }

      if (results.length === 0) {
        setNotice("No suitable hospitals were found.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to find hospitals"
      );
    } finally {
      setMatchingLoading(false);
    }
  };

  // AUTOMATIC HOSPITAL RECOMMENDATION REFRESH

  useEffect(() => {
    if (!selectedEmergency || recommendations.length === 0) {
      return;
    }

    let isActive = true;

    const refreshRecommendations = async () => {
      if (refreshInProgressRef.current) {
        return;
      }

      const authToken = localStorage.getItem("mediroute_token");

      if (!authToken) {
        handleUnauthorized();
        return;
      }

      refreshInProgressRef.current = true;

      try {
        const response = await fetch(
          `${API_URL}/hospital-matching/recommend/${encodeURIComponent(
            selectedEmergency
          )}`,
          {
            method: "GET",
            cache: "no-store",
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          }
        );

        if (response.status === 401) {
          handleUnauthorized();
          return;
        }

        if (!response.ok || !isActive) {
          return;
        }

        const data = await response.json();

        const updatedResults: HospitalRecommendation[] =
          Array.isArray(data.recommendations)
            ? data.recommendations
            : [];

        const getSnapshot = (
          hospitals: HospitalRecommendation[]
        ) =>
          JSON.stringify(
            hospitals.map((hospital) => ({
              hospitalId: hospital.hospitalId,
              score: hospital.score,
              distanceKm: hospital.distanceKm,
              verifiedAvailableBeds:
                hospital.verifiedAvailableBeds,
              verifiedAvailableIcuBeds:
                hospital.verifiedAvailableIcuBeds,
              availabilityConfidence:
                hospital.availabilityConfidence,
              availabilityStatus:
                hospital.availabilityStatus,
              availabilityVerifiedAt:
                hospital.availabilityVerifiedAt,
              scoreBreakdown: hospital.scoreBreakdown,
            }))
          );

        if (!isActive) {
          return;
        }

        setRecommendations((previous) => {
          const hasChanged =
            getSnapshot(previous) !==
            getSnapshot(updatedResults);

          if (hasChanged) {
            setNotice(
              " Hospital availability changed. Recommendations refreshed automatically!"
            );
          }

          return updatedResults;
        });

        if (data.matchingInformation?.weights) {
          setWeights(data.matchingInformation.weights);
        }
      } catch (error) {
        console.error(
          "Automatic recommendation refresh failed:",
          error
        );
      } finally {
        refreshInProgressRef.current = false;
      }
    };

    const interval = setInterval(
      refreshRecommendations,
      15000
    );

    return () => {
      isActive = false;
      clearInterval(interval);
    };
 }, [selectedEmergency, recommendations.length, handleUnauthorized]);
  // RESET FILTERS

  const resetFilters = () => {
    setMinimumScore("ALL");
    setAvailabilityFilter("ALL");
    setIcuOnly(false);
    setSpecialtyFilter("ALL");
    setSortBy("RECOMMENDED");
  };

  // FILTER AND SORT HOSPITALS

  const filteredRecommendations = [...recommendations]
    .filter((hospital) => {
      if (
        minimumScore !== "ALL" &&
        hospital.score < Number(minimumScore)
      ) {
        return false;
      }

      if (
        availabilityFilter !== "ALL" &&
        (hospital.availabilityConfidence || "PENDING") !==
          availabilityFilter
      ) {
        return false;
      }

      if (icuOnly) {
        if (
          hospital.availabilityConfidence !== "VERIFIED_CURRENT" ||
          (hospital.verifiedAvailableIcuBeds ?? 0) <= 0
        ) {
          return false;
        }
      }

      if (specialtyFilter !== "ALL") {
        if (!hospital.capabilities[specialtyFilter]) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) => {
      if (sortBy === "SCORE") {
        return b.score - a.score || a.distanceKm - b.distanceKm;
      }

      if (sortBy === "DISTANCE") {
        return a.distanceKm - b.distanceKm || b.score - a.score;
      }

      return (
        recommendations.findIndex(
          (item) => item.hospitalId === a.hospitalId
        ) -
        recommendations.findIndex(
          (item) => item.hospitalId === b.hospitalId
        )
      );
    });

  // HOSPITAL COMPARISON SELECTION

  const toggleHospitalComparison = (hospitalId: string) => {
    setSelectedForComparison((previous) => {
      if (previous.includes(hospitalId)) {
        return previous.filter((id) => id !== hospitalId);
      }

      if (previous.length >= 3) {
        setNotice("You can compare a maximum of 3 hospitals.");
        return previous;
      }

      setNotice("");
      return [...previous, hospitalId];
    });
  };

  const clearComparison = () => {
    setSelectedForComparison([]);
  };

  // SCORE COLOR

  const getScoreColor = (score: number) => {
    if (score >= 75) return "text-green-700 bg-green-100";
    if (score >= 50) return "text-blue-700 bg-blue-100";
    if (score >= 30) return "text-orange-700 bg-orange-100";

    return "text-red-700 bg-red-100";
  };

  // MATCH CATEGORY

  const getMatchCategory = (score: number) => {
    if (score >= 75) {
      return {
        label: "Strong Match",
        description:
          "Higher suitability score among the evaluated hospitals.",
        className: "bg-green-100 text-green-800",
      };
    }

    if (score >= 50) {
      return {
        label: "Moderate Match",
        description: "Some matching factors are recorded.",
        className: "bg-blue-100 text-blue-800",
      };
    }

    if (score >= 30) {
      return {
        label: "Limited Match",
        description:
          "Several matching factors may be limited.",
        className: "bg-orange-100 text-orange-800",
      };
    }

    return {
      label: "Low Match",
      description: "Few matching factors are recorded.",
      className: "bg-red-100 text-red-800",
    };
  };

  // SEVERITY COLOR

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return "bg-red-100 text-red-800";
      case "HIGH":
        return "bg-orange-100 text-orange-800";
      case "MEDIUM":
        return "bg-yellow-100 text-yellow-800";
      case "LOW":
        return "bg-green-100 text-green-800";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  // ROUTING METHOD

  const getRoutingMethod = (method?: string) => {
    if (method === "OSRM") {
      return {
        label: "OSRM Road Route",
        className: "bg-green-100 text-green-800",
      };
    }

    if (method === "HAVERSINE_FALLBACK") {
      return {
        label: "Straight-line Fallback",
        className: "bg-yellow-100 text-yellow-800",
      };
    }

    return {
      label: "Routing information unavailable",
      className: "bg-gray-100 text-gray-700",
    };
  };

  // AVAILABILITY INFORMATION

  const getAvailabilityInfo = (
    hospital: HospitalRecommendation
  ) => {
    const confidence = hospital.availabilityConfidence;

    if (confidence === "VERIFIED_CURRENT") {
      return {
        title: "Verified  Recently Updated",
        description:
          "Hospital staff recently confirmed the recorded bed availability.",
        icon: "",
        className: "border-green-300 bg-green-50 text-green-800",
        badgeClass: "bg-green-100 text-green-800",
      };
    }

    if (confidence === "STALE") {
      return {
        title: "Verification Expired",
        description:
          "The last bed availability verification is older than the permitted validity period.",
        icon: " ",
        className: "border-yellow-300 bg-yellow-50 text-yellow-900",
        badgeClass: "bg-yellow-100 text-yellow-900",
      };
    }

    if (confidence === "UNAVAILABLE") {
      return {
        title: "Availability Marked Unavailable",
        description:
          "Hospital staff marked bed availability as unavailable.",
        icon: "",
        className: "border-red-300 bg-red-50 text-red-800",
        badgeClass: "bg-red-100 text-red-800",
      };
    }

    return {
      title: "Not Yet Verified",
      description:
        "The hospital has not recently confirmed its bed availability.",
      icon: "",
      className: "border-gray-300 bg-gray-50 text-gray-700",
      badgeClass: "bg-gray-200 text-gray-700",
    };
  };

 

  // GOOGLE MAPS LINK

  const getMapLink = (hospital: HospitalRecommendation) => {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      hospital.hospitalName +
        ", " +
        hospital.address +
        ", " +
        hospital.city
    )}`;
  };

  // SCORE BREAKDOWN

  const getScoreItems = (
    hospital: HospitalRecommendation
  ) => [
    {
      name: "Emergency Department",
      value: hospital.scoreBreakdown.emergencyDepartment,
      max: weights.emergencyDepartment,
    },
    {
      name: "Specialist Match",
      value: hospital.scoreBreakdown.specialistMatch,
      max: weights.specialistMatch,
    },
    {
      name: "ICU Availability",
      value: hospital.scoreBreakdown.icuAvailability,
      max: weights.icuAvailability,
    },
    {
      name: "General Bed Availability",
      value: hospital.scoreBreakdown.generalBedAvailability,
      max: weights.generalBedAvailability,
    },
    {
      name: "Distance",
      value: hospital.scoreBreakdown.distance,
      max: weights.distance,
    },
  ];

  // COMPARISON HELPERS

  const getVerifiedGeneralBeds = (
    hospital: HospitalRecommendation
  ) => {
    if (
      hospital.availabilityConfidence === "VERIFIED_CURRENT" &&
      hospital.verifiedAvailableBeds != null
    ) {
      return hospital.verifiedAvailableBeds;
    }

    return "Not verified";
  };

  const getVerifiedIcuBeds = (
    hospital: HospitalRecommendation
  ) => {
    if (
      hospital.availabilityConfidence === "VERIFIED_CURRENT" &&
      hospital.verifiedAvailableIcuBeds != null
    ) {
      return hospital.verifiedAvailableIcuBeds;
    }

    return "Not verified";
  };

  const getComparisonAvailability = (
    hospital: HospitalRecommendation
  ) => {
    switch (hospital.availabilityConfidence) {
      case "VERIFIED_CURRENT":
        return "Verified";
      case "STALE":
        return "Expired";
      case "UNAVAILABLE":
        return "Unavailable";
      default:
        return "Pending";
    }
  };

  // RECOMMENDATION INSIGHTS

  const getRecommendationInsights = (
    hospital: HospitalRecommendation,
    index: number
  ) => {
    const scoreItems = getScoreItems(hospital);

    const positiveFactors = scoreItems
      .filter((item) => item.value > 0)
      .map((item) => ({
        name: item.name,
        earned: item.value,
        maximum: item.max,
      }));

    const reductionFactors = scoreItems
      .filter((item) => item.value < item.max)
      .map((item) => ({
        name: item.name,
        lost: Number((item.max - item.value).toFixed(2)),
      }));

    const missingInformation: string[] = [];

    if (
      hospital.availabilityConfidence !== "VERIFIED_CURRENT"
    ) {
      if (hospital.availabilityConfidence === "STALE") {
        missingInformation.push(
          "Hospital bed verification has expired."
        );
      } else if (
        hospital.availabilityConfidence === "UNAVAILABLE"
      ) {
        missingInformation.push(
          "Hospital staff marked bed availability as unavailable."
        );
      } else {
        missingInformation.push(
          "Recent hospital bed verification is pending."
        );
      }
    }

    if (hospital.verifiedAvailableIcuBeds == null) {
      missingInformation.push(
        "Currently verified ICU bed information is unavailable."
      );
    }

    if (hospital.verifiedAvailableBeds == null) {
      missingInformation.push(
        "Currently verified general bed information is unavailable."
      );
    }

    if (hospital.routingMethod !== "OSRM") {
      missingInformation.push(
        "Road route information is unavailable; fallback distance is being used."
      );
    }

    if (
      hospital.matchedSpecialty &&
      hospital.specialistAvailable === false
    ) {
      missingInformation.push(
        `The recorded ${hospital.matchedSpecialty} capability is not available.`
      );
    }

    let rankingExplanation = "";

    if (index === 0) {
      rankingExplanation =
        "This hospital is ranked first based on the current scoring and ranking rules. This does not guarantee medical suitability or admission.";
    } else {
      const previousHospital = recommendations[index - 1];

      if (hospital.score < previousHospital.score) {
        const difference =
          previousHospital.score - hospital.score;

        rankingExplanation =
          `This hospital scored ${difference} ${
            difference === 1 ? "point" : "points"
          } lower than the hospital ranked immediately above it.`;
      } else if (
        hospital.score === previousHospital.score &&
        hospital.distanceKm > previousHospital.distanceKm
      ) {
        rankingExplanation =
          "Both hospitals have the same rounded suitability score. The hospital above ranks higher because its recorded route distance is shorter.";
      } else {
        rankingExplanation =
          "This hospital's position is determined by the backend ranking rules, including score, distance and verified bed information.";
      }
    }

    return {
      positiveFactors,
      reductionFactors,
      missingInformation,
      rankingExplanation,
    };
  };

  // ANALYTICS

  const analytics = {
    totalHospitals: recommendations.length,

    averageScore:
      recommendations.length > 0
        ? Math.round(
            recommendations.reduce(
              (total, hospital) => total + hospital.score,
              0
            ) / recommendations.length
          )
        : 0,

    verifiedHospitals: recommendations.filter(
      (hospital) =>
        hospital.availabilityConfidence === "VERIFIED_CURRENT"
    ).length,

    pendingHospitals: recommendations.filter(
      (hospital) =>
        hospital.availabilityConfidence === "PENDING" ||
        !hospital.availabilityConfidence
    ).length,

    expiredHospitals: recommendations.filter(
      (hospital) =>
        hospital.availabilityConfidence === "STALE"
    ).length,

    unavailableHospitals: recommendations.filter(
      (hospital) =>
        hospital.availabilityConfidence === "UNAVAILABLE"
    ).length,

    osrmHospitals: recommendations.filter(
      (hospital) => hospital.routingMethod === "OSRM"
    ).length,

    fallbackHospitals: recommendations.filter(
      (hospital) =>
        hospital.routingMethod === "HAVERSINE_FALLBACK"
    ).length,
  };

  const scoreContributionItems = [
    {
      name: "Emergency Department",
      key: "emergencyDepartment" as const,
      color: "bg-blue-600",
      maximum: weights.emergencyDepartment,
    },
    {
      name: "Specialist Match",
      key: "specialistMatch" as const,
      color: "bg-purple-600",
      maximum: weights.specialistMatch,
    },
    {
      name: "ICU Availability",
      key: "icuAvailability" as const,
      color: "bg-green-600",
      maximum: weights.icuAvailability,
    },
    {
      name: "General Beds",
      key: "generalBedAvailability" as const,
      color: "bg-orange-500",
      maximum: weights.generalBedAvailability,
    },
    {
      name: "Distance",
      key: "distance" as const,
      color: "bg-cyan-600",
      maximum: weights.distance,
    },
  ];

  // PAGE UI

  return (
    <main className="min-h-screen bg-gray-100 px-4 py-10 text-gray-900">
      <div className="mx-auto max-w-6xl">

        {/* HEADER */}

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-blue-600">
              MEDIROUTE AI
            </p>

            <h1 className="mt-2 text-3xl font-bold">
              Smart Hospital Matching
            </h1>

            <p className="mt-2 text-gray-600">
              Find hospitals based on road distance, emergency
              facilities, specialist capabilities and recorded
              bed availability.
            </p>
          </div>

          <button
            onClick={() => router.push("/dashboard")}
            className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Dashboard
          </button>
        </div>

        {/* LOADING */}

        {loading && (
          <div className="rounded-xl bg-white p-8 text-center shadow">
            Loading emergency requests...
          </div>
        )}

        {/* ERROR */}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* EMERGENCY SELECTION */}

        {!loading && emergencies.length > 0 && (
          <section className="mb-8 rounded-2xl bg-white p-6 shadow">
            <h2 className="text-xl font-bold">
              Select Emergency Request
            </h2>

            <p className="mt-2 text-sm text-gray-500">
              Select the emergency for which you want hospital
              recommendations.
            </p>

            <select
              value={selectedEmergency}
              onChange={(e) => {
                setSelectedEmergency(e.target.value);
                setRecommendations([]);
                setSelectedForComparison([]);
                setMatchingNote("");
                setError("");
                setNotice("");
                resetFilters();
              }}
              className="mt-5 w-full rounded-lg border border-gray-300 bg-white p-3 outline-none focus:border-blue-500"
            >
              <option value="">-- Select an Emergency Request --</option>
              {emergencies.map((emergency) => (
                <option key={emergency.id} value={emergency.id}>
                  {new Date(emergency.createdAt).toLocaleString()}
                  {"  "}
                  {emergency.severity || "UNASSESSED"}
                  {"  "}
                  {emergency.symptoms || "No symptoms"}
                </option>
              ))}
            </select>

            <button
              onClick={findHospitals}
              disabled={matchingLoading || !selectedEmergency}
              className="mt-5 w-full rounded-xl bg-blue-600 py-4 font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
            >
              {matchingLoading
                ? "Finding Suitable Hospitals..."
                : " Find Suitable Hospitals"}
            </button>
          </section>
        )}

        {/* NOTICE */}

        {notice && (
          <div className="mb-6 rounded-xl border border-yellow-300 bg-yellow-50 p-5 text-yellow-900">
            {notice}
          </div>
        )}

        {/* MATCHING NOTE */}

        {matchingNote && recommendations.length > 0 && (
          <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            {matchingNote}
          </div>
        )}

        {/* RESULTS */}

        {recommendations.length > 0 && (
          <section>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold">
                  Recommended Hospitals
                </h2>

                <p className="mt-1 text-gray-500">
                  {recommendations.length} hospitals matched
                  using the current rule-based scoring algorithm.
                </p>
              </div>

              <span className="rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-800">
                Matching Complete
              </span>
            </div>

            {/* ANALYTICS DASHBOARD */}

            <section className="mb-8 overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-lg">
              <div className="bg-gradient-to-r from-indigo-700 to-blue-600 p-6 text-white">
                <p className="text-sm font-semibold tracking-wider text-indigo-100">
                  MEDIROUTE ANALYTICS
                </p>

                <h3 className="mt-2 text-2xl font-bold">
                    Hospital Recommendation Analytics
                </h3>

                <p className="mt-2 text-sm text-indigo-100">
                  Visual overview of hospital scores, distance,
                  scoring contributions and recorded verification status.
                </p>
              </div>

              <div className="space-y-8 p-5 md:p-6">

                {/* OVERVIEW */}

                <div>
                  <h4 className="mb-4 text-lg font-bold">
                     Recommendation Overview
                  </h4>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      {
                        label: "Total Hospitals",
                        value: analytics.totalHospitals,
                        subtitle: "Evaluated hospitals",
                        style: "border-blue-200 bg-blue-50 text-blue-900",
                      },
                      {
                        label: "Average Score",
                        value: `${analytics.averageScore}/100`,
                        subtitle: "Average suitability score",
                        style: "border-purple-200 bg-purple-50 text-purple-900",
                      },
                      {
                        label: "Verified Hospitals",
                        value: analytics.verifiedHospitals,
                        subtitle: "Recently staff-verified",
                        style: "border-green-200 bg-green-50 text-green-900",
                      },
                      {
                        label: "Pending Verification",
                        value: analytics.pendingHospitals,
                        subtitle: "Awaiting recent verification",
                        style: "border-orange-200 bg-orange-50 text-orange-900",
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`rounded-xl border p-5 ${item.style}`}
                      >
                        <p className="text-sm font-medium">
                          {item.label}
                        </p>
                        <p className="mt-2 text-3xl font-bold">
                          {item.value}
                        </p>
                        <p className="mt-1 text-xs">
                          {item.subtitle}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* SCORE CHART */}

                <div className="rounded-xl border border-gray-200 p-5">
                  <h4 className="text-lg font-bold">
                      Hospital Score Comparison
                  </h4>

                  <p className="mt-1 text-sm text-gray-500">
                    Suitability scores for all evaluated hospitals.
                  </p>

                  <div className="mt-5 space-y-5">
                    {recommendations.map((hospital, index) => (
                      <div key={hospital.hospitalId}>
                        <div className="mb-2 flex flex-wrap justify-between gap-2">
                          <span className="text-sm font-semibold">
                            {index + 1}. {hospital.hospitalName}
                          </span>
                          <span className="text-sm font-bold text-blue-800">
                            {hospital.score}/100
                          </span>
                        </div>

                        <div className="h-4 overflow-hidden rounded-full bg-gray-200">
                          <div
                            className={`h-full rounded-full ${
                              hospital.score >= 75
                                ? "bg-green-500"
                                : hospital.score >= 50
                                ? "bg-blue-500"
                                : hospital.score >= 30
                                ? "bg-orange-500"
                                : "bg-red-500"
                            }`}
                            style={{
                              width: `${Math.min(100, Math.max(0, hospital.score))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-4 text-xs text-gray-600">
                    <span> 75 Strong</span>
                    <span> 50 Moderate</span>
                    <span>  30 Limited</span>
                    <span> Below 30 Low</span>
                  </div>
                </div>

                {/* DISTANCE CHART */}

                <div className="rounded-xl border border-gray-200 p-5">
                  <h4 className="text-lg font-bold">
                     Hospital Distance Comparison
                  </h4>

                  <p className="mt-1 text-sm text-gray-500">
                    Recorded route distance for each recommended hospital.
                    Shorter bars indicate shorter distances.
                  </p>

                  <div className="mt-5 space-y-5">
                    {recommendations.map((hospital, index) => {
                      const maximumDistance = Math.max(
                        ...recommendations.map((item) =>
                          Math.max(0, item.distanceKm)
                        ),
                        1
                      );

                      const barWidth =
                        (hospital.distanceKm / maximumDistance) * 100;

                      return (
                        <div key={hospital.hospitalId}>
                          <div className="mb-2 flex flex-wrap justify-between gap-2">
                            <span className="text-sm font-semibold">
                              {index + 1}. {hospital.hospitalName}
                            </span>
                            <span className="text-sm font-bold text-purple-800">
                              {hospital.distanceKm.toFixed(2)} km
                            </span>
                          </div>

                          <div className="h-4 overflow-hidden rounded-full bg-gray-200">
                            <div
                              className="h-full rounded-full bg-purple-500"
                              style={{
                                width: `${Math.max(0, barWidth)}%`,
                              }}
                            />
                          </div>

                          <p className="mt-1 text-xs text-gray-500">
                            Estimated duration:{" "}
                            {hospital.estimatedTravelTimeMinutes != null &&
                            hospital.estimatedTravelTimeMinutes > 0
                              ? `${hospital.estimatedTravelTimeMinutes} minutes`
                              : "Unavailable"}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SCORE CONTRIBUTION */}

                <div className="rounded-xl border border-gray-200 p-5">
                  <h4 className="text-lg font-bold">
                     Score Contribution Analysis
                  </h4>

                  <p className="mt-1 text-sm text-gray-500">
                    Total points earned by each factor across the
                    recommended hospitals.
                  </p>

                  <div className="mt-5 space-y-5">
                    {scoreContributionItems.map((item) => {
                      const totalEarned = recommendations.reduce(
                        (total, hospital) =>
                          total + hospital.scoreBreakdown[item.key],
                        0
                      );

                      const totalPossible =
                        item.maximum * recommendations.length;

                      const percentage =
                        totalPossible > 0
                          ? (totalEarned / totalPossible) * 100
                          : 0;

                      return (
                        <div key={item.key}>
                          <div className="mb-2 flex flex-wrap justify-between gap-2">
                            <span className="text-sm font-semibold">
                              {item.name}
                            </span>
                            <span className="text-sm font-bold">
                              {totalEarned.toFixed(1)} / {totalPossible.toFixed(1)} points
                            </span>
                          </div>

                          <div className="h-4 overflow-hidden rounded-full bg-gray-200">
                            <div
                              className={`h-full rounded-full ${item.color}`}
                              style={{
                                width: `${Math.min(100, Math.max(0, percentage))}%`,
                              }}
                            />
                          </div>

                          <p className="mt-1 text-xs text-gray-500">
                            {percentage.toFixed(1)}% of total available points.
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* BED VERIFICATION STATISTICS */}

                <div className="rounded-xl border border-gray-200 p-5">
                  <h4 className="mb-5 text-lg font-bold">
                     Bed Verification Statistics
                  </h4>

                  {[
                    {
                      label: "Recently Verified",
                      value: analytics.verifiedHospitals,
                      color: "bg-green-500",
                      text: "text-green-800",
                    },
                    {
                      label: "Pending",
                      value: analytics.pendingHospitals,
                      color: "bg-gray-500",
                      text: "text-gray-800",
                    },
                    {
                      label: "Expired",
                      value: analytics.expiredHospitals,
                      color: "bg-yellow-500",
                      text: "text-yellow-800",
                    },
                    {
                      label: "Unavailable",
                      value: analytics.unavailableHospitals,
                      color: "bg-red-500",
                      text: "text-red-800",
                    },
                  ].map((item) => {
                    const percentage =
                      analytics.totalHospitals > 0
                        ? (item.value / analytics.totalHospitals) * 100
                        : 0;

                    return (
                      <div key={item.label} className="mb-5 last:mb-0">
                        <div className="mb-2 flex justify-between gap-2 text-sm">
                          <span className="font-semibold">
                            {item.label}
                          </span>
                          <span className={`font-bold ${item.text}`}>
                            {item.value} {item.value === 1 ? "hospital" : "hospitals"} ({percentage.toFixed(0)}%)
                          </span>
                        </div>

                        <div className="h-4 overflow-hidden rounded-full bg-gray-200">
                          <div
                            className={`h-full rounded-full ${item.color}`}
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  <div className="mt-5 rounded-lg bg-yellow-50 p-3 text-xs leading-5 text-yellow-900">
                    Pending or expired verification does not mean that
                    the hospital has zero beds. It means current bed
                    availability has not been recently verified.
                  </div>
                </div>

                {/* ROUTING STATISTICS */}

                <div className="rounded-xl border border-gray-200 p-5">
                  <h4 className="text-lg font-bold">
                     Routing Method Statistics
                  </h4>

                  <p className="mt-1 text-sm text-gray-500">
                    Routing methods used in current recommendations.
                  </p>

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-green-200 bg-green-50 p-5">
                      <p className="text-sm font-medium text-green-800">
                        OSRM Road Routing
                      </p>
                      <p className="mt-2 text-3xl font-bold text-green-900">
                        {analytics.osrmHospitals}
                      </p>
                      <p className="mt-1 text-xs text-green-800">
                        Hospitals with OSRM road route data
                      </p>
                    </div>

                    <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-5">
                      <p className="text-sm font-medium text-yellow-800">
                        Fallback Routing
                      </p>
                      <p className="mt-2 text-3xl font-bold text-yellow-900">
                        {analytics.fallbackHospitals}
                      </p>
                      <p className="mt-1 text-xs text-yellow-800">
                        Hospitals using fallback distance
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4">
                  <p className="text-sm leading-6 text-yellow-900">
                    <strong>Analytics Notice:</strong> These charts
                    summarize the prototype&apos;s recorded recommendation
                    data. Scores and visualizations do not represent
                    clinical outcomes, confirmed hospital capacity,
                    live traffic or guaranteed treatment availability.
                  </p>
                </div>
              </div>
            </section>

            {/* SMART FILTER PANEL */}

            <section className="mb-8 rounded-2xl border border-purple-200 bg-white p-5 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold tracking-wide text-purple-700">
                    MEDIROUTE SMART FILTERS
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-gray-900">
                     Filter Hospital Recommendations
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Narrow down the displayed hospitals using recorded information.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                >
                   Reset Filters
                </button>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">

                {/* MINIMUM SCORE */}

                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Minimum Suitability Score
                  </label>
                  <select
                    value={minimumScore}
                    onChange={(e) => setMinimumScore(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white p-3"
                  >
                    <option value="ALL">All Scores</option>
                    <option value="50">50 and above</option>
                    <option value="70">70 and above</option>
                    <option value="80">80 and above</option>
                  </select>
                </div>

                {/* VERIFICATION */}

                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Bed Verification Status
                  </label>
                  <select
                    value={availabilityFilter}
                    onChange={(e) =>
                      setAvailabilityFilter(
                        e.target.value as AvailabilityFilter
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white p-3"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="VERIFIED_CURRENT">
                      Recently Verified
                    </option>
                    <option value="PENDING">Pending</option>
                    <option value="STALE">Expired</option>
                    <option value="UNAVAILABLE">Unavailable</option>
                  </select>
                </div>

                {/* SPECIALIST */}

                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Specialist Capability
                  </label>
                  <select
                    value={specialtyFilter}
                    onChange={(e) =>
                      setSpecialtyFilter(
                        e.target.value as SpecialtyFilter
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white p-3"
                  >
                    <option value="ALL">All Specialties</option>
                    <option value="cardiology">Cardiology</option>
                    <option value="neurology">Neurology</option>
                    <option value="orthopedics">Orthopedics</option>
                    <option value="traumaCare">Trauma Care</option>
                  </select>
                </div>

                {/* SORTING */}

                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Sort Hospitals By
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as SortFilter)
                    }
                    className="w-full rounded-lg border border-gray-300 bg-white p-3"
                  >
                    <option value="RECOMMENDED">
                      Original Recommendation Order
                    </option>
                    <option value="SCORE">
                      Highest Suitability Score
                    </option>
                    <option value="DISTANCE">
                      Shortest Road Distance
                    </option>
                  </select>
                </div>

                {/* ICU FILTER */}

                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-purple-200 bg-purple-50 p-4">
                  <input
                    type="checkbox"
                    checked={icuOnly}
                    onChange={(e) => setIcuOnly(e.target.checked)}
                    className="h-5 w-5 accent-purple-600"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-purple-900">
                      Verified ICU Beds Only
                    </span>
                    <span className="mt-1 block text-xs text-purple-700">
                      Show hospitals with recently verified ICU beds greater than zero.
                    </span>
                  </span>
                </label>

              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-purple-50 p-4">
                <div>
                  <p className="text-lg font-bold text-purple-900">
                    {filteredRecommendations.length} of {recommendations.length} hospitals
                  </p>
                  <p className="text-xs text-purple-700">
                    Hospitals matching the selected filters
                  </p>
                </div>

                <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-purple-800">
                  {recommendations.length > 0
                    ? Math.round(
                        (filteredRecommendations.length /
                          recommendations.length) *
                          100
                      )
                    : 0}% Results
                </span>
              </div>

              <p className="mt-3 text-xs leading-5 text-gray-500">
                Filters use recorded prototype data. Verified ICU filtering
                requires current staff verification. It does not guarantee
                that a bed remains available.
              </p>
            </section>

            {/* HOSPITAL COMPARISON */}

            <section className="mb-8 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-md">
              <div className="border-b border-blue-100 bg-blue-50 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold text-blue-900">
                       Hospital Comparison
                    </h3>
                    <p className="mt-1 text-sm text-blue-800">
                      Select up to 3 hospitals below to compare their recorded information side by side.
                    </p>
                  </div>

                  <span className="rounded-full bg-blue-100 px-4 py-2 text-sm font-bold text-blue-800">
                    {selectedForComparison.length}/3 Selected
                  </span>
                </div>
              </div>

              {selectedHospitals.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-4xl"></p>
                  <p className="mt-3 font-semibold text-gray-800">
                    No hospitals selected yet
                  </p>
                  <p className="mt-2 text-sm text-gray-500">
                    Use the Compare checkbox on hospital cards to add hospitals to this comparison.
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[850px] border-collapse text-sm">
                      <thead>
                        <tr className="bg-gray-100">
                          <th className="border p-3 text-left">
                            Comparison Factor
                          </th>
                          {selectedHospitals.map((hospital) => (
                            <th
                              key={hospital.hospitalId}
                              className="min-w-[190px] border p-3 text-left"
                            >
                              <p className="font-bold text-blue-900">
                                {hospital.hospitalName}
                              </p>
                              <p className="mt-1 text-xs font-normal text-gray-500">
                                {hospital.address}
                              </p>
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody>
                        {[
                          {
                            label: "Suitability Score",
                            value: (h: HospitalRecommendation) =>
                              `${h.score}/100`,
                          },
                          {
                            label: "Match Category",
                            value: (h: HospitalRecommendation) =>
                              getMatchCategory(h.score).label,
                          },
                          {
                            label: "Road Distance",
                            value: (h: HospitalRecommendation) =>
                              `${h.distanceKm.toFixed(2)} km`,
                          },
                          {
                            label: "Estimated Travel Duration",
                            value: (h: HospitalRecommendation) =>
                              h.estimatedTravelTimeMinutes != null &&
                              h.estimatedTravelTimeMinutes > 0
                                ? `${h.estimatedTravelTimeMinutes} min`
                                : "Unavailable",
                          },
                          {
                            label: "Emergency Department",
                            value: (h: HospitalRecommendation) =>
                              h.emergencyDepartment
                                ? " Recorded"
                                : " Not recorded",
                          },
                          {
                            label: "Verified General Beds",
                            value: (h: HospitalRecommendation) =>
                              getVerifiedGeneralBeds(h),
                          },
                          {
                            label: "Verified ICU Beds",
                            value: (h: HospitalRecommendation) =>
                              getVerifiedIcuBeds(h),
                          },
                          {
                            label: "Bed Verification Status",
                            value: (h: HospitalRecommendation) =>
                              getComparisonAvailability(h),
                          },
                          {
                            label: "Cardiology",
                            value: (h: HospitalRecommendation) =>
                              h.capabilities.cardiology
                                ? " Recorded"
                                : " Not recorded",
                          },
                          {
                            label: "Neurology",
                            value: (h: HospitalRecommendation) =>
                              h.capabilities.neurology
                                ? " Recorded"
                                : " Not recorded",
                          },
                          {
                            label: "Orthopedics",
                            value: (h: HospitalRecommendation) =>
                              h.capabilities.orthopedics
                                ? " Recorded"
                                : " Not recorded",
                          },
                          {
                            label: "Trauma Care",
                            value: (h: HospitalRecommendation) =>
                              h.capabilities.traumaCare
                                ? " Recorded"
                                : " Not recorded",
                          },
                        ].map((row, index) => (
                          <tr
                            key={row.label}
                            className={
                              index % 2 === 1 ? "bg-gray-50" : ""
                            }
                          >
                            <td className="border p-3 font-semibold">
                              {row.label}
                            </td>
                            {selectedHospitals.map((hospital) => (
                              <td
                                key={hospital.hospitalId}
                                className="border p-3"
                              >
                                {row.value(hospital)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
                    <p className="text-xs text-gray-500">
                      Comparison uses recorded prototype data. It does not establish actual hospital suitability or current bed availability.
                    </p>
                    <button
                      onClick={clearComparison}
                      className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      Clear Selection
                    </button>
                  </div>
                </>
              )}
            </section>

            {/* FILTERED HOSPITAL CARDS */}

            {filteredRecommendations.length === 0 ? (
              <div className="rounded-2xl border border-orange-200 bg-orange-50 p-8 text-center">
                <p className="text-4xl"></p>
                <h3 className="mt-3 text-xl font-bold text-orange-900">
                  No Hospitals Match These Filters
                </h3>
                <p className="mt-2 text-sm text-orange-800">
                  Try changing the score, verification, ICU or specialist filters.
                </p>
                <button
                  onClick={resetFilters}
                  className="mt-5 rounded-lg bg-orange-600 px-5 py-3 font-semibold text-white hover:bg-orange-700"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredRecommendations.map((hospital) => {
                  const originalIndex = recommendations.findIndex(
                    (item) => item.hospitalId === hospital.hospitalId
                  );

                  const routing = getRoutingMethod(
                    hospital.routingMethod
                  );

                  const availability = getAvailabilityInfo(hospital);

                  const matchCategory = getMatchCategory(hospital.score);

                  const insights = getRecommendationInsights(
                    hospital,
                    originalIndex
                  );

                  const isCurrentlyVerified =
                    hospital.availabilityConfidence ===
                    "VERIFIED_CURRENT";

                  const isSelected =
                    selectedForComparison.includes(hospital.hospitalId);

                  return (
                    <div
                      key={hospital.hospitalId}
                      className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-md"
                    >
                      {/* CARD HEADER */}

                      <div className="flex flex-wrap items-center justify-between gap-4 border-b bg-gray-50 p-5">
                        <div>
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                              Original Rank #{originalIndex + 1}
                            </span>

                            {originalIndex === 0 && (
                              <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800">
                                  Best Match
                              </span>
                            )}

                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${matchCategory.className}`}
                            >
                              {matchCategory.label}
                            </span>

                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${getSeverityColor(
                                hospital.severity
                              )}`}
                            >
                              {hospital.severity}
                            </span>
                          </div>

                          <h3 className="text-xl font-bold">
                            {hospital.hospitalName}
                          </h3>

                          <p className="mt-1 text-sm text-gray-500">
                             {hospital.address}, {hospital.city}
                          </p>
                        </div>

                        <div
                          className={`rounded-xl px-5 py-3 text-center ${getScoreColor(
                            hospital.score
                          )}`}
                        >
                          <p className="text-xs font-semibold">
                            Suitability Score
                          </p>
                          <p className="text-3xl font-bold">
                            {hospital.score}/100
                          </p>
                        </div>
                      </div>

                      <div className="space-y-6 p-5">

                        {/* COMPARISON */}

                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 hover:bg-blue-100">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() =>
                              toggleHospitalComparison(hospital.hospitalId)
                            }
                            className="h-5 w-5 accent-blue-600"
                          />
                          <span className="font-semibold text-blue-900">
                            {isSelected
                              ? " Selected for Comparison"
                              : " Compare this Hospital"}
                          </span>
                        </label>

                        {/* MATCH SUMMARY */}

                        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                          <h4 className="font-bold text-blue-900">
                             Recommendation Summary
                          </h4>
                          <p className="mt-2 text-sm text-blue-900">
                            {matchCategory.description}
                          </p>
                          <p className="mt-2 text-sm text-blue-900">
                            This score is calculated from recorded emergency
                            facilities, specialist capabilities, verified bed
                            information and estimated distance.
                          </p>
                        </div>

                        {/* INSIGHTS */}

                        <section className="overflow-hidden rounded-2xl border border-indigo-200 shadow-sm">
                          <div className="bg-indigo-50 p-5">
                            <h4 className="text-lg font-bold text-indigo-900">
                                Hospital Recommendation Insights
                            </h4>
                            <p className="mt-1 text-sm text-indigo-800">
                              Understand the recorded factors behind this hospital&apos;s score and ranking.
                            </p>
                          </div>

                          <div className="space-y-5 p-5">
                            <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                              <h5 className="font-bold text-green-900">
                                 Positive Factors
                              </h5>
                              <p className="mt-1 text-xs text-green-800">
                                Factors that contributed points to this hospital&apos;s score.
                              </p>

                              {insights.positiveFactors.length > 0 ? (
                                <div className="mt-3 space-y-3">
                                  {insights.positiveFactors.map((factor) => (
                                    <div
                                      key={factor.name}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3"
                                    >
                                      <span className="text-sm font-medium">
                                         {factor.name}
                                      </span>
                                      <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-800">
                                        +{factor.earned} / {factor.maximum}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-3 text-sm text-green-900">
                                  No positive scoring factors recorded.
                                </p>
                              )}
                            </div>

                            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                              <h5 className="font-bold text-red-900">
                                 Score Reduction Factors
                              </h5>
                              <p className="mt-1 text-xs text-red-800">
                                Available points that this hospital did not earn under the current scoring rules.
                              </p>

                              {insights.reductionFactors.length > 0 ? (
                                <div className="mt-3 space-y-3">
                                  {insights.reductionFactors.map((factor) => (
                                    <div
                                      key={factor.name}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3"
                                    >
                                      <span className="text-sm font-medium">
                                        {factor.name}
                                      </span>
                                      <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-bold text-red-800">
                                        -{factor.lost} points
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-3 text-sm text-red-900">
                                  No score reduction factors recorded.
                                </p>
                              )}
                            </div>

                            <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4">
                              <h5 className="font-bold text-yellow-900">
                                 Missing / Unverified Information
                              </h5>

                              {insights.missingInformation.length > 0 ? (
                                <ul className="mt-3 space-y-2">
                                  {insights.missingInformation.map(
                                    (information, i) => (
                                      <li
                                        key={i}
                                        className="rounded-lg bg-white p-3 text-sm text-yellow-900"
                                      >
                                          {information}
                                      </li>
                                    )
                                  )}
                                </ul>
                              ) : (
                                <p className="mt-3 text-sm text-yellow-900">
                                  No missing verification information identified by the current checks.
                                </p>
                              )}
                            </div>

                            <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
                              <h5 className="font-bold text-purple-900">
                                  Ranking Explanation
                              </h5>
                              <p className="mt-2 text-sm leading-6 text-purple-900">
                                {insights.rankingExplanation}
                              </p>
                              <p className="mt-2 text-xs leading-5 text-purple-800">
                                Ranking is based on the backend&apos;s rule-based
                                scoring and tie-breaking method. It does not
                                establish clinical suitability.
                              </p>
                            </div>

                            <p className="rounded-lg bg-gray-100 p-3 text-xs leading-5 text-gray-600">
                              These insights explain the prototype algorithm.
                              They are not medical advice, clinical assessments
                              or AI diagnosis.
                            </p>
                          </div>
                        </section>

                        {/* ROUTING */}

                        <div>
                          <h4 className="mb-3 font-bold">
                             Road Route Information
                          </h4>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                              <p className="text-sm text-gray-600">
                                Road Distance
                              </p>
                              <p className="mt-2 text-2xl font-bold text-blue-800">
                                {hospital.distanceKm.toFixed(2)} km
                              </p>
                            </div>

                            <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
                              <p className="text-sm text-gray-600">
                                Estimated Travel Duration
                              </p>
                              <p className="mt-2 text-2xl font-bold text-purple-800">
                                {hospital.estimatedTravelTimeMinutes != null &&
                                hospital.estimatedTravelTimeMinutes > 0
                                  ? `${hospital.estimatedTravelTimeMinutes} min`
                                  : "Unavailable"}
                              </p>
                            </div>

                            <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                              <p className="text-sm text-gray-600">
                                Routing Method
                              </p>
                              <span
                                className={`mt-3 inline-block rounded-full px-3 py-2 text-sm font-bold ${routing.className}`}
                              >
                                {routing.label}
                              </span>
                            </div>
                          </div>

                          <p className="mt-3 rounded-lg bg-yellow-50 p-3 text-xs leading-5 text-yellow-900">
                            Travel duration is an estimated routing calculation.
                            It does not include live traffic, road closures,
                            ambulance response time or emergency transport
                            conditions. It is not a live ambulance ETA.
                          </p>
                        </div>

                        {/* BED VERIFICATION */}

                        <div
                          className={`rounded-xl border p-5 ${availability.className}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h4 className="text-lg font-bold">
                                 Hospital Bed Verification
                              </h4>
                              <p className="mt-2 font-semibold">
                                {availability.icon} {availability.title}
                              </p>
                              <p className="mt-1 text-sm">
                                {availability.description}
                              </p>
                            </div>

                            <span
                              className={`rounded-full px-4 py-2 text-sm font-bold ${availability.badgeClass}`}
                            >
                              {hospital.availabilityConfidence ===
                              "VERIFIED_CURRENT"
                                ? "VERIFIED"
                                : hospital.availabilityConfidence === "STALE"
                                ? "EXPIRED"
                                : hospital.availabilityConfidence === "UNAVAILABLE"
                                ? "UNAVAILABLE"
                                : "PENDING"}
                            </span>
                          </div>

                          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="rounded-xl border border-white bg-white/80 p-4">
                              <p className="text-sm text-gray-600">
                                Verified General Beds
                              </p>
                              <p className="mt-2 text-3xl font-bold text-green-800">
                                {isCurrentlyVerified &&
                                hospital.verifiedAvailableBeds != null
                                  ? hospital.verifiedAvailableBeds
                                  : ""}
                              </p>
                            </div>

                            <div className="rounded-xl border border-white bg-white/80 p-4">
                              <p className="text-sm text-gray-600">
                                Verified ICU Beds
                              </p>
                              <p className="mt-2 text-3xl font-bold text-purple-800">
                                {isCurrentlyVerified &&
                                hospital.verifiedAvailableIcuBeds != null
                                  ? hospital.verifiedAvailableIcuBeds
                                  : ""}
                              </p>
                            </div>
                          </div>

                          <div className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                            <div>
                              <p className="font-semibold">Last Verified At</p>
                              <p className="mt-1">
                                {hospital.availabilityVerifiedAt
                                  ? new Date(
                                      hospital.availabilityVerifiedAt
                                    ).toLocaleString()
                                  : "Not yet verified"}
                              </p>
                            </div>

                            <div>
                              <p className="font-semibold">Verified By</p>
                              <p className="mt-1">
                                {hospital.availabilityVerifiedBy
                                  ? "Hospital Staff"
                                  : "Not available"}
                              </p>
                            </div>

                            <div>
                              <p className="font-semibold">Verification Age</p>
                              <p className="mt-1">
                                {hospital.verificationAgeMinutes != null
                                  ? `${hospital.verificationAgeMinutes.toFixed(1)} minutes`
                                  : "Unavailable"}
                              </p>
                            </div>

                            <div>
                              <p className="font-semibold">
                                Verification Validity
                              </p>
                              <p className="mt-1">
                                {hospital.verificationValidityMinutes ?? 30} minutes
                              </p>
                            </div>
                          </div>

                          <p className="mt-5 rounded-lg bg-white/70 p-3 text-xs leading-5">
                            Availability is staff-reported information.
                            It is not independently confirmed live.
                            Contact the hospital before travelling.
                          </p>
                        </div>

                        {/* BASIC INFORMATION */}

                        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                          <div className="rounded-xl bg-green-50 p-4">
                            <p className="text-sm text-gray-500">
                              Recorded General Beds
                            </p>
                            <p className="mt-2 text-xl font-bold text-green-800">
                              {hospital.verifiedAvailableBeds ?? "Not currently verified"}
                            </p>
                          </div>

                          <div className="rounded-xl bg-purple-50 p-4">
                            <p className="text-sm text-gray-500">
                              Recorded ICU Beds
                            </p>
                            <p className="mt-2 text-xl font-bold text-purple-800">
                              {hospital.verifiedAvailableIcuBeds ?? "Not currently verified"}
                            </p>
                          </div>

                          <div className="rounded-xl bg-orange-50 p-4">
                            <p className="text-sm text-gray-500">
                              Emergency Department
                            </p>
                            <p className="mt-2 font-bold text-orange-800">
                              {hospital.emergencyDepartment
                                ? "Recorded"
                                : "Not recorded"}
                            </p>
                          </div>
                        </div>

                        {/* EMERGENCY CAPABILITY */}

                        <div className="rounded-xl border p-4">
                          <h4 className="font-bold">
                            Emergency Care Capability
                          </h4>
                          <p className="mt-2 text-sm">
                            {hospital.emergencyCapable
                              ? " Emergency capability is recorded for this hospital."
                              : "  Emergency capability is not recorded for this hospital."}
                          </p>
                        </div>

                        {/* SPECIALIST CAPABILITIES */}

                        <div>
                          <h4 className="font-bold">
                            Specialist Capabilities
                          </h4>

                          <div className="mt-3 flex flex-wrap gap-2">
                            {Object.entries(hospital.capabilities).map(
                              ([name, available]) => (
                                <span
                                  key={name}
                                  className={`rounded-full px-3 py-2 text-xs font-semibold ${
                                    available
                                      ? "bg-green-100 text-green-800"
                                      : "bg-gray-100 text-gray-500"
                                  }`}
                                >
                                  {available ? "" : ""}{" "}
                                  {name.replace(/([A-Z])/g, " $1")}
                                </span>
                              )
                            )}
                          </div>

                          {hospital.matchedSpecialty && (
                            <p className="mt-3 text-sm">
                              Required Specialty:{" "}
                              <strong>{hospital.matchedSpecialty}</strong>
                              {"  "}
                              <span
                                className={
                                  hospital.specialistAvailable
                                    ? "font-semibold text-green-700"
                                    : "font-semibold text-orange-700"
                                }
                              >
                                {hospital.specialistAvailable
                                  ? "Capability recorded"
                                  : "Capability not recorded"}
                              </span>
                            </p>
                          )}
                        </div>

                        {/* SCORE BREAKDOWN */}

                        <div>
                          <h4 className="font-bold">
                            Suitability Score Breakdown
                          </h4>

                          <p className="mt-1 text-xs text-gray-500">
                            Maximum points are based on the backend matching weights for this emergency.
                          </p>

                          <div className="mt-4 space-y-4">
                            {getScoreItems(hospital).map((item) => {
                              const percentage =
                                item.max > 0
                                  ? Math.min(
                                      100,
                                      Math.max(
                                        0,
                                        (item.value / item.max) * 100
                                      )
                                    )
                                  : 0;

                              return (
                                <div key={item.name}>
                                  <div className="mb-1 flex justify-between text-sm">
                                    <span className="text-gray-600">
                                      {item.name}
                                    </span>
                                    <strong>
                                      {item.value}/{item.max}
                                    </strong>
                                  </div>

                                  <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                                    <div
                                      className="h-full rounded-full bg-blue-600"
                                      style={{ width: `${percentage}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* REASONS */}

                        <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                          <h4 className="font-bold text-green-900">
                             Why This Hospital Was Recommended
                          </h4>

                          {hospital.reasons.length > 0 ? (
                            <ul className="mt-3 space-y-2">
                              {hospital.reasons.map((reason, i) => (
                                <li
                                  key={i}
                                  className="text-sm text-green-900"
                                >
                                   {reason}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-2 text-sm text-green-900">
                              No additional explanation was provided.
                            </p>
                          )}
                        </div>

                        {/* WARNINGS */}

                        {hospital.warnings.length > 0 && (
                          <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
                            <h4 className="font-bold text-orange-900">
                                Important Warnings
                            </h4>
                            <ul className="mt-3 space-y-2">
                              {hospital.warnings.map((warning, i) => (
                                <li
                                  key={i}
                                  className="text-sm text-orange-900"
                                >
                                   {warning}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* MAP */}

                        <a
                          href={getMapLink(hospital)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block rounded-xl border border-blue-600 py-3 text-center font-semibold text-blue-700 hover:bg-blue-50"
                        >
                           View Hospital on Google Maps
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SAFETY DISCLAIMER */}

        <div className="mt-8 rounded-xl border border-yellow-300 bg-yellow-50 p-5">
          <h3 className="font-bold text-yellow-900">
            Important Safety Notice
          </h3>

          <p className="mt-2 text-sm leading-6 text-yellow-900">
            MediRoute hospital matching is an experimental,
            rule-based decision-support prototype. Match categories
            and scores are not medical assessments or guarantees
            of suitability.

            Hospital bed availability and specialist capabilities
            are staff-reported or simulated database records.
            Verification does not guarantee that a bed remains
            available or that the hospital will accept admission.

            Road distances and travel durations are estimates,
            not live traffic information or ambulance ETAs.

            In a life-threatening emergency in India, call 112.
            Do not delay emergency care while using this application.
          </p>
        </div>
      </div>
    </main>
  );
}


