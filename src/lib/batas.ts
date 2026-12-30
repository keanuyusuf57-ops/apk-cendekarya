// Disimpan di memori: cukup untuk satu server, hilang saat server dimulai ulang.
const gagal = new Map<string, number[]>();
const JENDELA = 15 * 60_000;
export const MAKS_GAGAL = 5;
const baru = (k: string, now: number) => (gagal.get(k) ?? []).filter((t) => now - t < JENDELA);
export const terblokir = (k: string, now = Date.now()) => baru(k, now).length >= MAKS_GAGAL;
export const catatGagal = (k: string, now = Date.now()) => void gagal.set(k, [...baru(k, now), now]);
export const hapusGagal = (k: string) => void gagal.delete(k);
