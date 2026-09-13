import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Netrunner vs. AI",
  description: "Single-player Android: Netrunner (System Gateway) against a local heuristic bot.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions add attributes to <html> before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-ink text-[#e7e9ee] antialiased">{children}</body>
    </html>
  );
}
