"use client";

import { Kesalahan } from "@/components/Kesalahan";
import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Gagal, Judul, Memuat } from "@/components/ui";
import { progresLokal } from "@/lib/offline";

type Progres = {
  totalLatihan: number;
  benar: number;
  persen: number;
  topik: { topik: string; mapel: string; total: number; benar: number; persen: number }[];
  topikLemah: { topik: string; mapel: string; total: number; persen: number }[];
  ujian: { ujian: string; nilai: number | null; total: number | null; submittedAt: string | null }[];
};

type Analisis = {
  analysis: string;
  repeatedTopics: { subject: string; topic: string; count: number }[];
};

export default function ProgresSiswa() {
  const [progres, setProgres] = useState<Progres | null>(null);
  const [gagal, setGagal] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [lokal, setLokal] = useState({ total: 0, benar: 0, persen: 0 });
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [analisisError, setAnalisisError] = useState("");
  const [menganalisis, setMenganalisis] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setLokal(progresLokal()));
    const muat = async () => {
      setMemuat(true);
      try {
        const d = await api("/api/progres");
        setProgres(d as unknown as Progres);
      } catch (err) {
        setGagal(err instanceof Error ? err.message : "Gagal memuat progres. Progres offline tetap tersimpan di perangkat.");
      } finally {
        setMemuat(false);
      }
    };
    void muat();
  }, []);

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {memuat ? <Memuat /> : null}
      <Kesalahan />
      <Card>
        <Judul sub="Dihitung dari latihan dan ujian yang sudah kamu kerjakan.">Ringkasan</Judul>
        {progres ? (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-indigo-50 p-3">
              <p className="text-lg font-bold">{progres.totalLatihan}</p>
              <p className="text-[11px] text-slate-600">soal dikerjakan</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-lg font-bold">{progres.persen}%</p>
              <p className="text-[11px] text-slate-600">ketepatan</p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-lg font-bold">{progres.ujian.length}</p>
              <p className="text-[11px] text-slate-600">ujian selesai</p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-600">Progres belum tersedia.</p>
        )}
        {lokal.total ? (
          <p className="mt-2 text-xs text-amber-900">
            {lokal.total} jawaban latihan offline menunggu sinkron ({lokal.persen}% ketepatan sementara).
          </p>
        ) : null}
      </Card>

      <Card>
        <Judul sub="Saran belajar berdasarkan catatan kesalahan yang belum terselesaikan.">
          Agen Analis Progres
        </Judul>
        <Button
          disabled={menganalisis}
          onClick={async () => {
            setMenganalisis(true);
            setAnalisisError("");
            try {
              const result = await api("/api/ai/progress");
              setAnalisis(result as Analisis);
            } catch (error) {
              setAnalisisError(error instanceof Error ? error.message : "Analisis progres gagal dimuat.");
            } finally {
              setMenganalisis(false);
            }
          }}
        >
          {menganalisis ? "Menganalisis..." : analisis ? "Perbarui analisis" : "Minta saran belajar"}
        </Button>
        {analisisError ? <div className="mt-2"><Gagal pesan={analisisError} /></div> : null}
        {analisis ? (
          <div className="mt-3 rounded-xl bg-indigo-50 p-3 text-sm">
            <p>{analisis.analysis}</p>
            {analisis.repeatedTopics.length ? (
              <ul className="mt-2 flex flex-wrap gap-1">
                {analisis.repeatedTopics.map((topic) => (
                  <li key={`${topic.subject}-${topic.topic}`}>
                    <Badge warna="kuning">{topic.subject} · {topic.topic} ({topic.count})</Badge>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card>
        <Judul sub="Topik dengan ketepatan di bawah 60% (minimal 2 soal).">Topik lemah</Judul>
        {progres && progres.topikLemah.length ? (
          <div className="grid gap-2">
            {progres.topikLemah.map((t) => (
              <div key={`${t.mapel}-${t.topik}`} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
                <p className="font-semibold">{t.topik}</p>
                <p className="text-xs text-amber-900">
                  {t.mapel} · {t.persen}% tepat dari {t.total} soal
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-600">Belum ada topik lemah yang terdeteksi. Kerjakan latihan lebih banyak.</p>
        )}
      </Card>

      <Card>
        <Judul>Nilai ujian</Judul>
        {progres?.ujian.length ? (
          <div className="grid gap-2">
            {progres.ujian.map((u, i) => (
              <div key={i} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                <div>
                  <p className="font-semibold">{u.ujian}</p>
                  <p className="text-xs text-slate-600">
                    {u.submittedAt ? new Date(u.submittedAt).toLocaleString("id-ID") : "-"}
                  </p>
                </div>
                <Badge warna="indigo">
                  {u.nilai ?? 0}/{u.total ?? 0}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-600">Belum ada ujian selesai.</p>
        )}
      </Card>

      <Card>
        <Judul>Ketepatan per topik</Judul>
        {progres?.topik.length ? (
          <ul className="grid gap-1 text-sm">
            {progres.topik.map((t) => (
              <li key={`${t.mapel}-${t.topik}`} className="flex items-center justify-between border-b border-slate-100 py-1">
                <span>
                  {t.topik} <span className="text-xs text-slate-500">({t.mapel})</span>
                </span>
                <span className="text-xs font-semibold">{t.persen}%</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-600">Belum ada data latihan.</p>
        )}
      </Card>
    </div>
  );
}
