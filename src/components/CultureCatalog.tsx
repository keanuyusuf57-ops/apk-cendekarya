"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat } from "@/components/ui";

type CultureData = {
  entries: {
    id: string;
    category: string;
    name: string;
    province: string | null;
    summary: string;
    content: string;
    sourceUrl: string | null;
  }[];
  regionalLanguages: {
    id: string;
    language: string;
    province: string | null;
    word: string;
    script: string | null;
    meaning: string;
    usageExample: string | null;
    sourceUrl: string | null;
  }[];
};

type Explanation = {
  response: string | null;
  pesan?: string;
  sources: { title: string; url: string | null }[];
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

export function CultureCatalog() {
  const [data, setData] = useState<CultureData>({ entries: [], regionalLanguages: [] });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [explanationError, setExplanationError] = useState("");
  const [explaining, setExplaining] = useState(false);

  const explain = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setExplanation(null);
    setExplanationError("");
    setExplaining(true);
    try {
      const result = await api("/api/ai/literacy", {
        method: "POST",
        body: JSON.stringify({ query }),
      });
      setExplanation(result as Explanation);
    } catch (cause) {
      setExplanationError(cause instanceof Error ? cause.message : "Penjelasan literasi gagal dimuat.");
    } finally {
      setExplaining(false);
    }
  };

  useEffect(() => {
    void api("/api/culture")
      .then((response) => setData(response as CultureData))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Gagal memuat pustaka budaya."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="grid gap-3">
      {error ? <Gagal pesan={error} /> : null}
      <Card>
        <Judul sub="Jawaban merujuk pada bacaan dan konten budaya terverifikasi di lembagamu.">
          Agen Literasi & Budaya
        </Judul>
        <form className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={(event) => void explain(event)}>
          <Field label="Topik atau kata yang ingin dipelajari">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} minLength={2} maxLength={160} required />
          </Field>
          <Button type="submit" disabled={explaining || query.trim().length < 2}>
            {explaining ? "Mencari referensi..." : "Jelaskan dari referensi"}
          </Button>
        </form>
        {explanationError ? <div className="mt-2"><Gagal pesan={explanationError} /></div> : null}
        {explanation ? (
          <div className="mt-3 rounded-xl bg-indigo-50 p-3 text-sm">
            {explanation.response
              ? <p>{explanation.response}</p>
              : <p className="text-slate-700">{explanation.pesan}</p>}
            {explanation.sources.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                {explanation.sources.map((source, index) => {
                  const href = sourceLink(source.url);
                  return (
                    <li key={`${source.title}-${index}`}>
                      {href ? <a href={href} target="_blank" rel="noreferrer" className="underline">{source.title}</a> : source.title}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Card>
      <Card>
        <Judul sub="Artikel budaya dan kosakata yang sudah lolos moderasi lembaga.">Pustaka Budaya Nusantara</Judul>
        {loading ? <Memuat /> : null}
        {!loading && !data.entries.length ? <Kosong pesan="Belum ada entri budaya terverifikasi untuk lembagamu." /> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {data.entries.map((entry) => {
            const href = sourceLink(entry.sourceUrl);
            return (
              <article key={entry.id} className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                  {entry.category.replaceAll("_", " ")}{entry.province ? ` · ${entry.province}` : ""}
                </p>
                <h3 className="mt-1 text-sm font-bold">{entry.name}</h3>
                <p className="mt-1 text-sm text-slate-700">{entry.summary}</p>
                {entry.content ? <p className="mt-2 text-sm text-slate-600">{entry.content}</p> : null}
                {href ? <a className="mt-2 inline-block text-sm font-semibold text-indigo-700 underline" href={href} target="_blank" rel="noreferrer">Buka sumber</a> : null}
              </article>
            );
          })}
        </div>
      </Card>
      <Card>
        <Judul sub="Kosakata, makna, contoh penggunaan, dan aksara daerah bila tersedia.">Bahasa & aksara daerah</Judul>
        {!loading && !data.regionalLanguages.length ? <Kosong pesan="Belum ada kosakata terverifikasi." /> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {data.regionalLanguages.map((word) => {
            const href = sourceLink(word.sourceUrl);
            return (
              <article key={word.id} className="rounded-xl border border-slate-200 p-3">
                <h3 className="text-sm font-bold">{word.word} · {word.language}</h3>
                <p className="text-xs text-slate-600">{word.province ?? "Bahasa daerah"}{word.script ? ` · Aksara: ${word.script}` : ""}</p>
                <p className="mt-1 text-sm">{word.meaning}</p>
                {word.usageExample ? <p className="mt-1 text-xs text-slate-600">Contoh: {word.usageExample}</p> : null}
                {href ? <a className="mt-2 inline-block text-sm font-semibold text-indigo-700 underline" href={href} target="_blank" rel="noreferrer">Sumber</a> : null}
              </article>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
