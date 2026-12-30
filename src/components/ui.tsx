"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Button({
  children,
  variant = "utama",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "utama" | "kedua" | "bahaya" | "halus" }) {
  const base =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition active:scale-[0.99] disabled:opacity-50";
  const style = {
    utama: "bg-indigo-700 text-white hover:bg-indigo-800",
    kedua: "bg-white text-indigo-800 border border-indigo-300 hover:bg-indigo-50",
    bahaya: "bg-rose-700 text-white hover:bg-rose-800",
    halus: "bg-slate-100 text-slate-800 hover:bg-slate-200",
  }[variant];
  return (
    <button className={`${base} ${style} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`card p-4 shadow-sm ${className}`}>{children}</section>;
}

export function Judul({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-base font-bold leading-tight">{children}</h2>
      {sub ? <p className="mt-1 text-xs text-slate-600">{sub}</p> : null}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 min-h-11" {...props} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2" rows={4} {...props} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 min-h-11" {...props} />;
}

export function Badge({ children, warna = "abu" }: { children: ReactNode; warna?: "abu" | "hijau" | "kuning" | "merah" | "indigo" }) {
  const warnaMap = {
    abu: "bg-slate-100 text-slate-700",
    hijau: "bg-emerald-100 text-emerald-800",
    kuning: "bg-amber-100 text-amber-900",
    merah: "bg-rose-100 text-rose-800",
    indigo: "bg-indigo-100 text-indigo-800",
  }[warna];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${warnaMap}`}>{children}</span>;
}

export function Kosong({ pesan, aksi }: { pesan: string; aksi?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-600">
      <p>{pesan}</p>
      {aksi ? <div className="mt-3">{aksi}</div> : null}
    </div>
  );
}

export function Memuat({ teks = "Memuat..." }: { teks?: string }) {
  return (
    <div className="flex items-center gap-2 p-3 text-sm text-slate-600" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      {teks}
    </div>
  );
}

export function Gagal({ pesan }: { pesan: string }) {
  return (
    <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 goyang" role="alert">
      {pesan}
    </div>
  );
}

export function Info({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">{children}</div>;
}

export function Konfirmasi({
  terbuka,
  judul,
  pesan,
  teksKonfirmasi,
  onBatal,
  onYa,
  memproses,
}: {
  terbuka: boolean;
  judul: string;
  pesan: string;
  teksKonfirmasi?: string;
  onBatal: () => void;
  onYa: (teks: string) => void;
  memproses?: boolean;
}) {
  if (!terbuka) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center">
      <div className="w-full max-w-sm rounded-2xl bg-white p-4">
        <h3 className="text-base font-bold">{judul}</h3>
        <p className="mt-2 text-sm text-slate-700">{pesan}</p>
        {teksKonfirmasi ? (
          <input
            id="konfirmasi-teks"
            className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2"
            placeholder={`Ketik ${teksKonfirmasi}`}
            onChange={(e) => (e.currentTarget.dataset.teks = e.currentTarget.value)}
          />
        ) : null}
        <div className="mt-4 flex gap-2">
          <Button variant="halus" onClick={onBatal}>
            Batal
          </Button>
          <Button
            variant="bahaya"
            disabled={memproses}
            onClick={() => {
              const el = teksKonfirmasi ? (document.getElementById("konfirmasi-teks") as HTMLInputElement | null) : null;
              onYa(el ? el.value : teksKonfirmasi ?? "");
            }}
          >
            {memproses ? "Memproses..." : "Ya, lanjutkan"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export async function api(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error((data.error as string) ?? "Terjadi kesalahan.");
  return data;
}
