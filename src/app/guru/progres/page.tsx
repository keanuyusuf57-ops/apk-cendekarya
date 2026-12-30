"use client";

import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Field, Gagal, Judul, Kosong, Memuat, Select } from "@/components/ui";

type Progres = {
  siswa: string;
  siswaId: string;
  totalLatihan: number;
  persen: number;
  topikLemah: { topik: string; mapel: string; total: number; persen: number }[];
  ujian: { ujian: string; nilai: number | null; total: number | null }[];
};

type Analisis = {
  analysis: string;
  repeatedTopics: { subject: string; topic: string; count: number }[];
};

export default function ProgresGuru() {
  const [kelas, setKelas] = useState<{ kelas: { id: string; name: string } }[]>([]);
  const [kelasId, setKelasId] = useState("");
  const [daftar, setDaftar] = useState<Progres[]>([]);
  const [gagal, setGagal] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [analisis, setAnalisis] = useState<Record<string, Analisis>>({});
  const [analisisMemuat, setAnalisisMemuat] = useState("");

  useEffect(() => {
    const muat = async () => {
      try {
        const d = await api("/api/kelas");
        const list = (d.daftar ?? []) as { kelas: { id: string; name: string } }[];
        setKelas(list);
        if (list.length) setKelasId(list[0].kelas.id);
      } catch (err) {
        setGagal(err instanceof Error ? err.message : "Gagal memuat kelas.");
      }
    };
    void muat();
  }, []);

  useEffect(() => {
    if (!kelasId) return;
    const muat = async () => {
      setMemuat(true);
      try {
        const d = await api(`/api/progres?kelasId=${kelasId}`);
        setDaftar((d.daftar ?? []) as Progres[]);
      } catch (err) {
        setGagal(err instanceof Error ? err.message : "Gagal memuat progres.");
      } finally {
        setMemuat(false);
      }
    };
    void muat();
  }, [kelasId]);

  const analisisSiswa = async (studentId: string) => {
    setGagal("");
    setAnalisisMemuat(studentId);
    try {
      const result = await api(`/api/ai/progress?studentId=${encodeURIComponent(studentId)}`);
      setAnalisis((current) => ({ ...current, [studentId]: result as Analisis }));
    } catch (error) {
      setGagal(error instanceof Error ? error.message : "Analisis progres gagal dimuat.");
    } finally {
      setAnalisisMemuat("");
    }
  };

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      <Card>
        <Judul sub="Nilai latihan, nilai ujian, dan topik yang perlu dilatih ulang.">Progres kelas</Judul>
        <Field label="Pilih kelas">
          <Select value={kelasId} onChange={(e) => setKelasId(e.target.value)}>
            {kelas.map((k) => (
              <option key={k.kelas.id} value={k.kelas.id}>
                {k.kelas.name}
              </option>
            ))}
          </Select>
        </Field>
        {memuat ? <Memuat /> : null}
        {!daftar.length && !memuat ? <Kosong pesan="Belum ada data progres untuk kelas ini." /> : null}
        <div className="mt-2 grid gap-2">
          {daftar.map((p) => (
            <div key={p.siswaId} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">{p.siswa}</p>
                <Badge warna="indigo">{p.totalLatihan} soal</Badge>
                <Badge warna={p.persen >= 70 ? "hijau" : p.persen >= 40 ? "kuning" : "merah"}>{p.persen}% tepat</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-600">Ujian: {p.ujian.length ? p.ujian.map((u) => `${u.ujian} ${u.nilai}/${u.total}`).join(", ") : "belum ada"}</p>
              {p.topikLemah.length ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.topikLemah.map((t) => (
                    <Badge key={`${t.mapel}-${t.topik}`} warna="kuning">
                      {t.topik} {t.persen}%
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-emerald-800">Tidak ada topik lemah yang terdeteksi.</p>
              )}
              <div className="mt-2">
                <Button
                  variant="kedua"
                  disabled={analisisMemuat === p.siswaId}
                  onClick={() => void analisisSiswa(p.siswaId)}
                >
                  {analisisMemuat === p.siswaId
                    ? "Menganalisis..."
                    : analisis[p.siswaId] ? "Perbarui analisis AI" : "Minta analisis AI"}
                </Button>
              </div>
              {analisis[p.siswaId] ? (
                <div className="mt-2 rounded-xl bg-indigo-50 p-3 text-sm">
                  <p className="font-semibold">Agen Analis Progres</p>
                  <p className="mt-1">{analisis[p.siswaId].analysis}</p>
                  {analisis[p.siswaId].repeatedTopics.length ? (
                    <ul className="mt-2 flex flex-wrap gap-1">
                      {analisis[p.siswaId].repeatedTopics.map((topic) => (
                        <li key={`${topic.subject}-${topic.topic}`}>
                          <Badge warna="kuning">{topic.subject} · {topic.topic} ({topic.count})</Badge>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
