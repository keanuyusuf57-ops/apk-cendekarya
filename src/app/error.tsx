"use client";

import { Gangguan } from "@/components/Gangguan";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <Gangguan coba={reset} />;
}
