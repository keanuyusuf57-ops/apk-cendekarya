"use client";

import { useEffect, useState } from "react";
import { api, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat, Textarea } from "@/components/ui";

type Activity = {
  id: string;
  title: string;
  description: string;
  startsAt: string | null;
  endsAt: string | null;
  category: string | null;
  domain: string | null;
};

export function EcosystemActivities() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [duration, setDuration] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [reflection, setReflection] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void api("/api/activities")
      .then((response) => setActivities((response.activities ?? []) as Activity[]))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Gagal memuat kegiatan."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          setRunning(false);
          setMessage("Sesi fokus selesai. Simpan catatan sesi jika kamu ingin mencatatnya.");
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const saveFocus = async () => {
    setSaving(true);
    setError("");
    try {
      const minutes = Math.max(1, duration - Math.ceil(remaining / 60));
      await api("/api/focus", {
        method: "POST",
        body: JSON.stringify({ durationMinutes: minutes, reflection }),
      });
      setMessage("Sesi fokus dan refleksimu tersimpan.");
      setRemaining(duration * 60);
      setReflection("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal menyimpan sesi fokus.");
    } finally {
      setSaving(false);
    }
  };

  const seconds = String(remaining % 60).padStart(2, "0");
  const minutes = String(Math.floor(remaining / 60)).padStart(2, "0");

  return (
    <div className="grid gap-3">
      {error ? <Gagal pesan={error} /> : null}
      {message ? <Card className="bg-emerald-50 text-sm text-emerald-900">{message}</Card> : null}
      <Card>
        <Judul sub="Pilih durasi yang nyaman, fokus pada satu hal, lalu tulis refleksi singkat.">Fokus & refleksi</Judul>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Durasi fokus (menit)">
            <Input type="number" min={1} max={180} value={duration} disabled={running}
              onChange={(event) => {
                const next = Math.min(180, Math.max(1, Number(event.target.value) || 1));
                setDuration(next);
                setRemaining(next * 60);
              }} />
          </Field>
          <p className="font-mono text-3xl font-bold" aria-live="polite">{minutes}:{seconds}</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => setRunning((value) => !value)}>{running ? "Jeda" : "Mulai / lanjutkan"}</Button>
          <Button variant="kedua" onClick={() => { setRunning(false); setRemaining(duration * 60); }}>Atur ulang</Button>
        </div>
        <Field label="Refleksi (opsional)">
          <Textarea maxLength={800} value={reflection} onChange={(event) => setReflection(event.target.value)} placeholder="Apa yang sudah kamu pahami atau ingin coba lagi?" />
        </Field>
        <Button className="mt-2" disabled={saving || running || remaining === duration * 60} onClick={() => void saveFocus()}>
          {saving ? "Menyimpan..." : "Simpan sesi fokus"}
        </Button>
      </Card>
      <Card>
        <Judul sub="Kegiatan dari kategori lembaga, termasuk karier, keterampilan digital, dan proyek sosial.">Kegiatan belajar & dampak</Judul>
        {loading ? <Memuat /> : null}
        {!loading && !activities.length ? <Kosong pesan="Belum ada kegiatan terbit. Minta guru atau lembaga menambahkan kegiatan." /> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {activities.map((activity) => (
            <article key={activity.id} className="rounded-xl border border-slate-200 p-3">
              {activity.category ? <p className="text-xs font-semibold text-indigo-700">{activity.domain}: {activity.category}</p> : null}
              <h3 className="mt-1 text-sm font-bold">{activity.title}</h3>
              <p className="mt-1 text-sm text-slate-700">{activity.description}</p>
              {activity.startsAt ? <p className="mt-2 text-xs text-slate-500">{new Date(activity.startsAt).toLocaleString("id-ID")}</p> : null}
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
