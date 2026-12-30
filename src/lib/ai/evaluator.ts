/**
 * PEMERIKSA HITUNGAN (pekerja AI berbasis kode, tidak memanggil model).
 * Evaluator ekspresi matematika aman: tanpa eval, tanpa akses objek.
 */

type Tok = { type: "num" | "op" | "lp" | "rp" | "fn" | "comma"; value: string };

const FUNCS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  akar: Math.sqrt,
  abs: Math.abs,
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  log: Math.log10,
  ln: Math.log,
};

function tokenize(input: string): Tok[] {
  const src = input
    .replace(/\s+/g, "")
    .replace(/×|·/g, "*")
    .replace(/÷|:/g, "/")
    .replace(/−/g, "-")
    .replace(/,(?=\d)/g, ".")
    .replace(/\^/g, "^")
    .toLowerCase();
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j += 1;
      toks.push({ type: "num", value: src.slice(i, j) });
      i = j;
      continue;
    }
    if (/[a-z]/.test(c)) {
      let j = i;
      while (j < src.length && /[a-z]/.test(src[j])) j += 1;
      const word = src.slice(i, j);
      if (!(word in FUNCS)) throw new Error(`fungsi tak dikenal: ${word}`);
      toks.push({ type: "fn", value: word });
      i = j;
      continue;
    }
    if ("+-*/^%".includes(c)) {
      toks.push({ type: "op", value: c });
      i += 1;
      continue;
    }
    if (c === "(") {
      toks.push({ type: "lp", value: c });
      i += 1;
      continue;
    }
    if (c === ")") {
      toks.push({ type: "rp", value: c });
      i += 1;
      continue;
    }
    throw new Error(`karakter tak dikenal: ${c}`);
  }
  return toks;
}

function evaluate(tokens: Tok[]): number {
  let pos = 0;
  const peek = () => tokens[pos];

  function parseExpr(): number {
    let left = parseTerm();
    while (peek() && peek().type === "op" && "+-".includes(peek().value)) {
      const op = tokens[pos++].value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePow();
    while (peek() && peek().type === "op" && "*/%".includes(peek().value)) {
      const op = tokens[pos++].value;
      const right = parsePow();
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
    return left;
  }

  function parsePow(): number {
    const base = parseUnary();
    if (peek() && peek().type === "op" && peek().value === "^") {
      pos += 1;
      return Math.pow(base, parsePow());
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() && peek().type === "op" && peek().value === "-") {
      pos += 1;
      return -parseUnary();
    }
    if (peek() && peek().type === "op" && peek().value === "+") {
      pos += 1;
      return parseUnary();
    }
    return parseAtom();
  }

  function parseAtom(): number {
    const t = peek();
    if (!t) throw new Error("ekspresi berakhir tiba-tiba");
    if (t.type === "num") {
      pos += 1;
      const n = Number(t.value);
      if (!Number.isFinite(n)) throw new Error("angka tidak sah");
      return n;
    }
    if (t.type === "fn") {
      pos += 1;
      const fn = FUNCS[t.value];
      if (!peek() || peek().type !== "lp") throw new Error("fungsi butuh tanda kurung");
      pos += 1;
      const arg = parseExpr();
      if (!peek() || peek().type !== "rp") throw new Error("kurung tidak tertutup");
      pos += 1;
      return fn(arg);
    }
    if (t.type === "lp") {
      pos += 1;
      const inner = parseExpr();
      if (!peek() || peek().type !== "rp") throw new Error("kurung tidak tertutup");
      pos += 1;
      return inner;
    }
    throw new Error(`token tak terduga: ${t.value}`);
  }

  const result = parseExpr();
  if (pos !== tokens.length) throw new Error("sisa token tidak terpakai");
  return result;
}

export function evalMath(expression: string): { ok: boolean; value?: number; error?: string } {
  try {
    const value = evaluate(tokenize(expression));
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "ekspresi tidak sah" };
  }
}

/** Verifikasi angka: pecahan, koma desimal, satuan, dan toleransi. */
export function checkNumericAnswer(answer: string, expected: string): {
  ok: boolean;
  computed?: string;
  detail: string;
} {
  const cleaned = (s: string) =>
    s
      .toLowerCase()
      .replace(/^(jawab|jawaban|hasil|jadi)\s*(adalah|:|=)?\s*/i, "")
      .replace(/(cm|m|kg|km|rp|luas|keliling|jawabannya?)/g, "")
      .replace(/\s/g, "");
  const a = cleaned(answer);
  const e = cleaned(expected);

  const frac = /^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/;
  const ma = a.match(frac);
  const me = e.match(frac);
  if (ma && me) {
    const va = Number(ma[1]) / Number(ma[2]);
    const ve = Number(me[1]) / Number(me[2]);
    return {
      ok: Math.abs(va - ve) < 1e-6,
      computed: String(va),
      detail: `pecahan ${ma[1]}/${ma[2]} dibanding ${me[1]}/${me[2]}`,
    };
  }

  const ea = evalMath(a);
  if (!ea.ok) return { ok: false, detail: `jawaban siswa bukan ekspresi angka: ${ea.error}` };
  const ee = evalMath(e);
  if (!ee.ok) return { ok: false, detail: `kunci bukan ekspresi angka: ${ee.error}` };
  const ok = Math.abs((ea.value ?? 0) - (ee.value ?? 0)) < 1e-6;
  return {
    ok,
    computed: String(ea.value),
    detail: `hitung ${a} = ${ea.value} vs kunci ${e} = ${ee.value}`,
  };
}

/** Pemeriksa jawaban pilihan ganda: pembanding murni kode, bukan tebakan model. */
export function checkChoice(selectedIndex: number | null, correctIndex: number): boolean {
  return selectedIndex !== null && selectedIndex === correctIndex;
}
