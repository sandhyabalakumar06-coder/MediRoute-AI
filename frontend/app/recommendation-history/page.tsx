"use client";

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { jsPDF } from "jspdf";
import API_URL from "../lib/api";

interface HistoryItem {
id: string;
hospitalId: string;
hospitalName: string;
address: string;
city: string;
rank: number;
score: number;
distanceKm: number | null;
availableBeds: number | null;
availableIcuBeds: number | null;
availabilityStatus: string;
verifiedAt: string | null;
recordedAt: string;
}

interface HistoryResponse {
success: boolean;
emergency: {
id: string;
severity: string | null;
symptoms: string | null;
createdAt: string;
};
totalSnapshots: number;
history: HistoryItem[];
note: string;
}

interface HospitalAnalytics {
id: string;
name: string;
records: HistoryItem[];
firstScore: number;
latestScore: number;
averageScore: number;
firstRank: number;
latestRank: number;
}

const chartColors = [
"#2563eb",
"#16a34a",
"#dc2626",
"#9333ea",
"#ea580c",
];

function ScoreHistoryChart({
hospitals,
}: {
hospitals: HospitalAnalytics[];
}) {
const width = 800;
const height = 340;
const padding = 55;

const x = (index: number, total: number) =>
padding +
(index / Math.max(total - 1, 1)) *
(width - padding * 2);

const y = (score: number) =>
height -
padding -
(score / 100) * (height - padding * 2);

if (hospitals.length === 0) {
return (
<p className="text-slate-500">
No score history available.
</p>
);
}

return (
<div className="mt-5 overflow-x-auto">
<svg
viewBox={`0 0 ${width} ${height}`}
className="w-full min-w-[650px]"
role="img"
aria-label="Hospital recommendation score history"
>
{[0, 20, 40, 60, 80, 100].map((value) => (
<g key={value}>
<line
x1={padding}
y1={y(value)}
x2={width - padding}
y2={y(value)}
stroke="#e2e8f0"
strokeDasharray="4 4"
/>

        <text
          x={padding - 12}
          y={y(value) + 4}
          textAnchor="end"
          fontSize="12"
          fill="#64748b"
        >
          {value}
        </text>
      </g>
    ))}

    {hospitals.map((hospital, hospitalIndex) => {
      const color =
        chartColors[hospitalIndex % chartColors.length];

      const points = hospital.records.map(
        (record, index) => ({
          x: x(index, hospital.records.length),
          y: y(record.score),
          score: record.score,
          date: record.recordedAt,
        })
      );

      return (
        <g key={hospital.id}>
          <polyline
            points={points
              .map((point) => `${point.x},${point.y}`)
              .join(" ")}
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((point, index) => (
            <circle
              key={`${hospital.id}-${index}`}
              cx={point.x}
              cy={point.y}
              r="4"
              fill={color}
            >
              <title>
                {hospital.name}: {point.score}/100 —{" "}
                {new Date(point.date).toLocaleString("en-IN")}
              </title>
            </circle>
          ))}
        </g>
      );
    })}

    <text
      x={width / 2}
      y={height - 8}
      textAnchor="middle"
      fontSize="12"
      fill="#64748b"
    >
      Older Records → Latest Records
    </text>

    <text
      x="15"
      y={height / 2}
      transform={`rotate(-90 15 ${height / 2})`}
      textAnchor="middle"
      fontSize="12"
      fill="#64748b"
    >
      Match Score
    </text>
  </svg>

  <div className="mt-4 flex flex-wrap gap-4">
    {hospitals.map((hospital, index) => (
      <div
        key={hospital.id}
        className="flex items-center gap-2 text-sm text-slate-700"
      >
        <span
          className="h-3 w-3 rounded-full"
          style={{
            backgroundColor:
              chartColors[index % chartColors.length],
          }}
        />
        {hospital.name}
      </div>
    ))}
  </div>
</div>

);
}

function RankingMovementChart({
hospitals,
}: {
hospitals: HospitalAnalytics[];
}) {
const width = 800;
const height = 300;
const padding = 65;

const maxRank = Math.max(
...hospitals.map((hospital) =>
Math.max(hospital.firstRank, hospital.latestRank)
),
1
);

const x = (rank: number) =>
padding +
((rank - 1) / Math.max(maxRank - 1, 1)) *
(width - padding * 2);

const rowHeight =
(height - padding) / Math.max(hospitals.length, 1);

if (hospitals.length === 0) {
return (
<p className="text-slate-500">
No ranking history available.
</p>
);
}

return (
<div className="mt-5 overflow-x-auto">
<svg
viewBox={`0 0 ${width} ${height}`}
className="w-full min-w-[650px]"
role="img"
aria-label="Hospital ranking movement chart"
>
{Array.from(
{ length: maxRank },
(_, index) => index + 1
).map((rank) => (
<g key={rank}>
<line
x1={x(rank)}
y1={padding - 25}
x2={x(rank)}
y2={height - 20}
stroke="#e2e8f0"
strokeDasharray="4 4"
/>

        <text
          x={x(rank)}
          y={padding - 32}
          textAnchor="middle"
          fontSize="12"
          fill="#64748b"
        >
          #{rank}
        </text>
      </g>
    ))}

    {hospitals.map((hospital, index) => {
      const centerY =
        padding + index * rowHeight + rowHeight / 2;

      const color =
        chartColors[index % chartColors.length];

      return (
        <g key={hospital.id}>
          <text
            x={padding - 12}
            y={centerY + 4}
            textAnchor="end"
            fontSize="11"
            fill="#334155"
          >
            {hospital.name.length > 18
              ? hospital.name.slice(0, 18) + "..."
              : hospital.name}
          </text>

          <line
            x1={x(hospital.firstRank)}
            y1={centerY}
            x2={x(hospital.latestRank)}
            y2={centerY}
            stroke={color}
            strokeWidth="4"
            strokeLinecap="round"
          />

          <circle
            cx={x(hospital.firstRank)}
            cy={centerY}
            r="7"
            fill="#94a3b8"
          >
            <title>
              {hospital.name}: First rank #{hospital.firstRank}
            </title>
          </circle>

          <circle
            cx={x(hospital.latestRank)}
            cy={centerY}
            r="7"
            fill={color}
          >
            <title>
              {hospital.name}: Latest rank #{hospital.latestRank}
            </title>
          </circle>
        </g>
      );
    })}

    <text
      x={width / 2}
      y={height - 5}
      textAnchor="middle"
      fontSize="12"
      fill="#64748b"
    >
      Hospital Ranking (First → Latest)
    </text>
  </svg>

  <div className="mt-3 flex flex-wrap gap-5 text-sm text-slate-600">
    <span className="flex items-center gap-2">
      <span className="h-3 w-3 rounded-full bg-slate-400" />
      First Recorded Rank
    </span>

    <span className="flex items-center gap-2">
      <span className="h-3 w-3 rounded-full bg-blue-600" />
      Latest Recorded Rank
    </span>
  </div>
</div>

);
}

function AvailabilityChart({
history,
}: {
history: HistoryItem[];
}) {
const statuses = [
{
name: "Verified Current",
key: "VERIFIED_CURRENT",
color: "#16a34a",
},
{
name: "Pending",
key: "PENDING",
color: "#eab308",
},
{
name: "Stale",
key: "STALE",
color: "#f97316",
},
{
name: "Unavailable",
key: "UNAVAILABLE",
color: "#dc2626",
},
];

const counts = statuses.map((status) => ({
...status,
count: history.filter(
(item) => item.availabilityStatus === status.key
).length,
}));

const maxCount = Math.max(
...counts.map((item) => item.count),
1
);

return (
<div className="mt-6 space-y-5">
{counts.map((item) => (
<div key={item.key}>
<div className="mb-2 flex justify-between gap-3 text-sm">
<span className="font-medium text-slate-700">
{item.name}
</span>

        <span className="font-semibold text-slate-900">
          {item.count} records
        </span>
      </div>

      <div className="h-4 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${(item.count / maxCount) * 100}%`,
            backgroundColor: item.color,
          }}
        />
      </div>
    </div>
  ))}

  <p className="text-xs text-slate-500">
    This chart counts historical recommendation records, not unique
    hospitals or their current live availability.
  </p>
</div>

);
}

export default function RecommendationHistoryPage() {
    
  const router = useRouter();

  const unauthorizedHandled = useRef(false);

  const handleUnauthorized = useCallback(() => {
    if (unauthorizedHandled.current) return;

    unauthorizedHandled.current = true;

    localStorage.removeItem("mediroute_token");
    localStorage.removeItem("mediroute_user");

    router.replace("/login");
  }, [router]);

  const [emergencyId, setEmergencyId] = useState("");
const lastLoadedUrlIdRef = useRef<string | null>(null);
const [data, setData] = useState<HistoryResponse | null>(null);
const [loading, setLoading] = useState(false);
const [error, setError] = useState("");

const loadHistory = useCallback(
async (id?: string) => {
const targetId = (id ?? emergencyId).trim();

  if (!targetId) {
    setError("Please enter an Emergency ID.");
    return;
  }
  const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

if (!uuidRegex.test(targetId)) {
  setError("Invalid Emergency ID format. Please enter a valid UUID.");
  return;
}
  const token = localStorage.getItem("mediroute_token");

  if (!token) {
  handleUnauthorized();
  return;
}

  setEmergencyId(targetId);
  setLoading(true);
  setError("");
  setData(null);

  try {
    const response = await fetch(
      `${API_URL}/hospital-matching/history/${encodeURIComponent(
        targetId
      )}`,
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
    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Unable to load recommendation history."
      );
    }

    setData(result as HistoryResponse);
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Something went wrong while loading history."
    );
  } finally {
    setLoading(false);
  }
},
[emergencyId, handleUnauthorized]

);

useEffect(() => {
  const params = new URLSearchParams(window.location.search);
  const urlEmergencyId = params.get("emergencyId");

  if (
    urlEmergencyId &&
    lastLoadedUrlIdRef.current !== urlEmergencyId
  ) {
    lastLoadedUrlIdRef.current = urlEmergencyId;
    setEmergencyId(urlEmergencyId);
    loadHistory(urlEmergencyId);
  }
}, [loadHistory]);

const history = useMemo(
() => data?.history ?? [],
[data]
);

const hospitalAnalytics = useMemo<HospitalAnalytics[]>(() => {
const grouped = new Map<string, HistoryItem[]>();

history.forEach((item) => {
  const existing = grouped.get(item.hospitalId) ?? [];
  existing.push(item);
  grouped.set(item.hospitalId, existing);
});

return Array.from(grouped.entries())
  .map(([id, records]) => {
    const sorted = [...records].sort(
      (a, b) =>
        new Date(a.recordedAt).getTime() -
        new Date(b.recordedAt).getTime()
    );

    const first = sorted[0];
    const latest = sorted[sorted.length - 1];

    const average =
      sorted.reduce((sum, item) => sum + item.score, 0) /
      sorted.length;

    return {
      id,
      name: latest.hospitalName,
      records: sorted,
      firstScore: first.score,
      latestScore: latest.score,
      averageScore: average,
      firstRank: first.rank,
      latestRank: latest.rank,
    };
  })
  .sort(
    (a, b) =>
      a.latestRank - b.latestRank ||
      b.latestScore - a.latestScore
  );

}, [history]);

const improvedCount = hospitalAnalytics.filter(
(item) => item.latestScore > item.firstScore
).length;

const decreasedCount = hospitalAnalytics.filter(
(item) => item.latestScore < item.firstScore
).length;

const unchangedCount = hospitalAnalytics.filter(
(item) => item.latestScore === item.firstScore
).length;

const bestHospital = [...hospitalAnalytics].sort(
(a, b) =>
b.latestScore - a.latestScore ||
a.latestRank - b.latestRank
)[0];

function getPreviousRecord(current: HistoryItem) {
const sameHospital = history
.filter((item) => item.hospitalId === current.hospitalId)
.sort(
(a, b) =>
new Date(b.recordedAt).getTime() -
new Date(a.recordedAt).getTime()
);

const currentIndex = sameHospital.findIndex(
  (item) => item.id === current.id
);

return currentIndex >= 0
  ? sameHospital[currentIndex + 1] ?? null
  : null;

}

function formatDate(value: string) {
return new Date(value).toLocaleString("en-IN", {
dateStyle: "medium",
timeStyle: "short",
});
}

function downloadPDF() {
if (!data) return;

const doc = new jsPDF();

let y = 20;

const addText = (text: string, size = 11) => {
  doc.setFontSize(size);

  const lines = doc.splitTextToSize(text, 180);

  if (y + lines.length * 7 > 275) {
    doc.addPage();
    y = 20;
  }

  doc.text(lines, 15, y);
  y += lines.length * 7 + 3;
};

doc.setFont("helvetica", "bold");
addText("MEDIROUTE AI", 20);

doc.setFont("helvetica", "normal");
addText("Hospital Recommendation History Report", 15);

y += 5;

addText(`Emergency ID: ${data.emergency.id}`);
addText(`Severity: ${data.emergency.severity || "N/A"}`);
addText(`Symptoms: ${data.emergency.symptoms || "N/A"}`);

y += 5;
doc.setFont("helvetica", "bold");
addText("HOSPITAL RECOMMENDATIONS", 14);
doc.setFont("helvetica", "normal");

hospitalAnalytics.forEach((hospital) => {
  addText(
    `${hospital.name} | Rank #${hospital.latestRank} | Score: ${hospital.latestScore}/100`
  );
});

y += 5;
doc.setFont("helvetica", "bold");
addText("RECOMMENDATION HISTORY", 14);
doc.setFont("helvetica", "normal");

history.forEach((item) => {
  addText(
    `${item.hospitalName} | Rank #${item.rank} | Score: ${item.score}/100`
  );
  addText(
    `General Beds: ${item.availableBeds ?? "Not verified"} | ICU Beds: ${item.availableIcuBeds ?? "Not verified"}`
  );
  addText(`Availability: ${item.availabilityStatus}`);
  addText(`Recorded: ${formatDate(item.recordedAt)}`);
});

y += 5;
doc.setFont("helvetica", "bold");
addText("IMPORTANT INFORMATION", 14);
doc.setFont("helvetica", "normal");

addText(data.note);

addText(
  "MediRoute AI is an experimental decision-support prototype. Scores are not clinical assessments. Hospital availability is staff-reported and may change."
);

doc.save("MediRoute-Recommendation-Report.pdf");

}

function scoreChange(current: HistoryItem) {
const previous = getPreviousRecord(current);
return previous ? current.score - previous.score : null;
}

function rankChange(current: HistoryItem) {
const previous = getPreviousRecord(current);
return previous ? previous.rank - current.rank : null;
}

return (
<main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-10">
<div className="mx-auto max-w-7xl">
<header className="mb-8">
<p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
MediRoute AI
</p>

      <h1 className="mt-2 text-3xl font-bold text-slate-900">
        Hospital Recommendation History
      </h1>

      <p className="mt-2 max-w-3xl text-slate-600">
        Track hospital recommendations, score changes, ranking
        improvements and availability history.
      </p>
    </header>

    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <label
        htmlFor="emergencyId"
        className="mb-2 block text-sm font-semibold text-slate-700"
      >
        Emergency ID
      </label>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id="emergencyId"
          value={emergencyId}
          onChange={(event) => setEmergencyId(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") loadHistory();
          }}
          placeholder="Enter Emergency ID"
          className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder-gray-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        />

        <button
          onClick={() => loadHistory()}
          disabled={loading}
          className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Loading..." : "View Recommendation History"}
        </button>
      </div>

      {loading && (
        <p className="mt-3 text-sm text-blue-600">
          Loading recommendation history...
        </p>
      )}

      {error && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>

    {data && (
      <>
        <div className="mt-6 flex justify-end">
          <button
            onClick={downloadPDF}
            className="rounded-xl bg-green-600 px-6 py-3 font-semibold text-white shadow transition hover:bg-green-700"
          >
            📄 Download PDF Report
          </button>
        </div>

        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Records</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {data.totalSnapshots}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Emergency Severity
            </p>
            <p className="mt-2 text-3xl font-bold text-orange-600">
              {data.emergency.severity || "N/A"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Hospitals Tracked
            </p>
            <p className="mt-2 text-3xl font-bold text-blue-600">
              {hospitalAnalytics.length}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">History Entries</p>
            <p className="mt-2 text-3xl font-bold text-green-600">
              {history.length}
            </p>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Recommendation Analytics Dashboard
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            An overview of hospital score and ranking changes across
            recorded recommendation history.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-green-50 p-4">
              <p className="text-sm text-green-700">
                Hospitals with Score Improvement
              </p>
              <p className="mt-2 text-3xl font-bold text-green-700">
                {improvedCount}
              </p>
            </div>

            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-sm text-red-700">
                Hospitals with Score Decrease
              </p>
              <p className="mt-2 text-3xl font-bold text-red-700">
                {decreasedCount}
              </p>
            </div>

            <div className="rounded-xl bg-slate-100 p-4">
              <p className="text-sm text-slate-700">
                Hospitals with No Net Change
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-800">
                {unchangedCount}
              </p>
            </div>
          </div>

          {bestHospital && (
            <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-5">
              <p className="text-sm font-semibold text-blue-700">
                Highest Current Recommendation Score
              </p>

              <h3 className="mt-2 text-xl font-bold text-slate-900">
                {bestHospital.name}
              </h3>

              <div className="mt-2 flex flex-wrap gap-4 text-sm text-slate-700">
                <span>
                  Score: <strong>{bestHospital.latestScore}/100</strong>
                </span>
                <span>
                  Current recorded rank:{" "}
                  <strong>#{bestHospital.latestRank}</strong>
                </span>
                <span>
                  Records:{" "}
                  <strong>{bestHospital.records.length}</strong>
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Hospital-wise Score History
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Each line represents a hospital. Hover over a point to
            view its score and recorded time.
          </p>

          <ScoreHistoryChart hospitals={hospitalAnalytics} />
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Hospital Ranking Movement
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Compare each hospital&apos;s first recorded rank with its
            latest recorded rank. A smaller rank number means a
            higher position.
          </p>

          <RankingMovementChart hospitals={hospitalAnalytics} />
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Availability Verification Summary
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Distribution of availability statuses across historical
            recommendation records.
          </p>

          <AvailabilityChart history={history} />
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Hospital Performance Comparison
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            First recorded score, latest score and average score
            for each hospital.
          </p>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="px-3 py-3">Hospital</th>
                  <th className="px-3 py-3">First Score</th>
                  <th className="px-3 py-3">Latest Score</th>
                  <th className="px-3 py-3">Average Score</th>
                  <th className="px-3 py-3">First Rank</th>
                  <th className="px-3 py-3">Latest Rank</th>
                </tr>
              </thead>

              <tbody>
                {hospitalAnalytics.map((hospital) => {
                  const difference =
                    hospital.latestScore - hospital.firstScore;

                  return (
                    <tr
                      key={hospital.id}
                      className="border-b border-slate-100"
                    >
                      <td className="px-3 py-4 font-semibold text-slate-800">
                        {hospital.name}
                      </td>

                      <td className="px-3 py-4">
                        {hospital.firstScore.toFixed(0)}
                      </td>

                      <td className="px-3 py-4 font-semibold">
                        <span
                          className={
                            difference > 0
                              ? "text-green-600"
                              : difference < 0
                                ? "text-red-600"
                                : "text-slate-700"
                          }
                        >
                          {hospital.latestScore.toFixed(0)}
                        </span>
                      </td>

                      <td className="px-3 py-4">
                        {hospital.averageScore.toFixed(1)}
                      </td>

                      <td className="px-3 py-4">
                        #{hospital.firstRank}
                      </td>

                      <td className="px-3 py-4">
                        #{hospital.latestRank}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Recommendation Timeline
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Individual hospital recommendation records, newest first.
          </p>

          <div className="mt-6 space-y-5">
            {history.map((item) => {
              const scoreDifference = scoreChange(item);
              const rankingDifference = rankChange(item);

              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-5 transition hover:border-blue-300"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
                          Rank #{item.rank}
                        </span>

                        <span className="text-xs text-slate-500">
                          {formatDate(item.recordedAt)}
                        </span>
                      </div>

                      <h3 className="mt-3 text-lg font-bold text-slate-900">
                        {item.hospitalName}
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        {item.address}, {item.city}
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-sm text-slate-500">
                        Current Match Score
                      </p>

                      <p className="mt-1 text-3xl font-bold text-blue-600">
                        {item.score.toFixed(0)}/100
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">
                        Score Change
                      </p>

                      <p className="mt-1 font-semibold">
                        {scoreDifference === null ? (
                          "No previous record"
                        ) : (
                          <span
                            className={
                              scoreDifference > 0
                                ? "text-green-600"
                                : scoreDifference < 0
                                  ? "text-red-600"
                                  : "text-slate-700"
                            }
                          >
                            {scoreDifference > 0 ? "+" : ""}
                            {scoreDifference.toFixed(0)} points
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">
                        Ranking Movement
                      </p>

                      <p className="mt-1 font-semibold">
                        {rankingDifference === null ? (
                          "No previous record"
                        ) : rankingDifference > 0 ? (
                          <span className="text-green-600">
                            Improved by {rankingDifference}
                          </span>
                        ) : rankingDifference < 0 ? (
                          <span className="text-red-600">
                            Dropped by {Math.abs(rankingDifference)}
                          </span>
                        ) : (
                          <span className="text-slate-700">
                            No change
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">
                        General Beds
                      </p>

                      <p className="mt-1 font-semibold text-slate-800">
                        {item.availableBeds ?? "Not verified"}
                      </p>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">
                        ICU Beds
                      </p>

                      <p className="mt-1 font-semibold text-slate-800">
                        {item.availableIcuBeds ?? "Not verified"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <span className="text-sm text-slate-500">
                      Availability Status:
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        item.availabilityStatus === "VERIFIED_CURRENT"
                          ? "bg-green-100 text-green-700"
                          : item.availabilityStatus === "STALE"
                            ? "bg-orange-100 text-orange-700"
                            : item.availabilityStatus === "UNAVAILABLE"
                              ? "bg-red-100 text-red-700"
                              : "bg-yellow-100 text-yellow-700"
                      }`}
                    >
                      {item.availabilityStatus.replaceAll("_", " ")}
                    </span>
                  </div>

                  {item.verifiedAt && (
                    <p className="mt-3 text-xs text-slate-500">
                      Availability last verified:{" "}
                      {formatDate(item.verifiedAt)}
                    </p>
                  )}
                </article>
              );
            })}
          </div>

          {history.length === 0 && (
            <p className="py-8 text-center text-slate-500">
              No recommendation history records found.
            </p>
          )}
        </section>

        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h3 className="font-bold text-amber-900">
            Important Information
          </h3>

          <p className="mt-2 text-sm leading-6 text-amber-800">
            {data.note}
          </p>

          <p className="mt-2 text-sm leading-6 text-amber-800">
            MediRoute AI is an experimental decision-support prototype.
            Recommendation scores are not clinical assessments.
            Hospital availability is staff-reported and may change
            after a record is created. This history does not guarantee
            current bed availability or hospital readiness.
          </p>
        </section>
      </>
    )}
  </div>
</main>

);
}
