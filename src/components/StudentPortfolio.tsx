"use client";

import { useEffect, useState } from "react";
import { api, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Select, Textarea } from "@/components/ui";

type Entry = {
  id: string;
  title: string;
  description: string;
  artifactUrl: string | null;
  visibility: string;
  reviewStatus: string;
  createdAt: string;
};

export function StudentPortfolio() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [artifactUrl, setArtifactUrl] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const reload = async () => {
    try {
      const response = await api("/api/portfolio");
      setEntries((response.entries ?? []) as Entry[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat portofolio.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void api("/api/portfolio")
      .then((response) => {
        if (active) setEntries((response.entries ?? []) as Entry[]);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Gagal memuat portofolio.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await api("/api/portfolio", {
        method: "POST",
        body: JSON.stringify({ title, description, artifactUrl: artifactUrl || undefined, visibility }),
      });
      setTitle("");
      setDescription("");
      setArtifactUrl("");
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal menyimpan karya.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-3">
      <Card>
        <Judul sub="Karya yang dikirim untuk ditampilkan melewati moderasi terlebih dahulu.">Portofolio belajar</Judul>
        {error ? <Gagal pesan={error} /> : null}
        <div className="grid gap-2">
          <Field label="Judul karya"><Input maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
          <Field label="Deskripsi"><Textarea maxLength={2_000} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          <Field label="Tautan karya (opsional, HTTPS)"><Input type="url" value={artifactUrl} onChange={(event) => setArtifactUrl(event.target.value)} /></Field>
          <Field label="Visibilitas">
            <Select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
              <option value="private">Pribadi</option>
              <option value="tenant">Lembaga (setelah moderasi)</option>
              <option value="public">Publik (setelah moderasi)</option>
            </Select>
          </Field>
          <Button disabled={saving || title.trim().length < 2} onClick={() => void save()}>{saving ? "Menyimpan..." : "Simpan karya"}</Button>
        </div>
      </Card>
      <Card>
        <Judul>Karyaku</Judul>
        {loading ? <Memuat /> : null}
        {!loading && !entries.length ? <Kosong pesan="Belum ada karya tersimpan." /> : null}
        <div className="grid gap-2">
          {entries.map((entry) => (
            <article key={entry.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="text-sm font-bold">{entry.title}</h3>
                <span className="text-xs text-slate-600">{entry.reviewStatus} · {entry.visibility}</span>
              </div>
              <p className="mt-1 text-sm">{entry.description}</p>
              {entry.artifactUrl ? <a href={entry.artifactUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-indigo-700 underline">Lihat karya</a> : null}
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
