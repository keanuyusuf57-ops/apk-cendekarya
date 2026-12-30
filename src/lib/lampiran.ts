export type Lampiran = { nama: string; data: string };
export const MAKS_LAMPIRAN = 2 * 1024 * 1024;
const JENIS = /\.(pdf|docx|pptx|xlsx|txt|png|jpe?g)$/i;

/** null = tanpa lampiran; string = alasan ditolak. */
export function periksaLampiran(v: unknown): Lampiran | null | string {
  if (v === undefined || v === null) return null;
  const { nama, data } = v as Partial<Lampiran>;
  if (typeof nama !== "string" || typeof data !== "string" || !JENIS.test(nama)) return "Berkas harus PDF, Word, PowerPoint, Excel, teks, atau gambar.";
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length * 0.75 > MAKS_LAMPIRAN + 2) return "Ukuran berkas maksimal 2 MB.";
  return { nama: nama.replace(/[^\w.() -]/g, "_").slice(-100), data };
}
