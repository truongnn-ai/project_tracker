import type { Metadata } from "next";
import "./globals.css";
import { startJobs } from "@/lib/jobs";

export const metadata: Metadata = {
  title: "Project Tracker",
  description: "Linear-lite project management",
};

if (typeof window === "undefined") {
  startJobs().catch(console.error);
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900">{children}</body>
    </html>
  );
}
