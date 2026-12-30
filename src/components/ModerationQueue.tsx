"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Button, Card, Gagal, Judul, Memuat } from "@/components/ui";

type ModerationResource =
  | "teacher"
  | "tenant"
  | "culture_entry"
  | "regional_language"
  | "library_item"
  | "creative_submission"
  | "student_portfolio";

type QueueItem = {
  id: string;
  tenantId?: string;
  name?: string;
  title?: string;
  word?: string;
};

const QUEUE_TYPES: { label: string; key: string; resource: ModerationResource }[] = [
  { label: "Akun guru", key: "teachers", resource: "teacher" },
  { label: "Lembaga", key: "tenants", resource: "tenant" },
  { label: "Budaya", key: "cultureEntries", resource: "culture_entry" },
  { label: "Bahasa daerah", key: "regionalLanguages", resource: "regional_language" },
  { label: "Perpustakaan", key: "libraryItems", resource: "library_item" },
  { label: "Karya kreatif", key: "creativeSubmissions", resource: "creative_submission" },
  { label: "Portofolio", key: "studentPortfolios", resource: "student_portfolio" },
];

export function ModerationQueue() {
  const [queue, setQueue] = useState<Record<string, QueueItem[]>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const result = await api("/api/admin/moderation");
      setQueue(result as Record<string, QueueItem[]>);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Antrean moderasi gagal dimuat.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  const review = async (item: QueueItem, resource: ModerationResource, status: "approved" | "rejected") => {
    setBusy(item.id);
    setError("");
    try {
      await api("/api/admin/moderation", {
        method: "PATCH",
        body: JSON.stringify({ id: item.id, resource, status }),
      });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Moderasi gagal disimpan.");
    } finally {
      setBusy("");
    }
  };

  if (!loaded) return <main id="utama" className="px-4 py-6"><Memuat /></main>;
  return (
    <main id="utama" className="space-y-4 px-4 py-6">
      <Judul sub="Tinjau dan catat keputusan atas konten yang menunggu persetujuan.">Tinjauan konten</Judul>
      {error ? <Gagal pesan={error} /> : null}
      {QUEUE_TYPES.map(({ label, key, resource }) => {
        const items = queue[key] ?? [];
        return (
          <Card key={key}>
            <h2 className="font-bold">{label} ({items.length})</h2>
            {items.length ? (
              <ul className="mt-3 space-y-3">
                {items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                    <span className="min-w-0 flex-1 text-sm">
                      {item.name ?? item.title ?? item.word ?? item.id}
                      {item.tenantId ? <span className="block text-xs text-slate-500">Tenant {item.tenantId}</span> : null}
                    </span>
                    <Button disabled={busy === item.id} onClick={() => void review(item, resource, "approved")}>Setujui</Button>
                    <Button disabled={busy === item.id} variant="bahaya" onClick={() => void review(item, resource, "rejected")}>Tolak</Button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-slate-600">Tidak ada item menunggu tinjauan.</p>}
          </Card>
        );
      })}
    </main>
  );
}
