import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Sotto il titolo di una pagina c'è una frase sola, al massimo 18 parole: cosa trovi qui (carta dei testi, 26/12/2026). Com'è fatta la
 * pagina e da dove arrivano i dati stanno nella «i». Si guardano i `subtitle` scritti a mano; un pezzo calcolato (`${…}`) vale una parola.
 */
const MASSIMO = 18;
/** Pagine che hanno ancora un sottotitolo lungo: quando se ne accorcia uno, la sua riga si toglie. Non aggiungerne. */
const DA_ACCORCIARE: string[] = [];

const APP = path.join(process.cwd(), "src/app");
const file = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? file(path.join(d, e.name)) : e.name.endsWith(".tsx") ? [path.join(d, e.name)] : []));
/** Il valore di `subtitle=`: tra virgolette o tra graffe (contando quelle dentro). */
function valore(s: string): string {
  if (s[0] !== "{") return s.slice(1, s.indexOf(s[0], 1));
  let n = 0;
  for (let i = 0; i < s.length; i++) { if (s[i] === "{") n++; else if (s[i] === "}" && --n === 0) return s.slice(1, i); }
  return s;
}
/** I testi scritti in un'espressione, uno per ogni ramo: tra virgolette o tra accenti gravi, con ogni `${…}` ridotto a una parola. */
function testi(v: string): string[] {
  let x = v;
  for (let prima = ""; prima !== x; ) { prima = x; x = x.replace(/\$\{[^{}]*\}/g, "N"); }
  const dentro = [...x.matchAll(/"([^"]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2]);
  return dentro.length ? dentro : [x];
}
const parole = (t: string) => t.replace(/&apos;/g, "'").split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;

const lunghi = file(APP).flatMap((f) => [...fs.readFileSync(f, "utf8").matchAll(/\bsubtitle=(?=["{])/g)].flatMap((m) => {
  const t = testi(valore(fs.readFileSync(f, "utf8").slice(m.index! + m[0].length))).sort((a, b) => parole(b) - parole(a))[0] ?? "";
  return parole(t) > MASSIMO ? [{ dove: path.relative(APP, f), n: parole(t), testo: t }] : [];
}));

describe("sotto il titolo una frase sola", () => {
  it(`al massimo ${MASSIMO} parole`, () => {
    expect(lunghi.filter((x) => !DA_ACCORCIARE.includes(x.dove)).map((x) => `${x.dove}: ${x.n} parole, «${x.testo}»`)).toEqual([]);
  });
});
