"use client";

import { sekarangMs } from "@/lib/waktu";
import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Select, Textarea } from "@/components/ui";

type Tugas = {
  tugas: { id: string; title: string; description: string; dueAt: string; classId: string };
  kelas: string;
  terkumpul: number;
};
type Pengumpulan = { pengumpulan: { id: string; content: string; fileName: string | null; objectKey: string | null; attachmentName: string | null; status: string; score: number | null; feedback: string | null }; siswa: string; email: string };

export default function TugasGuru() {
  const [daftar, setDaftar] = useState<Tugas[]>([]);
  const [kelas, setKelas] = useState<{ kelas: { id: string; name: string } }[]>([]);
  const [detail, setDetail] = useState<{ tugas: { id: string; title: string; dueAt: string; description: string }; pengumpulan: Pengumpulan[] } | null>(null);
  const [form, setForm] = useState({ classId: "", title: "", description: "", dueAt: "" });
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);

  const muat = async () => {
    setMemuat(true);
    try {
      const [t, k] = await Promise.all([api("/api/tugas"), api("/api/kelas")]);
      setDaftar((t.daftar ?? []) as Tugas[]);
      setKelas((k.daftar ?? []) as { kelas: { id: string; name: string } }[]);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat tugas.");
    } finally {
      setMemuat(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void muat());
  }, []);

  const buat = async () => {
    setGagal("");
    try {
      await api("/api/tugas", { method: "POST", body: JSON.stringify({ aksi: "buat", ...form }) });
      setPesan("Tugas dibuat dan terbit untuk kelas.");
      setForm({ classId: "", title: "", description: "", dueAt: "" });
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal membuat tugas.");
    }
  };

  const ubah = async (id: string) => {
    const title = window.prompt("Judul baru", daftar.find((t) => t.tugas.id === id)?.tugas.title ?? "");
    if (!title) return;
    try {
      await api("/api/tugas", { method: "PATCH", body: JSON.stringify({ id, title }) });
      setPesan("Tugas diperbarui.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengubah tugas.");
    }
  };

  const hapus = async (t: Tugas) => {
    const konfirmasi = window.prompt(`Ketik HAPUS untuk menghapus tugas "${t.tugas.title}"`);
    if (!konfirmasi) return;
    try {
      await api("/api/tugas", { method: "DELETE", body: JSON.stringify({ id: t.tugas.id, konfirmasi }) });
      setPesan("Tugas dihapus.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menghapus tugas.");
    }
  };

  const bukaDetail = async (id: string) => {
    try {
      const d = await api(`/api/tugas?id=${id}`);
      setDetail(d as unknown as { tugas: { id: string; title: string; dueAt: string; description: string }; pengumpulan: Pengumpulan[] });
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat pengumpulan.");
    }
  };

  const nilai = async (submissionId: string, score: string, feedback: string) => {
    try {
      await api("/api/tugas", {
        method: "POST",
        body: JSON.stringify({ aksi: "nilai", submissionId, score: Number(score), feedback }),
      });
      setPesan("Penilaian tersimpan.");
      if (detail) await bukaDetail(detail.tugas.id);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menilai.");
    }
  };

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Card className="bg-emerald-50 text-sm text-emerald-900">{pesan}</Card> : null}
      <Card>
        <Judul sub="Siswa bisa mengubah pengumpulan sampai tenggat.">Buat tugas</Judul>
        <div className="grid gap-2">
          <Field label="Kelas">
            <Select value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
              <option value="">Pilih kelas</option>
              {kelas.map((k) => (
                <option key={k.kelas.id} value={k.kelas.id}>
                  {k.kelas.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Judul">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label="Instruksi">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Tenggat">
            <Input type="datetime-local" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
          </Field>
          <Button onClick={() => void buat()} disabled={!form.classId || !form.title || !form.dueAt}>
            Simpan tugas
          </Button>
        </div>
      </Card>

      <Card>
        <Judul>Daftar tugas</Judul>
        {memuat ? <Memuat /> : null}
        {!daftar.length && !memuat ? <Kosong pesan="Belum ada tugas." /> : null}
        <div className="grid gap-2">
          {daftar.map((t) => (
            <div key={t.tugas.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">{t.tugas.title}</p>
                <Badge>{t.kelas}</Badge>
                <Badge warna={new Date(t.tugas.dueAt).getTime() < sekarangMs() ? "merah" : "hijau"}>
                  tenggat {new Date(t.tugas.dueAt).toLocaleString("id-ID")}
                </Badge>
                <Badge warna="indigo">{t.terkumpul} terkumpul</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-700">{t.tugas.description}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="kedua" onClick={() => void bukaDetail(t.tugas.id)}>
                  Nilai pengumpulan
                </Button>
                <Button variant="halus" onClick={() => void ubah(t.tugas.id)}>
                  Ubah judul
                </Button>
                <Button variant="bahaya" onClick={() => void hapus(t)}>
                  Hapus
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {detail ? (
        <Card>
          <Judul sub={`Tenggat ${new Date(detail.tugas.dueAt).toLocaleString("id-ID")}`}>{detail.tugas.title}</Judul>
          {!detail.pengumpulan.length ? <Kosong pesan="Belum ada siswa yang mengumpulkan." /> : null}
          <div className="grid gap-2">
            {detail.pengumpulan.map((p) => (
              <BarisNilai key={p.pengumpulan.id} data={p} simpan={nilai} />
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function BarisNilai({
  data,
  simpan,
}: {
  data: Pengumpulan;
  simpan: (id: string, score: string, feedback: string) => Promise<void>;
}) {
  const [skor, setSkor] = useState(String(data.pengumpulan.score ?? ""));
  const [masukan, setMasukan] = useState(data.pengumpulan.feedback ?? "");
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <p className="text-sm font-bold">{data.siswa}</p>
      <p className="text-xs text-slate-600">{data.email}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm">{data.pengumpulan.content}</p>
      {data.pengumpulan.attachmentName ? (
        <a
          className="text-sm font-semibold text-indigo-700 underline"
          href={`/api/tugas/lampiran?submissionId=${encodeURIComponent(data.pengumpulan.id)}`}
        >
          Unduh lampiran: {data.pengumpulan.attachmentName}
        </a>
      ) : data.pengumpulan.fileName ? (
        <p className="text-xs text-slate-500">Nama berkas lama: {data.pengumpulan.fileName}</p>
      ) : null}
      <div className="mt-2 grid gap-2 sm:grid-cols-[80px_1fr_auto]">
        <Field label="Nilai">
          <Input value={skor} onChange={(e) => setSkor(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Umpan balik">
          <Textarea value={masukan} onChange={(e) => setMasukan(e.target.value)} rows={2} />
        </Field>
        <Button className="self-end" onClick={() => void simpan(data.pengumpulan.id, skor, masukan)}>
          Simpan nilai
        </Button>
      </div>
    </div>
  );
}
