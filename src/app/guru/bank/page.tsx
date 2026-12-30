"use client";

import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Select, Textarea } from "@/components/ui";

type Materi = {
  id: string;
  title: string;
  subject: string;
  jenjang: string;
  topic: string;
  content: string;
  hints: string[];
  solution: string;
  classId: string | null;
};
type Soal = {
  id: string;
  subject: string;
  jenjang: string;
  topic: string;
  stem: string;
  options: string[];
  correctIndex: number;
  hints: string[];
  solution: string;
  reviewed: boolean;
  pembuat?: string | null;
};
type Draf = { id: string; stem: string; keyDraft: string; solutionDraft: string; status: string };

const MAPEL = ["Matematika", "Bahasa Indonesia", "Bahasa Inggris"];
const JENJANG = ["SD", "SMP", "SMA"];
const KONTOH_IMPOR = `[
  {
    "subject": "Matematika",
    "jenjang": "SMP",
    "topic": "Perbandingan",
    "stem": "Harga 3 buku Rp12.000. Harga 5 buku adalah ...",
    "options": ["Rp20.000", "Rp18.000", "Rp24.000", "Rp15.000"],
    "correctIndex": 0,
    "hints": ["Cari harga satu buku dulu.", "Kalikan dengan 5."],
    "solution": "12.000/3 = 4.000, maka 5 buku = 5 x 4.000 = Rp20.000.",
    "reviewed": true
  }
]`;

export default function BankGuru() {
  const [tab, setTab] = useState<"materi" | "soal">("materi");
  const [materi, setMateri] = useState<Materi[]>([]);
  const [soal, setSoal] = useState<Soal[]>([]);
  const [kelas, setKelas] = useState<{ kelas: { id: string; name: string } }[]>([]);
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [formM, setFormM] = useState({ title: "", subject: MAPEL[0], jenjang: JENJANG[0], topic: "", content: "", hints: "", solution: "", classId: "" });
  const [formS, setFormS] = useState({
    id: "",
    subject: MAPEL[0],
    jenjang: JENJANG[0],
    topic: "",
    stem: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    hints: "",
    solution: "",
    reviewed: false,
  });
  const [impor, setImpor] = useState("");
  const [draf, setDraf] = useState<Draf[]>([]);

  const muat = async () => {
    setMemuat(true);
    try {
      const [m, s, k, d] = await Promise.all([api("/api/materi"), api("/api/soal"), api("/api/kelas"), api("/api/asisten")]);
      setMateri(((m.daftar ?? []) as { materi: Materi }[]).map((x) => x.materi));
      setSoal(((s.daftar ?? []) as { soal: Soal; pembuat?: string | null }[]).map((x) => ({ ...x.soal, pembuat: x.pembuat })));
      setKelas((k.daftar ?? []) as { kelas: { id: string; name: string } }[]);
      setDraf((d.daftar ?? []) as Draf[]);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat bank.");
    } finally {
      setMemuat(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void muat());
  }, []);

  const [berkas, setBerkas] = useState<File | null>(null);
  const bacaBerkas = (f: File) =>
    new Promise<{ nama: string; data: string }>((selesai, gagal) => {
      const r = new FileReader();
      r.onload = () => selesai({ nama: f.name, data: String(r.result).split(",")[1] ?? "" });
      r.onerror = () => gagal(new Error("Berkas tidak bisa dibaca."));
      r.readAsDataURL(f);
    });

  const simpanMateri = async () => {
    setGagal("");
    try {
      const body = {
        title: formM.title,
        subject: formM.subject,
        jenjang: formM.jenjang,
        topic: formM.topic,
        content: formM.content,
        hints: formM.hints.split("\n").filter(Boolean),
        solution: formM.solution,
        classId: formM.classId || "",
        lampiran: berkas ? await bacaBerkas(berkas) : null,
      };
      if (formM.title.startsWith("EDIT:")) return;
      await api("/api/materi", { method: "POST", body: JSON.stringify(body) });
      setPesan("Materi tersimpan.");
      setBerkas(null);
      setFormM({ ...formM, title: "", topic: "", content: "", hints: "", solution: "", classId: "" });
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menyimpan materi.");
    }
  };

  const editMateri = async (m: Materi) => {
    const title = window.prompt("Judul baru", m.title);
    const content = window.prompt("Isi materi baru", m.content) ?? m.content;
    if (!title) return;
    try {
      await api("/api/materi", { method: "PATCH", body: JSON.stringify({ id: m.id, title, content }) });
      setPesan("Materi diperbarui.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal mengubah materi.");
    }
  };

  const hapusMateri = async (m: Materi) => {
    const konfirmasi = window.prompt(`Ketik HAPUS untuk menghapus materi "${m.title}"`);
    if (!konfirmasi) return;
    try {
      await api("/api/materi", { method: "DELETE", body: JSON.stringify({ id: m.id, konfirmasi }) });
      setPesan("Materi dihapus.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menghapus materi.");
    }
  };

  // Satu kotak pilihan terisi = soal isian; isinya menjadi kunci.
  const simpanSoal = async () => {
    setGagal("");
    try {
      const options = formS.options.filter((o) => o.trim());
      const body = {
        subject: formS.subject,
        jenjang: formS.jenjang,
        topic: formS.topic || "Umum",
        stem: formS.stem,
        options,
        correctIndex: options.length === 1 ? 0 : formS.correctIndex,
        hints: formS.hints.split("\n").filter(Boolean),
        solution: formS.solution,
        reviewed: formS.reviewed,
      };
      if (formS.id) {
        await api("/api/soal", { method: "PATCH", body: JSON.stringify({ id: formS.id, ...body }) });
        setPesan("Soal diperbarui.");
      } else {
        await api("/api/soal", { method: "POST", body: JSON.stringify(body) });
        setPesan("Soal ditambahkan ke bank.");
      }
      setFormS({ ...formS, id: "", topic: "", stem: "", options: ["", "", "", ""], correctIndex: 0, hints: "", solution: "", reviewed: false });
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menyimpan soal.");
    }
  };

  const editSoal = (s: Soal) => {
    setFormS({
      id: s.id,
      subject: s.subject,
      jenjang: s.jenjang,
      topic: s.topic,
      stem: s.stem,
      options: [...s.options, "", "", "", ""].slice(0, 4),
      correctIndex: s.correctIndex,
      hints: (s.hints ?? []).join("\n"),
      solution: s.solution,
      reviewed: s.reviewed,
    });
    setTab("soal");
  };

  const hapusSoal = async (s: Soal) => {
    const konfirmasi = window.prompt(`Ketik HAPUS untuk menghapus soal "${s.stem.slice(0, 40)}..."`);
    if (!konfirmasi) return;
    try {
      await api("/api/soal", { method: "DELETE", body: JSON.stringify({ id: s.id, konfirmasi }) });
      setPesan("Soal dihapus.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menghapus soal.");
    }
  };

  const jalankanImpor = async () => {
    setGagal("");
    try {
      const items = JSON.parse(impor) as unknown[];
      const d = await api("/api/soal", { method: "POST", body: JSON.stringify({ aksi: "impor", items }) });
      setPesan(`Impor selesai: ${d.inserted} soal masuk, ${d.skipped} dilewati (ditandai sesuai JSON).`);
      setImpor("");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "JSON tidak sah.");
    }
  };

  const buatDraf = async (s: Soal) => {
    setGagal("");
    try {
      const d = await api("/api/asisten", { method: "POST", body: JSON.stringify({ questionId: s.id }) });
      setPesan(`Draf kunci & pembahasan dibuat (${d.labelMode}). Periksa lalu setujui.`);
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal membuat draf.");
    }
  };

  const setujui = async (id: string) => {
    try {
      await api("/api/asisten", { method: "PATCH", body: JSON.stringify({ id, setujui: true }) });
      setPesan("Draf disetujui guru.");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menyetujui draf.");
    }
  };

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Card className="bg-emerald-50 text-sm text-emerald-900">{pesan}</Card> : null}
      <div className="flex gap-2">
        <Button variant={tab === "materi" ? "utama" : "halus"} onClick={() => setTab("materi")}>
          Materi
        </Button>
        <Button variant={tab === "soal" ? "utama" : "halus"} onClick={() => setTab("soal")}>
          Bank soal
        </Button>
      </div>
      {memuat ? <Memuat /> : null}

      {tab === "materi" ? (
        <>
          <Card>
            <Judul sub="Materi punya petunjuk bertahap dan pembahasan. Siswa membuka pembahasan setelah mencoba.">
              Tambah materi
            </Judul>
            <div className="grid gap-2">
              <Field label="Judul">
                <Input value={formM.title} onChange={(e) => setFormM({ ...formM, title: e.target.value })} />
              </Field>
              <div className="grid gap-2 sm:grid-cols-3">
                <Field label="Mapel">
                  <Select value={formM.subject} onChange={(e) => setFormM({ ...formM, subject: e.target.value })}>
                    {MAPEL.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Jenjang">
                  <Select value={formM.jenjang} onChange={(e) => setFormM({ ...formM, jenjang: e.target.value })}>
                    {JENJANG.map((j) => (
                      <option key={j}>{j}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Topik">
                  <Input value={formM.topic} onChange={(e) => setFormM({ ...formM, topic: e.target.value })} placeholder="Pecahan" />
                </Field>
              </div>
              <Field label="Kelas (opsional)">
                <Select value={formM.classId} onChange={(e) => setFormM({ ...formM, classId: e.target.value })}>
                  <option value="">Tanpa kelas (semua jenjang sama)</option>
                  {kelas.map((k) => (
                    <option key={k.kelas.id} value={k.kelas.id}>
                      {k.kelas.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Isi materi">
                <Textarea value={formM.content} onChange={(e) => setFormM({ ...formM, content: e.target.value })} />
              </Field>
              <Field label="Petunjuk bertahap (satu per baris)">
                <Textarea value={formM.hints} onChange={(e) => setFormM({ ...formM, hints: e.target.value })} />
              </Field>
              <Field label="Pembahasan">
                <Textarea value={formM.solution} onChange={(e) => setFormM({ ...formM, solution: e.target.value })} />
              </Field>
              <Field label="Berkas untuk siswa (opsional, maksimal 2 MB)">
                <input
                  key={berkas ? "isi" : "kosong"}
                  type="file"
                  accept=".pdf,.docx,.pptx,.xlsx,.txt,.png,.jpg,.jpeg"
                  onChange={(e) => setBerkas(e.target.files?.[0] ?? null)}
                  className="min-h-11 w-full text-sm"
                />
              </Field>
              <Button onClick={() => void simpanMateri()} disabled={!formM.title || !formM.content}>
                Simpan materi
              </Button>
            </div>
          </Card>
          <Card>
            <Judul>Materi sekolah saya</Judul>
            {!materi.length && !memuat ? <Kosong pesan="Belum ada materi." /> : null}
            <div className="grid gap-2">
              {materi.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-sm font-bold">{m.title}</p>
                  <p className="text-xs text-slate-600">
                    {m.subject} · {m.jenjang} · {m.topic}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-700">{m.content}</p>
                  <div className="mt-2 flex gap-2">
                    <Button variant="kedua" onClick={() => void editMateri(m)}>
                      Ubah
                    </Button>
                    <Button variant="bahaya" onClick={() => void hapusMateri(m)}>
                      Hapus
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : (
        <>
          <Card>
            <Judul sub="Soal punya petunjuk dan pembahasan. Soal contoh dari sistem ditandai 'belum diperiksa guru'.">
              {formS.id ? "Ubah soal" : "Tambah soal"}
            </Judul>
            <div className="grid gap-2">
              <div className="grid gap-2 sm:grid-cols-3">
                <Field label="Mapel">
                  <Select value={formS.subject} onChange={(e) => setFormS({ ...formS, subject: e.target.value })}>
                    {MAPEL.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Jenjang">
                  <Select value={formS.jenjang} onChange={(e) => setFormS({ ...formS, jenjang: e.target.value })}>
                    {JENJANG.map((j) => (
                      <option key={j}>{j}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Topik">
                  <Input value={formS.topic} onChange={(e) => setFormS({ ...formS, topic: e.target.value })} />
                </Field>
              </div>
              <Field label="Teks soal">
                <Textarea value={formS.stem} onChange={(e) => setFormS({ ...formS, stem: e.target.value })} />
              </Field>
              <div className="grid gap-2 sm:grid-cols-2">
              <p className="text-xs text-slate-600">Untuk soal isian, isi hanya satu kotak pilihan dengan jawaban yang benar.</p>
                {formS.options.map((o, i) => (
                  <Field key={i} label={`Pilihan ${i + 1}${formS.correctIndex === i ? " (jawaban benar)" : ""}`}>
                    <Input
                      value={o}
                      onChange={(e) => {
                        const next = [...formS.options];
                        next[i] = e.target.value;
                        setFormS({ ...formS, options: next });
                      }}
                    />
                    <Button
                      variant="halus"
                      className="mt-1"
                      onClick={() => setFormS({ ...formS, correctIndex: i })}
                      type="button"
                    >
                      Tandai benar
                    </Button>
                  </Field>
                ))}
              </div>
              <Field label="Petunjuk bertahap (satu per baris)">
                <Textarea value={formS.hints} onChange={(e) => setFormS({ ...formS, hints: e.target.value })} />
              </Field>
              <Field label="Pembahasan">
                <Textarea value={formS.solution} onChange={(e) => setFormS({ ...formS, solution: e.target.value })} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={formS.reviewed}
                  onChange={(e) => setFormS({ ...formS, reviewed: e.target.checked })}
                />
                Sudah diperiksa guru
              </label>
              <div className="flex gap-2">
                <Button onClick={() => void simpanSoal()} disabled={!formS.stem}>
                  {formS.id ? "Perbarui soal" : "Simpan soal"}
                </Button>
                {formS.id ? (
                  <Button variant="halus" onClick={() => setFormS({ ...formS, id: "", stem: "", options: ["", "", "", ""] })}>
                    Batal
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>

          <Card>
            <Judul sub="Tempel JSON array berisi maksimal 100 soal, lalu impor sekaligus.">Impor JSON (untuk 90 soal)</Judul>
            <Textarea value={impor} onChange={(e) => setImpor(e.target.value)} placeholder={KONTOH_IMPOR} />
            <div className="mt-2 flex gap-2">
              <Button onClick={() => void jalankanImpor()} disabled={!impor}>
                Impor soal
              </Button>
              <Button variant="halus" onClick={() => setImpor(KONTOH_IMPOR)}>
                Isi contoh format
              </Button>
            </div>
          </Card>

          <Card>
            <Judul>Bank soal</Judul>
            {!soal.length && !memuat ? <Kosong pesan="Bank soal kosong." /> : null}
            <div className="grid gap-2">
              {soal.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge warna="indigo">{s.subject}</Badge>
                    <Badge>{s.jenjang}</Badge>
                    <Badge>{s.topic}</Badge>
                    {s.reviewed ? <Badge warna="hijau">sudah diperiksa</Badge> : <Badge warna="kuning">belum diperiksa guru</Badge>}
                  </div>
                  <p className="mt-1 text-sm">{s.stem}</p>
                  <ol className="mt-1 list-decimal pl-5 text-xs text-slate-700">
                    {s.options.map((o, i) => (
                      <li key={i} className={i === s.correctIndex ? "font-bold text-emerald-800" : ""}>
                        {o}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-1 text-xs text-slate-600">Pembahasan: {s.solution}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button variant="kedua" onClick={() => editSoal(s)}>
                      Ubah
                    </Button>
                    <Button variant="bahaya" onClick={() => void hapusSoal(s)}>
                      Hapus
                    </Button>
                    <Button variant="halus" onClick={() => void buatDraf(s)}>
                      Asisten Guru: draf kunci
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <Judul sub="Draf dari Asisten Guru. Guru harus menyetujui sebelum dipakai.">Draf kunci & pembahasan</Judul>
            {!draf.length ? <Kosong pesan="Belum ada draf." /> : null}
            <div className="grid gap-2">
              {draf.map((d) => (
                <div key={d.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                  <p className="text-xs text-slate-600">{d.stem.slice(0, 80)}...</p>
                  <p className="mt-1 whitespace-pre-wrap">{d.keyDraft}</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{d.solutionDraft}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <Badge warna={d.status === "disetujui" ? "hijau" : "kuning"}>{d.status}</Badge>
                    {d.status !== "disetujui" ? (
                      <Button variant="kedua" onClick={() => void setujui(d.id)}>
                        Setujui
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
