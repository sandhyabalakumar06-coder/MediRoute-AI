import type { Metadata } from "next";
import "./globals.css";
import ServiceWorkerRegister from "./ServiceWorkerRegister";

export const metadata: Metadata = {
title: "MediRoute AI",
description: "Intelligent Emergency Response & Hospital Coordination System",
};

export default function RootLayout({
children,
}: Readonly<{
children: React.ReactNode;
}>) {
return (
<html lang="en">
<body className="antialiased">
<ServiceWorkerRegister />
{children}
</body>
</html>
);
}