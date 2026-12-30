// Soal isian disimpan sebagai soal dengan satu "pilihan": pilihan itu kuncinya.
export const adalahIsian = (options: string[]) => options.length === 1;
const rapikan = (s: string) => s.trim().toLowerCase().replace(/(\d),(\d)/g, "$1.$2").replace(/\s+/g, " ").replace(/\.$/, "");
export function cocok(jawaban: string, kunci: string): boolean {
  const a = rapikan(jawaban);
  const b = rapikan(kunci);
  return a !== "" && (a === b || (b !== "" && Number(a) === Number(b)));
}
/** Kunci tidak boleh ikut terkirim ke siswa. */
export const tanpaKunci = <
  T extends { options: string[]; correctIndex?: unknown; solution?: unknown },
>(
  q: T,
): Omit<T, "correctIndex" | "solution"> & { options: string[] } => {
  const safe = { ...q, options: adalahIsian(q.options) ? [] : q.options };
  delete safe.correctIndex;
  delete safe.solution;
  return safe;
};
