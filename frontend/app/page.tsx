"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
const [language, setLanguage] = useState("EN");
const router = useRouter();

return (
<main className="min-h-screen bg-slate-50 text-slate-800">

  {/* Navigation */}
  <nav className="flex items-center justify-between bg-white px-6 py-5 shadow-sm md:px-12">

    <div
      onClick={() => router.push("/")}
      className="cursor-pointer"
    >
      <h1 className="text-2xl font-bold text-blue-700">
        MediRoute<span className="text-red-500"> AI</span>
      </h1>

      <p className="text-xs text-gray-500">
        Emergency Healthcare Assistance
      </p>
    </div>

    <div className="hidden items-center gap-8 md:flex">
      <a href="#" className="hover:text-blue-600">Home</a>
      <a href="#services" className="hover:text-blue-600">Services</a>
      <a href="#about" className="hover:text-blue-600">About</a>
    </div>

    <div className="flex items-center gap-3">

      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className="rounded-lg border p-2 text-sm"
      >
        <option value="EN">English</option>
        <option value="TA">தமிழ்</option>
      </select>

      <button
        onClick={() => router.push("/login")}
        className="rounded-lg bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
      >
        Login
      </button>

    </div>

  </nav>

  {/* Hero Section */}
  <section className="px-6 py-16 md:px-16 md:py-24">

    <div className="mx-auto grid max-w-7xl items-center gap-12 md:grid-cols-2">

      <div>

        <p className="mb-4 inline-block rounded-full bg-blue-100 px-4 py-2 text-sm font-semibold text-blue-700">
          Intelligent Emergency Assistance
        </p>

        <h2 className="text-4xl font-bold leading-tight md:text-6xl">
          Emergency Care,
          <span className="text-blue-700"> One Step </span>
          Closer.
        </h2>

        <p className="mt-6 max-w-lg text-lg leading-8 text-gray-600">
          Get emergency assistance, find nearby hospitals and
          coordinate ambulance services through one simple platform.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">

          <button
            onClick={() => router.push("/emergency")}
            className="rounded-xl bg-red-600 px-7 py-4 font-bold text-white shadow-lg hover:bg-red-700"
          >
            🚨 Emergency SOS
          </button>

          <button
            onClick={() => router.push("/find-hospital")}
            className="rounded-xl border border-blue-700 px-7 py-4 font-semibold text-blue-700 hover:bg-blue-50"
          >
            Find a Hospital →
          </button>

        </div>

        <p className="mt-5 text-sm text-gray-500">
          Emergency assistance made simpler for everyone.
        </p>

      </div>

      {/* Illustration */}
      <div className="flex justify-center">

        <div className="flex h-72 w-72 items-center justify-center rounded-full bg-blue-100 md:h-96 md:w-96">

          <div className="text-center">

            <div className="text-8xl md:text-9xl">
              🚑
            </div>

            <p className="mt-5 text-xl font-bold text-blue-800">
              MediRoute AI
            </p>

            <p className="mt-2 text-sm text-gray-500">
              Care • Connect • Respond
            </p>

          </div>

        </div>

      </div>

    </div>

  </section>

  {/* Services */}
  <section id="services" className="bg-white px-6 py-16 md:px-16">

    <div className="mx-auto max-w-7xl">

      <div className="text-center">

        <h2 className="text-3xl font-bold">
          How Can We Help You?
        </h2>

        <p className="mt-3 text-gray-500">
          Everything you need during an emergency, in one place.
        </p>

      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">

        {[
          {
            icon: "🚑",
            title: "Request Ambulance",
            description: "Request emergency ambulance assistance.",
            path: "/emergency",
          },
          {
            icon: "🏥",
            title: "Find Hospitals",
            description: "Discover nearby hospitals and facilities.",
            path: "/find-hospital",
          },
          {
            icon: "🤖",
            title: "AI Assistant",
            description: "Get simple emergency health guidance.",
            path: "/dashboard",
          },
          {
            icon: "📍",
            title: "Live Tracking",
            description: "Track your ambulance location and arrival.",
            path: "/ambulances",
          },
        ].map((service, index) => (

          <button
            key={index}
            onClick={() => router.push(service.path)}
            className="rounded-2xl border border-gray-100 bg-slate-50 p-7 text-center transition hover:-translate-y-1 hover:shadow-lg"
          >

            <div className="text-5xl">
              {service.icon}
            </div>

            <h3 className="mt-5 text-lg font-bold">
              {service.title}
            </h3>

            <p className="mt-3 text-sm leading-6 text-gray-500">
              {service.description}
            </p>

          </button>

        ))}

      </div>

    </div>

  </section>

  {/* About */}
  <section id="about" className="px-6 py-16 md:px-16">

    <div className="mx-auto max-w-4xl text-center">

      <h2 className="text-3xl font-bold">
        Healthcare Coordination Made Simple
      </h2>

      <p className="mt-5 leading-8 text-gray-600">
        MediRoute AI connects patients, hospitals and ambulance
        services through an intelligent emergency coordination
        platform. Our goal is to make emergency assistance easier,
        faster and more accessible.
      </p>

    </div>

  </section>

  {/* Footer */}
  <footer className="bg-slate-900 px-6 py-8 text-center text-white">

    <h2 className="text-xl font-bold">
      MediRoute AI
    </h2>

    <p className="mt-2 text-sm text-gray-400">
      Intelligent Emergency Response & Hospital Coordination System
    </p>

    <p className="mt-5 text-xs text-gray-500">
      © 2026 MediRoute AI. All rights reserved.
    </p>

  </footer>

</main>

);
}