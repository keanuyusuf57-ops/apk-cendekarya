"use client";

import { useEffect, useState } from "react";
import { api, Card, Gagal, Judul, Kosong, Memuat } from "@/components/ui";

type LibraryItem = {
  id: string;
  type: string;
  title: string;
  author: string | null;
  jenjang: string | null;
  licenseType: string;
  entitlementRequired: boolean;
  sourceUrl: string | null;
  content: string | null;
};

function sourceLink(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function LibraryCatalog() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api("/api/library")
      .then((response) => setItems((response.items ?? []) as LibraryItem[]))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Gagal memuat perpustakaan."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Card>
      <Judul sub="Katalog hanya menampilkan item yang lolos moderasi dan hak aksesnya tersedia.">Perpustakaan digital</Judul>
      {error ? <Gagal pesan={error} /> : null}
      {loading ? <Memuat /> : null}
      {!loading && !items.length ? <Kosong pesan="Belum ada bacaan terverifikasi yang tersedia untuk akunmu." /> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => {
          const href = sourceLink(item.sourceUrl);
          return (
            <article key={item.id} className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-semibold uppercase text-indigo-700">
                {item.type} · {item.licenseType.replaceAll("_", " ")}
              </p>
              <h3 className="mt-1 text-sm font-bold">{item.title}</h3>
              <p className="text-xs text-slate-600">
                {item.author ?? "Penulis tidak dicantumkan"}{item.jenjang ? ` · ${item.jenjang}` : ""}
              </p>
              {item.content ? <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.content}</p> : null}
              {href ? <a className="mt-2 inline-block text-sm font-semibold text-indigo-700 underline" href={href} target="_blank" rel="noreferrer">Buka sumber legal</a> : null}
            </article>
          );
        })}
      </div>
    </Card>
  );
}
