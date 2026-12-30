"use client";

import { useEffect, useState } from "react";
import { api, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Textarea } from "@/components/ui";

type Challenge = {
  id: string;
  title: string;
  prompt: string;
  dueAt: string | null;
  cultureEntryId: string | null;
};

export function CreativeStudio() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void api("/api/creative")
      .then((response) => {
        if (active) setChallenges((response.challenges ?? []) as Challenge[]);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Gagal memuat tantangan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const submit = async (challengeId: string) => {
    setError("");
    try {
      await api("/api/creative", {
        method: "POST",
        body: JSON.stringify({
          challengeId,
          title: titles[challengeId] ?? "",
          description: descriptions[challengeId] ?? "",
          artifactUrl: urls[challengeId] || undefined,
        }),
      });
      setMessage("Karyamu terkirim dan menunggu moderasi.");
      setTitles((current) => ({ ...current, [challengeId]: "" }));
      setDescriptions((current) => ({ ...current, [challengeId]: "" }));
      setUrls((current) => ({ ...current, [challengeId]: "" }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal mengirim karya.");
    }
  };

  return (
    <div className="grid gap-3">
      {error ? <Gagal pesan={error} /> : null}
      {message ? <Card className="bg-emerald-50 text-sm text-emerald-900">{message}</Card> : null}
      <Card>
        <Judul sub="Unggah tautan karya orisinal untuk tantangan yang dikurasi lembagamu.">Studio Kreatif · Tantangan Karya Budaya</Judul>
        {loading ? <Memuat /> : null}
        {!loading && !challenges.length ? <Kosong pesan="Belum ada tantangan budaya yang diterbitkan." /> : null}
        <div className="grid gap-3">
          {challenges.map((challenge) => (
            <article key={challenge.id} className="rounded-xl border border-slate-200 p-3">
              <h3 className="text-sm font-bold">{challenge.title}</h3>
              <p className="mt-1 text-sm">{challenge.prompt}</p>
              {challenge.dueAt ? <p className="mt-1 text-xs text-slate-500">Tenggat: {new Date(challenge.dueAt).toLocaleString("id-ID")}</p> : null}
              <div className="mt-3 grid gap-2">
                <Field label="Judul karya">
                  <Input maxLength={160} value={titles[challenge.id] ?? ""} onChange={(event) => setTitles((current) => ({ ...current, [challenge.id]: event.target.value }))} />
                </Field>
                <Field label="Cerita atau deskripsi karya">
                  <Textarea maxLength={2_000} value={descriptions[challenge.id] ?? ""} onChange={(event) => setDescriptions((current) => ({ ...current, [challenge.id]: event.target.value }))} />
                </Field>
                <Field label="Tautan karya (opsional, HTTPS)">
                  <Input type="url" value={urls[challenge.id] ?? ""} onChange={(event) => setUrls((current) => ({ ...current, [challenge.id]: event.target.value }))} />
                </Field>
                <Button onClick={() => void submit(challenge.id)}>Kirim untuk moderasi</Button>
              </div>
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
