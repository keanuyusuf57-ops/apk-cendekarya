"use client";

import { useEffect, useRef, useState } from "react";
import { api, Badge, Button, Card, Gagal, Info } from "@/components/ui";

type Pesan = { role: "siswa" | "tutor"; content: string; blocked?: boolean };

/**
 * Tutor Pembimbing (Mode Bimbing).
 * Satu petunjuk per balasan, lalu tutor menunggu jawaban siswa.
 * Selama ujian, server memblokir tutor (lihat /api/tutor).
 */
export function Tutor({
  materialId,
  questionId,
  subject,
}: {
  materialId?: string;
  questionId?: string;
  subject?: string;
}) {
  const [pesan, setPesan] = useState<Pesan[]>([]);
  const [teks, setTeks] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [gagal, setGagal] = useState("");
  const [proses, setProses] = useState(false);
  const [mode, setMode] = useState<"model" | "demo">("demo");
  const [tahap, setTahap] = useState(0);
  const [sisaKuota, setSisaKuota] = useState<number | null>(null);
  const [terjaga, setTerjaga] = useState("");
  const [pembahasan, setPembahasan] = useState("");
  const [serupa, setSerupa] = useState<{ stem: string; options: string[] } | null>(null);
  const [diblokirUjian, setDiblokirUjian] = useState("");
  const kotak = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let aktif = true;
    api("/api/tutor")
      .then((d) => {
        if (aktif && (d.mode === "model" || d.mode === "demo")) setMode(d.mode);
      })
      .catch(() => undefined);
    return () => {
      aktif = false;
    };
  }, []);

  useEffect(() => {
    kotak.current?.scrollTo({ top: kotak.current.scrollHeight, behavior: "smooth" });
  }, [pesan]);

  const kirim = async () => {
    if (!teks.trim()) return;
    setProses(true);
    setGagal("");
    setTerjaga("");
    try {
      const d = await api("/api/tutor", {
        method: "POST",
        body: JSON.stringify({ sessionId, materialId, questionId, subject, message: teks }),
      });
      if (d.diblokir) {
        setDiblokirUjian(String(d.pesan));
        return;
      }
      setSessionId(String(d.sessionId ?? ""));
      setTahap(Number(d.tahap ?? 0));
      setMode((d.mode as "model" | "demo") ?? "demo");
      if (typeof d.sisaKuota === "number") setSisaKuota(d.sisaKuota);
      if (d.terjagaJawaban) setTerjaga("Penjaga Jawaban menahan balasan yang membocorkan jawaban akhir.");
      setPesan((p) => [
        ...p,
        { role: "siswa", content: teks },
        { role: "tutor", content: String(d.balasan ?? ""), blocked: Boolean(d.diblokirPenyaring) },
      ]);
      setTeks("");
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menghubungi tutor.");
    } finally {
      setProses(false);
    }
  };

  const bukaPembahasan = async () => {
    setGagal("");
    try {
      const d = await api("/api/tutor", {
        method: "PUT",
        body: JSON.stringify({ aksi: "pembahasan", sessionId }),
      });
      if (d.terkunci) setGagal(String(d.pesan));
      else setPembahasan(String(d.pembahasan ?? ""));
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal membuka pembahasan.");
    }
  };

  const mintaSerupa = async () => {
    setGagal("");
    try {
      const d = await api("/api/tutor", { method: "PUT", body: JSON.stringify({ aksi: "serupa", sessionId }) });
      if (d.terkunci) setGagal(String(d.pesan));
      else setSerupa((d.soalSerupa as { stem: string; options: string[] }) ?? null);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal membuat soal serupa.");
    }
  };

  const lapor = async () => {
    if (!sessionId) return;
    try {
      await api("/api/tutor", {
        method: "POST",
        body: JSON.stringify({ aksi: "lapor", sessionId, message: "Balasan tutor perlu diperiksa guru.", reason: "Balasan AI keliru" }),
      });
      setPesan((p) => [...p, { role: "tutor", content: "Laporan terkirim ke guru. Terima kasih." }]);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengirim laporan.");
    }
  };

  if (diblokirUjian) {
    return (
      <Card className="bg-rose-50">
        <p className="text-sm font-semibold text-rose-900">Tutor nonaktif</p>
        <p className="mt-1 text-sm text-rose-800">{diblokirUjian}</p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">Agen Mentor · Tutor Pembimbing</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge warna={mode === "model" ? "hijau" : "kuning"}>{mode === "model" ? "Mode Model asli" : "Mode Demo"}</Badge>
          <Badge warna="abu">Tahap {tahap + 1}/5</Badge>
          {sisaKuota !== null ? <Badge warna="indigo">Kuota {sisaKuota}/10</Badge> : null}
        </div>
      </div>
      <p className="mt-1 text-xs text-slate-600">
        Mode Bimbing: tutor memberi <strong>satu petunjuk</strong> per balasan, lalu menunggu jawabanmu. AI bisa keliru —
        gunakan tombol lapor bila balasannya keliru.
        {sisaKuota !== null ? ` Sisa balasan hari ini: ${sisaKuota}.` : ""}
      </p>
      <ol className="tangga" aria-label="Tahap bimbingan">
        {["Usaha", "Konsep", "Langkah", "Contoh", "Selesaikan"].map((n, i) => (
          <li key={n} aria-current={i === (sessionId ? tahap + 1 : 0) ? "step" : undefined}>{n}</li>
        ))}
      </ol>
      {terjaga ? <div className="mt-2"><Info>{terjaga}</Info></div> : null}
      {gagal ? <div className="mt-2"><Gagal pesan={gagal} /></div> : null}

      <div ref={kotak} className="mt-3 max-h-96 space-y-2.5 overflow-y-auto rounded-xl buku border border-slate-200 p-3.5">
        {!pesan.length ? (
          <p className="text-xs text-slate-600">
            Tulis apa yang sudah kamu coba, bagian mana yang belum paham. Contoh: &quot;Saya sudah mengurangkan 3/4 -
            1/4 tapi hasilnya 2/4, lalu bagaimana?&quot;
          </p>
        ) : null}
        {pesan.map((p, i) => (
          <div key={i} className={`flex ${p.role === "siswa" ? "justify-end" : "justify-start"}`}>
            <div
              className={`tutor-bubble max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                p.role === "siswa" ? "bg-indigo-700 text-white" : p.blocked ? "bg-amber-100 text-amber-900" : "bg-white border border-slate-200"
              }`}
            >
              {p.content}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-2 grid gap-2">
        <textarea
          rows={3}
          value={teks}
          onChange={(e) => setTeks(e.target.value)}
          placeholder="Tulis usahamu atau pertanyaanmu..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2"
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void kirim()} disabled={proses || !teks.trim()}>
            {proses ? "Menunggu tutor..." : "Kirim"}
          </Button>
          <Button variant="kedua" onClick={() => void bukaPembahasan()} disabled={!sessionId}>
            Buka pembahasan
          </Button>
          <Button variant="kedua" onClick={() => void mintaSerupa()} disabled={!sessionId}>
            Soal serupa
          </Button>
          <Button variant="halus" onClick={() => void lapor()} disabled={!sessionId}>
            Lapor balasan ini
          </Button>
        </div>
      </div>

      {pembahasan ? (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="font-semibold">Pembahasan</p>
          <p className="mt-1 whitespace-pre-wrap">{pembahasan}</p>
        </div>
      ) : null}
      {serupa ? (
        <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
          <p className="font-semibold">Soal serupa</p>
          <p className="mt-1">{serupa.stem}</p>
        </div>
      ) : null}
    </Card>
  );
}
