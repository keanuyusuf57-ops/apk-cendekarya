"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Tutor } from "@/components/Tutor";
import { api, Button, Card, Field, Gagal, Input, Select } from "@/components/ui";

type Pilihan = "petunjuk" | "draf" | "budaya";

type DraftResponse = {
  status: string;
  moderationNotes: string[];
  questions: { format: string; prompt: string; options?: string[]; explanation: string }[];
  sources: { title: string; url: string | null }[];
};

const MODERATION_LABELS: Record<string, string> = {
  possible_unsafe_content: "Periksa kesesuaian dan keamanan konten.",
  possible_answer_in_prompt: "Kemungkinan jawaban tercantum di dalam soal.",
  possible_source_overlap: "Kemungkinan ada kemiripan dengan sumber.",
  possible_personal_data: "Kemungkinan terdapat data pribadi.",
};

const PILIHAN: { id: Pilihan; label: string; deskripsi: string }[] = [
  { id: "petunjuk", label: "Agen Mentor · Petunjuk", deskripsi: "Ceritakan bagian yang sedang kamu pelajari." },
  { id: "draf", label: "Agen Kurator Kuis · Draf", deskripsi: "Buat latihan awal yang tetap perlu diperiksa guru." },
  { id: "budaya", label: "Agen Literasi Budaya", deskripsi: "Jelajahi referensi budaya dan bacaan terverifikasi." },
];

export function AsistenBelajar() {
  const [pilihan, setPilihan] = useState<Pilihan>("petunjuk");
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState("Matematika");
  const [jenjang, setJenjang] = useState("SMA");
  const [format, setFormat] = useState<"multiple_choice" | "essay" | "mixed">("multiple_choice");
  const [draft, setDraft] = useState<DraftResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const buatDraf = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setDraft(null);
    setLoading(true);
    try {
      const response = await api("/api/quiz/generate", {
        method: "POST",
        body: JSON.stringify({ topic, subject, jenjang, format, questionCount: 3 }),
      });
      setDraft(response.draf as DraftResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Draf belum bisa dibuat.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-3">
      <Card>
        <h1 className="text-lg font-bold">Asisten Belajar</h1>
        <p className="mt-1 text-sm text-slate-600">Pilih bantuan yang kamu perlukan.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {PILIHAN.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setPilihan(item.id); setError(""); }}
              aria-pressed={pilihan === item.id}
              className={`min-h-16 rounded-xl border p-3 text-left ${
                pilihan === item.id ? "border-indigo-700 bg-indigo-50" : "border-slate-200 bg-white"
              }`}
            >
              <span className="block text-sm font-bold">{item.label}</span>
              <span className="mt-1 block text-xs text-slate-600">{item.deskripsi}</span>
            </button>
          ))}
        </div>
      </Card>

      {pilihan === "petunjuk" ? <Tutor subject={subject} /> : null}

      {pilihan === "draf" ? (
        <Card>
          <h2 className="text-base font-bold">Agen Kurator Kuis · Buat Draf Soal</h2>
          <p className="mt-1 text-xs text-slate-600">
            Draf tidak masuk ke ujian. Guru perlu memeriksa soal dan sumbernya terlebih dahulu.
          </p>
          <form className="mt-3 grid gap-3" onSubmit={(event) => void buatDraf(event)}>
            <Field label="Topik">
              <Input required minLength={3} maxLength={160} value={topic}
                onChange={(event) => setTopic(event.target.value)} placeholder="Contoh: fungsi kuadrat" />
            </Field>
            <Field label="Mata pelajaran">
              <Input required minLength={2} maxLength={100} value={subject}
                onChange={(event) => setSubject(event.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Jenjang">
                <Select value={jenjang} onChange={(event) => setJenjang(event.target.value)}>
                  <option value="SD">SD</option>
                  <option value="SMP">SMP</option>
                  <option value="SMA">SMA</option>
                </Select>
              </Field>
              <Field label="Bentuk soal">
                <Select value={format} onChange={(event) => setFormat(event.target.value as typeof format)}>
                  <option value="multiple_choice">Pilihan ganda</option>
                  <option value="essay">Uraian</option>
                  <option value="mixed">Campuran</option>
                </Select>
              </Field>
            </div>
            {error ? <Gagal pesan={error} /> : null}
            <Button type="submit" disabled={loading || topic.trim().length < 3}>
              {loading ? "Sedang menyiapkan..." : "Buat draf"}
            </Button>
          </form>
          {draft ? (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3">
              <p className="text-sm font-bold">Draf tersimpan — menunggu tinjauan guru</p>
              <p className="mt-1 text-xs text-slate-600">Status: {draft.status}</p>
              <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2 text-xs">
                <p className="font-bold">Pemeriksaan Agen Moderator</p>
                {draft.moderationNotes.length ? (
                  <ul className="mt-1 list-disc pl-4">
                    {draft.moderationNotes.map((note) => (
                      <li key={note}>{MODERATION_LABELS[note] ?? "Perlu tinjauan manual."}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-slate-600">
                    Pemeriksaan otomatis tidak menemukan indikator; guru tetap perlu meninjau draf.
                  </p>
                )}
              </div>
              <ol className="mt-3 list-decimal space-y-3 pl-5">
                {draft.questions.map((question, index) => (
                  <li key={`${index}-${question.prompt.slice(0, 20)}`} className="text-sm">
                    <p className="font-semibold">{question.prompt}</p>
                    {question.options?.length ? (
                      <ul className="mt-1 list-disc pl-5 text-slate-700">
                        {question.options.map((option) => <li key={option}>{option}</li>)}
                      </ul>
                    ) : null}
                    <p className="mt-1 text-xs text-slate-600">{question.explanation}</p>
                  </li>
                ))}
              </ol>
              {draft.sources.length ? (
                <div className="mt-3 border-t border-amber-200 pt-2">
                  <p className="text-xs font-bold">Bahan rujukan untuk diperiksa</p>
                  <ul className="mt-1 list-disc pl-5 text-xs">
                    {draft.sources.map((source) => (
                      <li key={`${source.title}-${source.url}`}>
                        {source.url ? <a href={source.url} className="underline" target={source.url.startsWith("http") ? "_blank" : undefined} rel={source.url.startsWith("http") ? "noreferrer" : undefined}>{source.title}</a> : source.title}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      {pilihan === "budaya" ? (
        <Card>
          <h2 className="text-base font-bold">Info Budaya & Buku</h2>
          <p className="mt-1 text-sm text-slate-600">Pilih katalog yang ingin dibuka.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/siswa/budaya" className="inline-flex min-h-11 items-center rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white">
              Budaya Nusantara
            </Link>
            <Link href="/siswa/perpustakaan" className="inline-flex min-h-11 items-center rounded-xl border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-800">
              Buku & artikel
            </Link>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
