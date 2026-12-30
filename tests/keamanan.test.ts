import { describe, expect, it } from "vitest";
import { asalSama } from "../src/lib/asal";
import * as batas from "../src/lib/batas";

describe("keamanan permintaan dan pembatasan percobaan", () => {
  it("menerima permintaan same-origin dan menolak lintas situs/tanpa asal", () => {
    expect(asalSama(new Headers({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(asalSama(new Headers({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(asalSama(new Headers())).toBe(false);
    expect(asalSama(new Headers({ origin: "http://a.id", host: "a.id" }))).toBe(true);
  });

  it("memblokir percobaan berulang sampai jendela waktunya lewat", () => {
    const key = "test-login-limit";
    for (let index = 0; index < 5; index += 1) batas.catatGagal(key, 0);
    expect(batas.terblokir(key, 1)).toBe(true);
    expect(batas.terblokir(key, 900_000)).toBe(false);
  });
});
