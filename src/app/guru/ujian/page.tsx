"use client";

import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Select } from "@/components/ui";

type Ujian = {
  ujian: { id: string; title: string; subject: string; jenjang: string; durationMinutes: number; published: boolean; questionIds: string[]; shuffleQuestions: boolean; shuffleOptions: boolean };
  kelas: string;
  jumlahSoal: number;
};
type Soal = { id: string; subject: string; jenjang: string; topic: string; stem: string; options: string[]; reviewed: boolean };
type Acara = {
  acara: { id: string; type: string; occurredAt: string; studentNote: string | null; teacherNote: string | null; reviewed: boolean; detail: string };
  siswa: string;
  nilai: number | null;
  total: number | null;
};

export default function UjianGuru() {
  const [daftar, setDaftar] = useState<Ujian[]>([]);
  const [kelas, setKelas] = useState<{ kelas: { id: string; name: string; subject: string; jenjang: string } }[]>([]);
  const [bank, setBank] = useState<Soal[]>([]);
  const [pilih, setPilih] = useState<string[]>([]);
  const [form, setForm] = useState({ classId: "", title: "", durationMinutes: 20, shuffleQuestions: true, shuffleOptions: true, published: true });
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [acara, setAcara] = useState<Acara[]>([]);
  const [ujianAcara, setUjianAcara] = useState("");

  const muat = async () => {
    setMemuat(true);
    try {
      const [u, k, s] = await Promise.all([api("/api/ujian"), api("/api/kelas"), api("/api/soal")]);
      setDaftar((u.daftar ?? []) as Ujian[]);
      setKelas((k.daftar ?? []) as { kelas: { id: string; name: string; subject: string; jenjang: string } }[]);
      setBank(((s.daftar ?? []) as { soal: Soal }[]).map((x) => x.soal));
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat ujian.");
    } finally {
      setMemuat(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void muat());
  }, []);

  const soalCocok = (kelasId: string) => {
    const k = kelas.find((x) => x.kelas.id === kelasId)?.kelas;
    if (!k) return bank;
    return bank.filter((b) => b.jenjang === k.jenjang);
  };

  const buat = async () => {
    setGagal("");
    try {
      await api("/api/ujian", { method: "POST", body: JSON.stringify({ ...form, questionIds: pilih }) });
      setPesan("Ujian dibuat. Kunci jawaban hanya tersimpan di server.");
      setPilih([]);
      setForm({ ...form, title: "" });
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal membuat ujian.");
    }
  };

  const terbitkan = async (id: string, published: boolean) => {
    try {
      await api("/api/ujian", { method: "PATCH", body: JSON.stringify({ id, published }) });
      setPesan(published ? "Ujian diterbitkan untuk siswa." : "Ujian disembunyikan dari siswa.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengubah status ujian.");
    }
  };

  const hapus = async (u: Ujian) => {
    const konfirmasi = window.prompt(`Ketik HAPUS untuk menghapus ujian "${u.ujian.title}"`);
    if (!konfirmasi) return;
    try {
      await api("/api/ujian", { method: "DELETE", body: JSON.stringify({ id: u.ujian.id, konfirmasi }) });
      setPesan("Ujian dihapus.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menghapus ujian.");
    }
  };

  const muatAcara = async (examId: string) => {
    setUjianAcara(examId);
    try {
      const d = await api(`/api/ujian/acara?ujianId=${examId}`);
      setAcara((d.daftar ?? []) as Acara[]);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat catatan deteksi.");
    }
  };

  const tinjau = async (id: string, catatan: string) => {
    try {
      await api("/api/ujian/acara", { method: "PATCH", body: JSON.stringify({ id, tinjau: true, catatanGuru: catatan }) });
      setPesan("Catatan ditandai sudah ditinjau.");
      if (ujianAcara) await muatAcara(ujianAcara);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menyimpan tinjauan.");
    }
  };

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Card className="bg-emerald-50 text-sm text-emerald-900">{pesan}</Card> : null}

      <Card>
        <Judul sub="Soal dan opsi diacak per siswa. Kunci jawaban tidak pernah dikirim ke perangkat siswa; penilaian di server.">
          Buat ujian pilihan ganda
        </Judul>
        <div className="grid gap-2">
          <Field label="Kelas">
            <Select value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
              <option value="">Pilih kelas</option>
              {kelas.map((k) => (
                <option key={k.kelas.id} value={k.kelas.id}>
                  {k.kelas.name} ({k.kelas.subject})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Judul ujian">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Durasi (menit)">
              <Input
                inputMode="numeric"
                value={String(form.durationMinutes)}
                onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) || 0 })}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:mt-6">
              <input type="checkbox" checked={form.shuffleQuestions} onChange={(e) => setForm({ ...form, shuffleQuestions: e.target.checked })} />
              Acak urutan soal
            </label>
            <label className="flex items-center gap-2 text-sm sm:mt-6">
              <input type="checkbox" checked={form.shuffleOptions} onChange={(e) => setForm({ ...form, shuffleOptions: e.target.checked })} />
              Acak pilihan jawaban
            </label>
          </div>
          <Field label="Pilih soal dari bank (jenjang kelas)">
            <div className="grid max-h-56 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {!form.classId ? <p className="text-xs text-slate-500">Pilih kelas dulu.</p> : null}
              {soalCocok(form.classId).map((s) => (
                <label key={s.id} className="flex items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={pilih.includes(s.id)}
                    onChange={(e) => setPilih((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id)))}
                  />
                  <span>
                    {s.stem.slice(0, 90)} <Badge warna={s.reviewed ? "hijau" : "kuning"}>{s.reviewed ? "periksa" : "belum diperiksa"}</Badge>
                  </span>
                </label>
              ))}
            </div>
          </Field>
          <Button onClick={() => void buat()} disabled={!form.classId || !form.title || !pilih.length}>
            Simpan ujian ({pilih.length} soal)
          </Button>
        </div>
      </Card>

      <Card>
        <Judul>Daftar ujian</Judul>
        {memuat ? <Memuat /> : null}
        {!daftar.length && !memuat ? <Kosong pesan="Belum ada ujian." /> : null}
        <div className="grid gap-2">
          {daftar.map((u) => (
            <div key={u.ujian.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">{u.ujian.title}</p>
                <Badge>{u.kelas}</Badge>
                <Badge warna="indigo">{u.jumlahSoal} soal</Badge>
                <Badge warna={u.ujian.published ? "hijau" : "abu"}>{u.ujian.published ? "terbit" : "belum terbit"}</Badge>
                <Badge>{u.ujian.durationMinutes} menit</Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="kedua" onClick={() => void terbitkan(u.ujian.id, !u.ujian.published)}>
                  {u.ujian.published ? "Sembunyikan" : "Terbitkan"}
                </Button>
                <Button variant="halus" onClick={() => void muatAcara(u.ujian.id)}>
                  Catatan deteksi
                </Button>
                <Button variant="bahaya" onClick={() => void hapus(u)}>
                  Hapus
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {ujianAcara ? (
        <Card>
          <Judul sub="Catatan pindah tab / keluar layar penuh. Ini bahan tinjauan guru, bukan vonis. Siswa bisa memberi penjelasan.">
            Deteksi keluar layar
          </Judul>
          {!acara.length ? <Kosong pesan="Belum ada catatan untuk ujian ini." /> : null}
          <div className="grid gap-2">
            {acara.map((a) => (
              <div key={a.acara.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{a.siswa}</p>
                  <Badge warna={a.acara.type === "pindah_tab" ? "kuning" : "merah"}>{a.acara.type.replace("_", " ")}</Badge>
                  <Badge>{a.nilai ?? "-"}/{a.total ?? "-"}</Badge>
                  <Badge warna={a.acara.reviewed ? "hijau" : "abu"}>{a.acara.reviewed ? "sudah ditinjau" : "belum ditinjau"}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600">{new Date(a.acara.occurredAt).toLocaleString("id-ID")}</p>
                {a.acara.studentNote ? (
                  <p className="mt-1 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Penjelasan siswa: {a.acara.studentNote}</p>
                ) : null}
                <Tinjauan id={a.acara.id} awal={a.acara.teacherNote ?? ""} simpan={tinjau} />
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function Tinjauan({ id, awal, simpan }: { id: string; awal: string; simpan: (id: string, catatan: string) => Promise<void> }) {
  const [teks, setTeks] = useState(awal);
  return (
    <div className="mt-2 grid gap-1">
      <textarea
        rows={2}
        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
        placeholder="Catatan guru hasil tinjauan..."
        value={teks}
        onChange={(e) => setTeks(e.target.value)}
      />
      <Button variant="kedua" onClick={() => void simpan(id, teks)}>
        Tandai ditinjau
      </Button>
    </div>
  );
}
