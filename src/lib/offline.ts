"use client";

/**
 * Penyimpanan lokal untuk mode offline (tanpa internet).
 * - Paket pelajaran (materi + latihan) diunduh sekali, lalu dibuka tanpa internet.
 * - Jawaban latihan & ujian, dan catatan deteksi keluar layar, ditahan di antrean lalu disinkronkan.
 * Kunci jawaban latihan ikut diunduh karena ini LATIHAN (bukan ujian) dan perlu diperiksa offline;
 * kunci jawaban UJIAN tidak pernah disimpan di perangkat.
 */

const KUNCI_PAKET = "cendekarya.paket";
const KUNCI_ANTRE_LATIHAN = "cendekarya.antre.latihan";
const KUNCI_ANTRE_UJIAN = "cendekarya.antre.ujian";
const KUNCI_ANTRE_ACARA = "cendekarya.antre.acara";

export type PaketLatihan = {
  id: string;
  subject: string;
  jenjang: string;
  topic: string;
  stem: string;
  options: string[];
  hints: string[];
  solution: string;
};

export type Paket = { diunduhPada: string; materi: PaketMateri[]; latihan: PaketLatihan[] };
export type PaketMateri = {
  id: string;
  title: string;
  subject: string;
  jenjang: string;
  topic: string;
  content: string;
  hints: string[];
  solution: string;
};

function baca<T>(kunci: string, awal: T): T {
  if (typeof window === "undefined") return awal;
  try {
    const raw = window.localStorage.getItem(kunci);
    return raw ? (JSON.parse(raw) as T) : awal;
  } catch {
    return awal;
  }
}

function tulis(kunci: string, nilai: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(kunci, JSON.stringify(nilai));
  } catch {
    /* kuota penuh: abaikan */
  }
}

export function bacaPaket(): Paket | null {
  return baca<Paket | null>(KUNCI_PAKET, null);
}

export function simpanPaket(paket: Paket) {
  tulis(KUNCI_PAKET, paket);
}

export function hapusPaket() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KUNCI_PAKET);
}

export function antreLatihan(item: Record<string, unknown>) {
  const antre = baca<Record<string, unknown>[]>(KUNCI_ANTRE_LATIHAN, []);
  antre.push(item);
  tulis(KUNCI_ANTRE_LATIHAN, antre);
}

export function antreJawabanUjian(attemptId: string, jawaban: Record<string, number | string>) {
  const antre = baca<Record<string, unknown>[]>(KUNCI_ANTRE_UJIAN, []);
  const sudah = antre.findIndex((a) => a.attemptId === attemptId);
  const entri = { attemptId, jawaban, pada: new Date().toISOString() };
  if (sudah >= 0) antre[sudah] = entri;
  else antre.push(entri);
  tulis(KUNCI_ANTRE_UJIAN, antre);
}

export function antreAcara(item: Record<string, unknown>) {
  const antre = baca<Record<string, unknown>[]>(KUNCI_ANTRE_ACARA, []);
  antre.push(item);
  tulis(KUNCI_ANTRE_ACARA, antre);
}

export function jumlahAntrean(): number {
  const l = baca<Record<string, unknown>[]>(KUNCI_ANTRE_LATIHAN, []).length;
  const u = baca<Record<string, unknown>[]>(KUNCI_ANTRE_UJIAN, []).length;
  const a = baca<Record<string, unknown>[]>(KUNCI_ANTRE_ACARA, []).length;
  return l + u + a;
}

export function progresLokal() {
  const logs = baca<{ topic: string; subject: string; isCorrect: boolean }[]>(KUNCI_ANTRE_LATIHAN, []);
  const total = logs.filter((l) => typeof l.isCorrect === "boolean").length; // yang belum dinilai tidak dihitung
  const benar = logs.filter((l) => l.isCorrect).length;
  return { total, benar, persen: total ? Math.round((benar / total) * 100) : 0 };
}

function hapusSnapshot(kunci: string, terkirim: Record<string, unknown>[]) {
  if (typeof window === "undefined" || terkirim.length === 0) return;
  const sudahTerkirim = new Set(terkirim.map((item) => JSON.stringify(item)));
  const sisa = baca<Record<string, unknown>[]>(kunci, []).filter((item) => !sudahTerkirim.has(JSON.stringify(item)));
  if (sisa.length === 0) window.localStorage.removeItem(kunci);
  else tulis(kunci, sisa);
}

export async function sinkronkan(): Promise<Record<string, unknown> | null> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return null;
  const latihan = baca<Record<string, unknown>[]>(KUNCI_ANTRE_LATIHAN, []);
  const ujian = baca<Record<string, unknown>[]>(KUNCI_ANTRE_UJIAN, []);
  const acara = baca<Record<string, unknown>[]>(KUNCI_ANTRE_ACARA, []);
  if (!latihan.length && !ujian.length && !acara.length) return null;
  const res = await fetch("/api/sinkron", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ latihan, ujian, acara }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as Record<string, unknown>;
  // Hapus hanya item yang ikut terkirim pada batch ini agar antrean baru selama fetch tidak hilang.
  hapusSnapshot(KUNCI_ANTRE_LATIHAN, latihan);
  hapusSnapshot(KUNCI_ANTRE_UJIAN, ujian);
  hapusSnapshot(KUNCI_ANTRE_ACARA, acara);
  return data;
}
