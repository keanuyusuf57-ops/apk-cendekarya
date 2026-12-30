"use client";

import { useEffect } from "react";

/** Mendaftarkan service worker agar materi & latihan tetap bisa dibuka tanpa internet. */
export function PendaftaranPWA() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    const daftar = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    };
    if (document.readyState === "complete") daftar();
    else window.addEventListener("load", daftar, { once: true });
  }, []);
  return null;
}
