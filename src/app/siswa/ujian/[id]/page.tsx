"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, Badge, Button, Card, Gagal, Info, Judul, Memuat } from "@/components/ui";
import { antreAcara, antreJawabanUjian, sinkronkan } from "@/lib/offline";

type Soal = { id: string; stem: string; options: string[] };
type Acara = { acara: { id: string; type: string; occurredAt: string; studentNote: string | null; detail: string } };

export default function HalamanUjian() {
  const params = useParams<{ id: string }>();
  const examId = params?.id ?? "";
  const [fase, setFase] = useState<"info" | "berlangsung" | "selesai">("info");
  const [attemptId, setAttemptId] = useState("");
  const [soal, setSoal] = useState<Soal[]>([]);
  const [jawaban, setJawaban] = useState<Record<string, number | string>>({});
  const [sisa, setSisa] = useState(0);
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [mengirim, setMengirim] = useState(false);
  const [hasil, setHasil] = useState<{ nilai: number; total: number; perSoal?: { questionId: string; topik: string; benar: boolean }[] } | null>(null);
  const [acara, setAcara] = useState<Acara[]>([]);
  const [penjelasan, setPenjelasan] = useState<Record<string, string>>({});
  const [online, setOnline] = useState(true);
  const simpanTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptRef = useRef("");
  const selesaiRef = useRef<() => void>(() => undefined);
  const jawabanRef = useRef<Record<string, number | string>>({});

  const catatAcara = useCallback(
    async (type: string, detail: string) => {
      const body = { aksi: "acara", attemptId: attemptRef.current, type, detail };
      if (!navigator.onLine) {
        antreAcara({ attemptId: attemptRef.current, type, detail, occurredAt: new Date().toISOString() });
        return;
      }
      try {
        await api("/api/ujian/ikuti", { method: "POST", body: JSON.stringify(body) });
      } catch {
        antreAcara({ attemptId: attemptRef.current, type, detail, occurredAt: new Date().toISOString() });
      }
    },
    [],
  );

  const muatStatus = useCallback(async () => {
    try {
      const d = await api(`/api/ujian/ikuti?percobaan=${attemptRef.current}`);
      const p = d.percobaan as {
        id: string;
        status: string;
        answers: Record<string, number | string>;
        score: number | null;
        total: number | null;
      };
      jawabanRef.current = p.answers ?? {};
      setJawaban(jawabanRef.current);
      setSoal((d.soal ?? []) as Soal[]);
      setSisa(Number(d.sisaDetik ?? 0));
      if (p.status === "selesai") {
        setFase("selesai");
        setHasil({ nilai: Number(p.score ?? 0), total: Number(p.total ?? 0) });
      }
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat status ujian.");
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => setOnline(navigator.onLine));
    const turun = () => setOnline(false);
    const naik = () => setOnline(true);
    window.addEventListener("offline", turun);
    window.addEventListener("online", naik);
    queueMicrotask(() => void setMemuat(false));
    return () => {
      window.removeEventListener("offline", turun);
      window.removeEventListener("online", naik);
    };
  }, [examId]);

  // deteksi pindah tab dan keluar layar penuh
  useEffect(() => {
    if (fase !== "berlangsung") return;
    const pindahTab = () => {
      if (document.visibilityState === "hidden") void catatAcara("pindah_tab", `waktu: ${new Date().toISOString()}`);
    };
    const fullscreen = () => {
      if (!document.fullscreenElement) {
        void catatAcara("keluar_fullscreen", `waktu: ${new Date().toISOString()}`);
        setPesan("Kamu keluar dari layar penuh. Ini dicatat sebagai bahan tinjauan guru, bukan vonis.");
      }
    };
    document.addEventListener("visibilitychange", pindahTab);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      document.removeEventListener("visibilitychange", pindahTab);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, [fase, catatAcara]);

  // timer berbasis waktu server
  useEffect(() => {
    if (fase !== "berlangsung") return;
    const id = setInterval(() => {
      setSisa((s) => {
        if (s <= 1) {
          clearInterval(id);
          selesaiRef.current();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [fase]);

  const mulai = async () => {
    setGagal("");
    setMemuat(true);
    try {
      const d = await api("/api/ujian/ikuti", { method: "POST", body: JSON.stringify({ aksi: "mulai", examId }) });
      if (d.sudahSelesai) {
        setFase("selesai");
        setHasil({
          nilai: Number((d.percobaan as { score: number }).score ?? 0),
          total: Number((d.percobaan as { total: number }).total ?? 0),
        });
        return;
      }
      attemptRef.current = String((d.percobaan as { id: string }).id);
      setAttemptId(attemptRef.current);
      setSisa(Number(d.sisaDetik ?? 0));
      setPesan(String(d.catatanPencatatan ?? ""));
      // ambil soal (tanpa kunci jawaban) sesuai urutan acak percobaan ini
      const status = await api(`/api/ujian/ikuti?percobaan=${attemptRef.current}`);
      setSoal((status.soal ?? []) as Soal[]);
      jawabanRef.current = (status.percobaan as { answers: Record<string, number | string> }).answers ?? {};
      setJawaban(jawabanRef.current);
      setFase("berlangsung");
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        setPesan("Layar penuh tidak bisa diaktifkan di perangkat ini. Keluar layar penuh tetap dicatat bila terjadi.");
      }
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memulai ujian.");
    } finally {
      setMemuat(false);
    }
  };

  // Tiap pilihan langsung dikirim: jeda bersama dulu membuang jawaban yang dipilih beruntun.
  const catat = (qid: string, nilai: number | string) => {
    jawabanRef.current = { ...jawabanRef.current, [qid]: nilai };
    setJawaban(jawabanRef.current);
  };
  const simpan = async (qid: string, nilai: number | string) => {
    catat(qid, nilai);
    try {
      await api("/api/ujian/ikuti", {
        method: "POST",
        body: JSON.stringify({ aksi: "simpan", attemptId: attemptRef.current, questionId: qid, ...(typeof nilai === "string" ? { jawaban: nilai } : { displayedIndex: nilai }) }),
      });
    } catch {
      antreJawabanUjian(attemptRef.current, jawabanRef.current);
      setPesan("Jawaban tersimpan di perangkat karena belum terkirim. Batas waktu tetap dihitung server.");
    }
  };

  const selesai = async () => {
    setMengirim(true);
    try {
      // kirim antrean lama, lalu seluruh jawaban terakhir, sebelum dinilai
      await sinkronkan();
      await api("/api/sinkron", {
        method: "POST",
        body: JSON.stringify({ ujian: [{ attemptId: attemptRef.current, jawaban: jawabanRef.current }] }),
      });
      const d = await api("/api/ujian/ikuti", {
        method: "POST",
        body: JSON.stringify({ aksi: "selesai", attemptId: attemptRef.current }),
      });
      setHasil({ nilai: Number(d.nilai ?? d.score ?? 0), total: Number(d.total ?? 0), perSoal: d.perSoal as never });
      setFase("selesai");
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      const list = await api("/api/ujian/acara");
      setAcara(((list.daftar ?? []) as Acara[]).filter((a) => a.acara.detail || a.acara.type));
      setPesan("Ujian dikirim. Nilai dihitung di server; kunci jawaban tidak dikirim ke perangkat.");
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengirim ujian. Jawabanmu tersimpan otomatis.");
    } finally {
      setMengirim(false);
    }
  };

  useEffect(() => {
    selesaiRef.current = () => void selesai();
  });

  if (memuat && fase === "info") return <Memuat />;
  if (gagal && fase === "info") return <Gagal pesan={gagal} />;

  if (fase === "info") {
    return (
      <Card>
        <Judul sub="Baca dulu apa saja yang dicatat selama ujian.">Sebelum ujian dimulai</Judul>
        <Info>
          Selama ujian, Cendekarya mencatat: waktu kamu <strong>pindah tab</strong> dan waktu kamu <strong>keluar dari
          layar penuh</strong>. Ini disebut <strong>deteksi</strong>, bukan anti-curang. Catatan menjadi bahan tinjauan
          guru, bukan vonis, dan kamu bisa menulis penjelasan setelah ujian. Tidak ada kamera, mikrofon, atau rekaman
          layar.
        </Info>
        <p className="mt-2 text-xs text-slate-600">
          Jawaban tersimpan otomatis di server. Kunci jawaban tidak pernah dikirim ke perangkat ini. Penilaian dilakukan
          di server. Tutor AI nonaktif selama ujian.
        </p>
        <Button className="mt-3 w-full" onClick={() => void mulai()}>
          Saya paham, mulai ujian
        </Button>
      </Card>
    );
  }

  if (fase === "selesai") {
    return (
      <div className="grid gap-3">
        <Card>
          <Judul sub="Nilai dihitung di server.">Ujian selesai</Judul>
          <p className="text-sm">
            Nilai: <strong>{hasil?.nilai ?? 0}</strong> dari {hasil?.total ?? 0}
          </p>
          {hasil?.perSoal?.length ? (
            <ul className="mt-2 grid gap-1 text-xs">
              {hasil.perSoal.map((p) => (
                <li key={p.questionId} className={p.benar ? "text-emerald-800" : "text-rose-800"}>
                  {p.benar ? "Benar" : "Belum tepat"} · topik {p.topik}
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
        <Card>
          <Judul sub="Catatan ini bahan tinjauan guru, bukan vonis.">Apa yang tercatat</Judul>
          {!acara.length ? <p className="text-xs text-slate-600">Tidak ada catatan pindah tab atau keluar layar penuh.</p> : null}
          <div className="grid gap-2">
            {acara.map((a) => (
              <div key={a.acara.id} className="rounded-xl border border-slate-200 p-2 text-xs">
                <p className="font-semibold">
                  {a.acara.type === "pindah_tab" ? "Pindah tab" : "Keluar layar penuh"} ·{" "}
                  {new Date(a.acara.occurredAt).toLocaleString("id-ID")}
                </p>
                <textarea
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1"
                  rows={2}
                  placeholder="Tulis penjelasanmu untuk guru..."
                  value={penjelasan[a.acara.id] ?? a.acara.studentNote ?? ""}
                  onChange={(e) => setPenjelasan((s) => ({ ...s, [a.acara.id]: e.target.value }))}
                />
                <Button
                  variant="halus"
                  className="mt-1"
                  onClick={async () => {
                    await api("/api/ujian/acara", {
                      method: "PATCH",
                      body: JSON.stringify({ id: a.acara.id, penjelasan: penjelasan[a.acara.id] ?? "" }),
                    });
                    setPesan("Penjelasan terkirim ke guru.");
                  }}
                >
                  Kirim penjelasan
                </Button>
              </div>
            ))}
          </div>
        </Card>
        {pesan ? <Info>{pesan}</Info> : null}
      </div>
    );
  }

  const menit = Math.floor(sisa / 60);
  const detik = sisa % 60;

  return (
    <div className="grid gap-3">
      <div className="sticky top-[92px] z-20 flex items-center justify-between rounded-xl bg-indigo-700 px-3 py-2 text-white">
        <span className="text-sm font-semibold">Sisa waktu</span>
        <span className="font-mono text-lg font-bold">
          {String(menit).padStart(2, "0")}:{String(detik).padStart(2, "0")}
        </span>
        <Badge warna={online ? "hijau" : "kuning"}>{online ? "online" : "offline"}</Badge>
      </div>
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Info>{pesan}</Info> : null}
      <Card>
        <div className="grid gap-3">
          {soal.map((s, i) => (
            <div key={s.id} className="rounded-xl border border-slate-200 p-3">
              <p className="text-sm font-semibold">
                {i + 1}. {s.stem}
              </p>
              <div className="mt-2 grid gap-2">
                {s.options.length === 0 ? (
                  <input
                    aria-label={`Jawaban soal ${i + 1}`}
                    placeholder="Tulis jawabanmu"
                    autoComplete="off"
                    maxLength={300}
                    value={String(jawaban[s.id] ?? "")}
                    onChange={(e) => catat(s.id, e.target.value)}
                    onBlur={(e) => void simpan(s.id, e.target.value)}
                    className="min-h-11 rounded-xl border border-slate-300 px-3 text-base"
                  />
                ) : null}
                {s.options.map((op, oi) => (
                  <button
                    key={oi}
                    onClick={() => simpan(s.id, oi)}
                    className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm ${
                      jawaban[s.id] === oi ? "border-indigo-600 bg-indigo-50" : "border-slate-300"
                    }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Button className="mt-4 w-full" onClick={() => void selesai()} disabled={mengirim}>
          {mengirim ? "Mengirim..." : "Kirim ujian"}
        </Button>
        <p className="mt-2 text-xs text-slate-500">
          Jawaban tersimpan otomatis. {attemptId ? `Percobaan ${attemptId.slice(0, 8)}…` : ""}
        </p>
      </Card>
    </div>
  );
}
