/** Permintaan yang mengubah data hanya diterima dari situs ini sendiri. */
export function asalSama(h: Headers): boolean {
  const situs = h.get("sec-fetch-site");
  if (situs) return situs === "same-origin";
  const origin = h.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === (h.get("x-forwarded-host") ?? h.get("host"));
  } catch {
    return false;
  }
}
