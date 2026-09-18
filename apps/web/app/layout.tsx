import type { Metadata } from "next";
import { Chakra_Petch } from "next/font/google";
import "./globals.css";

/**
 * The home screen's display face (`HomeScreen`). Self-hosted by next/font, so
 * there's no Google Fonts request at runtime and the static export keeps
 * working offline. Only the main menu uses it; the table stays on the system
 * stack, where it's been tuned against the card art.
 */
const display = Chakra_Petch({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Netrunner vs. AI",
  description: "Single-player Android: Netrunner (System Gateway) against a local heuristic bot.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions add attributes to <html> before React hydrates.
    <html lang="en" suppressHydrationWarning className={display.variable}>
      <body className="min-h-screen bg-ink text-fg antialiased">{children}</body>
    </html>
  );
}
