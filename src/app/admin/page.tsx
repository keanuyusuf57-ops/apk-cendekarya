"use client";

import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Select } from "@/components/ui";

type Akun = { id: string; role: string; name: string; email: string; jenjang: string | null };

export default function AkunAdmin() {
  const [daftar, setDaftar] = useState<Akun[]>([]);
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [form, setForm] = useState({ role: "siswa", name: "", email: "", password: "", jenjang: "SD" });

  const muat = async () => {
    setMemuat(true);
    try {
      const d = await api("/api/akun");
      setDaftar((d.daftar ?? []) as Akun[]);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat akun.");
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
      await api("/api/akun", { method: "POST", body: JSON.stringify(form) });
      setPesan("Akun dibuat di sekolah Anda.");
      setForm({ ...form, name: "", email: "", password: "" });
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal membuat akun.");
    }
  };

  const ubah = async (a: Akun) => {
    const nama = window.prompt("Nama baru", a.name);
    if (!nama) return;
    try {
      await api("/api/akun", { method: "PATCH", body: JSON.stringify({ id: a.id, name: nama }) });
      setPesan("Akun diperbarui.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengubah akun.");
    }
  };

  const resetSandi = async (a: Akun) => {
    const sandi = window.prompt(`Kata sandi baru untuk ${a.name} (min 8 karakter)`);
    if (!sandi) return;
    try {
      await api("/api/akun", { method: "PATCH", body: JSON.stringify({ id: a.id, password: sandi }) });
      setPesan("Kata sandi diubah.");
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengubah sandi.");
    }
  };

  const hapus = async (a: Akun) => {
    const konfirmasi = window.prompt(`Ketik HAPUS untuk menghapus akun ${a.name}`);
    if (!konfirmasi) return;
    try {
      await api("/api/akun", { method: "DELETE", body: JSON.stringify({ id: a.id, konfirmasi }) });
      setPesan("Akun dihapus.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menghapus akun.");
    }
  };

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Card className="bg-emerald-50 text-sm text-emerald-900">{pesan}</Card> : null}
      <Card>
        <Judul sub="Admin hanya dapat membuat dan mengubah akun di sekolahnya sendiri.">Buat akun</Judul>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Peran">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="siswa">siswa</option>
              <option value="guru">guru</option>
              <option value="tenant">tenant</option>
              <option value="admin">admin</option>
            </Select>
          </Field>
          {form.role === "siswa" ? (
            <Field label="Jenjang">
              <Select value={form.jenjang} onChange={(e) => setForm({ ...form, jenjang: e.target.value })}>
                <option>SD</option>
                <option>SMP</option>
                <option>SMA</option>
              </Select>
            </Field>
          ) : null}
          <Field label="Nama">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} inputMode="email" />
          </Field>
          <Field label="Kata sandi (min 8)" hint="Berikan ke pengguna, lalu minta ia mengganti lewat admin bila perlu.">
            <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <Button className="self-end" onClick={() => void buat()} disabled={!form.name || !form.email || form.password.length < 8}>
            Simpan akun
          </Button>
        </div>
      </Card>

      <Card>
        <Judul sub="Hanya akun sekolah Anda yang tampil di sini.">Akun sekolah</Judul>
        {memuat ? <Memuat /> : null}
        {!daftar.length && !memuat ? <Kosong pesan="Belum ada akun." /> : null}
        <div className="grid gap-2">
          {daftar.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{a.name}</p>
                <p className="truncate text-xs text-slate-600">{a.email}</p>
              </div>
              <Badge warna={a.role === "admin" ? "merah" : a.role === "guru" ? "indigo" : "hijau"}>{a.role}</Badge>
              {a.jenjang ? <Badge>{a.jenjang}</Badge> : null}
              <Button variant="kedua" onClick={() => void ubah(a)}>
                Ubah nama
              </Button>
              <Button variant="halus" onClick={() => void resetSandi(a)}>
                Reset sandi
              </Button>
              <Button variant="bahaya" onClick={() => void hapus(a)}>
                Hapus
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
