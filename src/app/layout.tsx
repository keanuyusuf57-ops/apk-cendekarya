import type { Metadata, Viewport } from "next";
import { Lexend } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import { PendaftaranPWA } from "@/components/PendaftaranPWA";

const lexend = Lexend({
  subsets: ["latin"],
  variable: "--font-lexend",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Cendekarya",
  description:
    "Platform pembelajaran Cendekarya untuk siswa, guru, pengelola lembaga, dan administrator.",
  manifest: "/manifest.webmanifest",
  applicationName: "Cendekarya",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#4338ca",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className={`${lexend.variable} antialiased text-slate-900`}>
        <a href="#utama" className="skip-link">
          Lompat ke konten
        </a>
        {children}
        <PendaftaranPWA />
      </body>
    </html>
  );
}
