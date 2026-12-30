"use client";

import { Gangguan } from "@/components/Gangguan";
import "./globals.css";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="id">
      <body>
        <Gangguan coba={reset} />
      </body>
    </html>
  );
}
