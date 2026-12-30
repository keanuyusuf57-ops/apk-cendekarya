"use client";

import { useEffect, useState } from "react";
import { api, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Select, Badge } from "@/components/ui";

type Kelas = { kelas: { id: string; name: string; subject: string; jenjang: string; code: string }; jumlahSiswa: number };

const MAPEL = ["Matematika", "Bahasa Indonesia", "Bahasa Inggris"];
const JENJANG = ["SD", "SMP", "SMA"];

export default function KelasGuru() {
  const [daftar, setDaftar] = useState<Kelas[]>([]);
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [buka, setBuka] = useState(false);
  const [form, setForm] = useState({ name: "", subject: MAPEL[0], jenjang: JENJANG[0] });
  const [detail, setDetail] = useState<{ kelas: { id: string; name: string; code: string }; anggota: { id: string; name: string; email: string }[] } | null>(null);
  const [hapus, setHapus] = useState<{ id: string; nama: string } | null>(null);
  const [teksHapus, setTeksHapus] = useState("");

  const muat = async () => {
    setMemuat(true);
    try {
      const d = await api("/api/kelas");
      setDaftar((d.daftar ?? []) as Kelas[]);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat kelas.");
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
      await api("/api/kelas", { method: "POST", body: JSON.stringify(form) });
      setPesan("Kelas dibuat. Bagikan kode kelas ke siswa.");
      setBuka(false);
      setForm({ name: "", subject: MAPEL[0], jenjang: JENJANG[0] });
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal membuat kelas.");
    }
  };

  const ubahNama = async (id: string, nama: string) => {
    try {
      await api("/api/kelas", { method: "PATCH", body: JSON.stringify({ id, name: nama }) });
      setPesan("Nama kelas diperbarui.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengubah kelas.");
    }
  };

  const hapusKelas = async () => {
    if (!hapus) return;
    try {
      await api("/api/kelas", { method: "DELETE", body: JSON.stringify({ id: hapus.id, konfirmasi: teksHapus }) });
      setPesan("Kelas dihapus.");
      setHapus(null);
      setTeksHapus("");
      setDetail(null);
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menghapus kelas.");
    }
  };

  const bukaDetail = async (id: string) => {
    try {
      const d = await api(`/api/kelas?id=${id}`);
      setDetail(d as unknown as { kelas: { id: string; name: string; code: string }; anggota: { id: string; name: string; email: string }[] });
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat detail kelas.");
    }
  };

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Card className="bg-emerald-50 text-sm text-emerald-900">{pesan}</Card> : null}
      <Card>
        <div className="flex items-center justify-between">
          <Judul sub="Siswa bergabung memakai kode kelas.">Kelas saya</Judul>
          <Button onClick={() => setBuka((b) => !b)}>{buka ? "Tutup" : "Buat kelas"}</Button>
        </div>
        {buka ? (
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <Field label="Nama kelas">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="5A - Matematika" />
            </Field>
            <Field label="Mapel">
              <Select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
                {MAPEL.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </Field>
            <Field label="Jenjang">
              <Select value={form.jenjang} onChange={(e) => setForm({ ...form, jenjang: e.target.value })}>
                {JENJANG.map((j) => (
                  <option key={j}>{j}</option>
                ))}
              </Select>
            </Field>
            <Button className="sm:col-span-3" onClick={() => void buat()} disabled={!form.name}>
              Simpan kelas
            </Button>
          </div>
        ) : null}
        {memuat ? <Memuat /> : null}
        {!daftar.length && !memuat ? <Kosong pesan="Belum ada kelas. Buat kelas pertama, lalu bagikan kodenya." /> : null}
        <div className="mt-2 grid gap-2">
          {daftar.map((k) => (
            <div key={k.kelas.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">{k.kelas.name}</p>
                <Badge warna="indigo">{k.kelas.subject}</Badge>
                <Badge>{k.kelas.jenjang}</Badge>
                <Badge warna="hijau">{k.jumlahSiswa} siswa</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Kode kelas: <code className="rounded bg-slate-100 px-1 font-bold">{k.kelas.code}</code>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="kedua" onClick={() => void bukaDetail(k.kelas.id)}>
                  Lihat anggota
                </Button>
                <Button
                  variant="halus"
                  onClick={() => {
                    const nama = window.prompt("Nama kelas baru", k.kelas.name);
                    if (nama && nama.trim()) void ubahNama(k.kelas.id, nama.trim());
                  }}
                >
                  Ubah nama
                </Button>
                <Button variant="bahaya" onClick={() => setHapus({ id: k.kelas.id, nama: k.kelas.name })}>
                  Hapus
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {detail ? (
        <Card>
          <Judul sub={`Kode: ${detail.kelas.code}`}>{detail.kelas.name}</Judul>
          {!detail.anggota.length ? <Kosong pesan="Belum ada siswa yang bergabung." /> : null}
          <ul className="grid gap-1 text-sm">
            {detail.anggota.map((a) => (
              <li key={a.id} className="border-b border-slate-100 py-1">
                {a.name} <span className="text-xs text-slate-500">{a.email}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {hapus ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center">
          <div className="w-full max-w-sm rounded-2xl bg-white p-4">
            <h3 className="text-base font-bold">Hapus kelas {hapus.nama}?</h3>
            <p className="mt-2 text-sm text-slate-700">
              Kelas, materi, tugas, dan ujian di kelas ini ikut terhapus. Ketik nama kelas untuk konfirmasi.
            </p>
            <Input className="mt-2" value={teksHapus} onChange={(e) => setTeksHapus(e.target.value)} placeholder={hapus.nama} />
            <div className="mt-3 flex gap-2">
              <Button variant="halus" onClick={() => setHapus(null)}>
                Batal
              </Button>
              <Button variant="bahaya" onClick={() => void hapusKelas()} disabled={teksHapus.toLowerCase() !== hapus.nama.toLowerCase()}>
                Ya, hapus
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
