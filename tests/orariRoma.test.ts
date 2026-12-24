import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Date e ore sempre nell'ora di Roma: il sito gira in UTC, quindi una data scritta dal server senza fuso esce una o due ore
 * indietro, e scritta di nuovo dal browser cambia sotto gli occhi. Si usano `fmtDate` e `fmtDateTime`, o si scrive il fuso.
 */
const OPZIONI_DI_DATA = /\b(dateStyle|timeStyle|day|month|hour|minute|weekday)\s*:/;
/** Il pezzo prima di .toLocaleString: `new Date(…)` o un nome che finisce come un istante (eseguitoIl, createdAt…). */
const E_UN_ISTANTE = /(new Date\((?:[^()]|\([^()]*\))*\)|[a-z]\w*(?:Il|At))[!?]?$/;

function senzaFuso(testo: string): string[] {
  const out: string[] = [];
  for (const m of testo.matchAll(/\.toLocale(Date|Time)?String\(/g)) {
    let i = m.index! + m[0].length, aperte = 1;
    for (; i < testo.length && aperte; i++) { if (testo[i] === "(") aperte++; else if (testo[i] === ")") aperte--; }
    const argomenti = testo.slice(m.index! + m[0].length, i - 1);
    const data = !!m[1] || OPZIONI_DI_DATA.test(argomenti) || E_UN_ISTANTE.test(testo.slice(Math.max(0, m.index! - 120), m.index!));
    if (data && !/timeZone/.test(argomenti)) out.push(testo.slice(Math.max(0, m.index! - 40), i).replace(/\s+/g, " "));
  }
  return out;
}

const sorgenti = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sorgenti(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));

describe("date e ore nell'ora di Roma", () => {
  it("distingue le date dai numeri", () => {
    expect(senzaFuso('new Date(r.eseguitoIl).toLocaleString("it-IT")')).toHaveLength(1);
    expect(senzaFuso('run.eseguitoIl.toLocaleString("it-IT")')).toHaveLength(1);
    expect(senzaFuso('new Date(iso).toLocaleString("it-IT", { dateStyle: "short" })')).toHaveLength(1);
    expect(senzaFuso('d.toLocaleTimeString("it-IT", { hour: "2-digit" })')).toHaveLength(1);
    expect(senzaFuso('new Date(x.il).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit" })')).toEqual([]);
    expect(senzaFuso('r.totale.toLocaleString("it-IT", { maximumFractionDigits: 1 })')).toEqual([]);
  });
  it("nessuna data senza fuso nel sito", () => {
    const trovate = sorgenti(path.join(process.cwd(), "src")).flatMap((f) => senzaFuso(fs.readFileSync(f, "utf8")).map((x) => `${path.relative(process.cwd(), f)}: ${x}`));
    expect(trovate).toEqual([]);
  });
});
