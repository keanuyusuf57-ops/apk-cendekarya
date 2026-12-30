"use client";

import { sekarangMs } from "@/lib/waktu";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Gagal, Info, Judul, Kosong, Memuat } from "@/components/ui";
import { bacaPaket, hapusPaket, simpanPaket, type Paket, type PaketLatihan } from "@/lib/offline";

type Materi = {
  id: string;
  title: string;
  subject: string;
  jenjang: string;
  topic: string;
  content: string;
  hints: string[];
};

export default function HalamanBelajar() {
  const [online, setOnline] = useState(true);
  const [materi, setMateri] = useState<Materi[]>([]);
  const [latihan, setLatihan] = useState<PaketLatihan[]>([]);
  const [paket, setPaket] = useState<Paket | null>(null);
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [mengunduh, setMengunduh] = useState(false);
  const [jawaban, setJawaban] = useState<Record<string, { pilih: number; benar: boolean; menunggu?: boolean }>>({});
  const [pembahasan, setPembahasan] = useState<Record<string, string>>({});

  useEffect(() => {
    queueMicrotask(() => setOnline(navigator.onLine));
    const p = bacaPaket();
    queueMicrotask(() => void setPaket(p));
    const muat = async () => {
      setMemuat(true);
      try {
        const d = await api("/api/latihan");
        const soal = (d.daftar ?? []) as PaketLatihan[];
        setLatihan(soal);
        const m = await api("/api/materi");
        setMateri((m.daftar ?? []) as Materi[]);
      } catch (err) {
        setGagal(
          navigator.onLine
            ? err instanceof Error
              ? err.message
              : "Gagal memuat."
            : "Tanpa internet. Materi dan latihan yang sudah diunduh tetap bisa dibuka.",
        );
      } finally {
        setMemuat(false);
      }
    };
    void muat();
    const turun = () => setOnline(false);
    const naik = () => setOnline(true);
    window.addEventListener("offline", turun);
    window.addEventListener("online", naik);
    return () => {
      window.removeEventListener("offline", turun);
      window.removeEventListener("online", naik);
    };
  }, []);

  const unduh = async () => {
    setMengunduh(true);
    setGagal("");
    try {
      const d = await api("/api/materi?unduh=1");
      const paketBaru: Paket = {
        diunduhPada: String(d.diunduhPada),
        materi: (d.materi ?? []) as Paket["materi"],
        latihan: (d.latihan ?? []) as PaketLatihan[],
      };
      simpanPaket(paketBaru);
      setPaket(paketBaru);
      setPesan("Paket pelajaran tersimpan di perangkat ini. Bisa dibuka tanpa internet.");
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengunduh paket.");
    } finally {
      setMengunduh(false);
    }
  };

  const daftarMateri: Materi[] = online && materi.length ? materi : (paket?.materi ?? []) as Materi[];
  const daftarLatihan: PaketLatihan[] = online && latihan.length ? latihan : (paket?.latihan ?? []);

  const jawab = async (soal: PaketLatihan, pilih: number, teks = "") => {
    setGagal("");
    const clientId = `off-${soal.id}-${sekarangMs()}`;
    if (!online) {
      setJawaban((s) => ({ ...s, [soal.id]: { pilih, benar: false, menunggu: true } }));
      const { antreLatihan } = await import("@/lib/offline");
      antreLatihan({ clientId, questionId: soal.id, selectedIndex: pilih, jawaban: teks, topic: soal.topic, subject: soal.subject });
      setPesan("Jawaban tersimpan di perangkat dan akan disinkronkan saat tersambung.");
      return;
    }
    try {
      const d = await api("/api/latihan", {
        method: "POST",
        body: JSON.stringify({ questionId: soal.id, selectedIndex: pilih, jawaban: teks, clientId }),
      });
      setJawaban((s) => ({ ...s, [soal.id]: { pilih, benar: Boolean(d.benar) } }));
      setPembahasan((s) => ({ ...s, [soal.id]: String(d.pembahasan ?? "") }));
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengirim jawaban.");
    }
  };

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Card className="bg-emerald-50 text-sm text-emerald-900">{pesan}</Card> : null}

      <Card>
        <Judul sub="Unduh sekali, lalu materi dan latihan tetap terbuka tanpa internet.">Belajar tanpa internet</Judul>
        {paket ? (
          <p className="text-xs text-emerald-800">
            Paket tersimpan di perangkat ({paket.materi.length} materi, {paket.latihan.length} latihan), diunduh{" "}
            {new Date(paket.diunduhPada).toLocaleString("id-ID")}.
          </p>
        ) : (
          <Info>
            Belum ada paket diunduh. Tanpa internet, materi dan latihan belum terbuka. Tanya bebas ke tutor membutuhkan
            internet.
          </Info>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => void unduh()} disabled={mengunduh || !online}>
            {mengunduh ? "Mengunduh..." : paket ? "Perbarui paket" : "Unduh paket pelajaran"}
          </Button>
          {paket ? (
            <Button
              variant="halus"
              onClick={() => {
                hapusPaket();
                setPaket(null);
                setPesan("Paket dihapus dari perangkat.");
              }}
            >
              Hapus paket
            </Button>
          ) : null}
          {!online ? <Badge warna="kuning">Tanpa internet</Badge> : null}
        </div>
      </Card>

      <Card>
        <Judul>Materi</Judul>
        {!daftarMateri.length && !memuat ? <Kosong pesan="Belum ada materi. Unduh paket atau minta guru menambahkan materi." /> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {daftarMateri.map((m) => (
            <Link key={m.id} href={`/siswa/belajar/${m.id}`} className="rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
              <p className="text-sm font-bold">{m.title}</p>
              <p className="text-xs text-slate-600">
                {m.subject} · {m.topic}
              </p>
            </Link>
          ))}
        </div>
        {memuat ? <Memuat /> : null}
      </Card>

      <Card>
        <Judul sub="Pilih jawaban, lalu pembahasan dibuka setelah kamu mencoba.">Latihan</Judul>
        {!daftarLatihan.length && !memuat ? <Kosong pesan="Belum ada latihan tersedia." /> : null}
        <div className="grid gap-3">
          {daftarLatihan.slice(0, 12).map((soal, i) => {
            const hasil = jawaban[soal.id];
            return (
              <div key={soal.id} className="rounded-xl border border-slate-200 p-3">
                <p className="text-sm font-semibold">
                  {i + 1}. {soal.stem}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {soal.subject} · {soal.topic}{" "}
                  <Badge warna="kuning">belum diperiksa guru</Badge>
                </p>
                {soal.hints?.length ? (
                  <details className="mt-2 text-xs text-indigo-900">
                    <summary className="cursor-pointer font-semibold">Petunjuk bertahap</summary>
                    <ol className="mt-1 list-decimal pl-4">
                      {soal.hints.map((h, hi) => (
                        <li key={hi}>{h}</li>
                      ))}
                    </ol>
                  </details>
                ) : null}
                <div className="mt-2 grid gap-2">
                  {soal.options?.length === 0 ? (
                    <form
                      className="flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const teks = String(new FormData(e.currentTarget).get("jawaban") ?? "").trim();
                        if (teks) void jawab(soal, -1, teks);
                      }}
                    >
                      <input name="jawaban" aria-label="Jawabanmu" placeholder="Tulis jawabanmu" autoComplete="off" maxLength={300} readOnly={Boolean(hasil)} className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 text-base" />
                      <Button type="submit" disabled={Boolean(hasil)}>Periksa</Button>
                    </form>
                  ) : null}
                  {(soal.options ?? []).map((op, oi) => {
                    const dipilih = hasil?.pilih === oi;
                    const benar = dipilih && (hasil?.benar || hasil?.menunggu);
                    return (
                      <button
                        key={oi}
                        onClick={() => void jawab(soal, oi)}
                        disabled={Boolean(hasil)}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm ${
                          dipilih
                            ? benar
                              ? "border-emerald-500 bg-emerald-50"
                              : "border-rose-400 bg-rose-50"
                            : "border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        {op}
                      </button>
                    );
                  })}
                </div>
                {hasil?.menunggu ? <p className="mt-2 text-xs">Jawaban disimpan. Dinilai dan dibahas setelah tersambung.</p> : hasil ? (
                  <p className={`mt-2 text-xs ${hasil.benar ? "text-emerald-800" : "text-rose-800"}`}>
                    {hasil.benar ? "Benar." : "Belum tepat."} Pembahasan: {pembahasan[soal.id]}
                  </p>
                ) : null}
                {!online ? <p className="mt-1 text-[11px] text-amber-800">Tanpa internet: dinilai setelah tersambung.</p> : null}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
