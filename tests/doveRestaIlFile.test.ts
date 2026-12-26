import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AIUTO } from "@/content/aiuto";
import { doveRestaIlFile } from "@/domain/archivio/doveResta";

const base = { archivio: true, condividi: true as boolean | "a-parte", riservato: false, giorniPc: 120, mbPc: 40, mbSito: 25 };

describe("dove resta il file trascinato: lo scrive la zona di caricamento", () => {
  it("di base resta su questo PC e nell'archivio del sito, con chi lo vede", () => {
    expect(doveRestaIlFile(base)).toBe("resta su questo PC per 120 giorni e nell'archivio del sito per 90. Lì lo vede chi può aprire questa pagina. Sopra i 25 MB resta solo su questo PC, sopra i 40 non resta: tieni la tua copia.");
    expect(doveRestaIlFile({ ...base, riservato: true })).toMatch(/lo vedono chi l'ha caricato, il titolare e chi sceglie lui/);
  });
  it("sotto il pulsante la frase corta: quanto resta sul sito e chi lo vede; il PC e i limiti stanno in quella intera", () => {
    expect(doveRestaIlFile(base, true)).toBe("resta sul sito 90 giorni. Lì lo vede chi può aprire questa pagina.");
    expect(doveRestaIlFile({ ...base, riservato: true }, true)).toBe("resta sul sito 90 giorni. Lì lo vedono chi l'ha caricato, il titolare e chi sceglie lui.");
    expect(doveRestaIlFile({ ...base, condividi: false }, true)).toBe("resta solo su questo PC, per 120 giorni. Non va sul sito.");
    expect(doveRestaIlFile({ ...base, condividi: "a-parte" }, true)).toBeNull();
    // la zona scrive l'intera se non ha il «?» o se un file supera il limite del sito
    const z = fs.readFileSync(path.join(SRC, "components/Dropzone.tsx"), "utf8");
    expect(z).toContain("doveRestaIlFile(resta, !!voceAiuto && !pesante)"); expect(z).toContain("f.size > MAX_CONDIVISO");
  });
  it("solo su questo PC, oppure da nessuna parte", () => {
    expect(doveRestaIlFile({ ...base, condividi: false })).toBe("resta solo su questo PC, per 120 giorni. Non va sul sito. Sopra i 40 MB non resta: tieni la tua copia.");
    expect(doveRestaIlFile({ ...base, archivio: false })).toMatch(/non resta da nessuna parte/);
    expect(doveRestaIlFile({ ...base, archivio: false, condividi: false, riservato: true })).toMatch(/non resta da nessuna parte/);
  });
  it("tace dove decide la pagina o dove i file hanno il loro archivio", () => {
    expect(doveRestaIlFile({ ...base, condividi: "a-parte" })).toBeNull();
    expect(doveRestaIlFile({ ...base, condividi: false, suoArchivio: true })).toBeNull();
  });
});

type Zona = { file: string; percorso: string; tag: string };
const tsx = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsx(path.join(d, e.name)) : e.name.endsWith(".tsx") ? [path.join(d, e.name)] : []));
const SRC = path.join(process.cwd(), "src");
/** I tag <Dropzone …/> interi: si contano le graffe, perché dentro ci sono altri tag. */
function zone(): Zona[] {
  return tsx(SRC).flatMap((file) => {
    const s = fs.readFileSync(file, "utf8");
    return [...s.matchAll(/<Dropzone\b/g)].map((m) => {
      let i = m.index!, graffe = 0;
      for (; i < s.length; i++) { if (s[i] === "{") graffe++; else if (s[i] === "}") graffe--; else if (graffe === 0 && s.startsWith("/>", i)) break; }
      return { file: path.basename(file), percorso: file, tag: s.slice(m.index!, i) };
    });
  });
}
const SMENTISCE = /non (si |viene |vengono )?(salva|conserva)|non (va|vanno) (mai )?(al|sul) sito|non viene inviat|(al|sul) sito (vanno|va|arrivano|arriva|restano|resta) solo|non il file|restano solo|resta solo|(nell'archivio|per \d+ giorni)/i;

describe("nessun testo smentisce la zona", () => {
  const tutte = zone();
  it("le zone si trovano (se cambia il componente il controllo non deve tacere)", () => {
    expect(tutte.length).toBeGreaterThan(25);
  });
  const condivise = tutte.filter((z) => !/archivio=\{false\}|condividi=(\{false\}|"a-parte")/.test(z.tag));
  it("una zona che mette il file nell'archivio del sito non ha un testo o un aiuto che dice il contrario", () => {
    expect(condivise.length).toBeGreaterThan(15);
    const sbagliate = condivise.flatMap((z) => {
      const k = z.tag.match(/aiuto="([^"]+)"/)?.[1];
      const v = k ? AIUTO[k] : undefined;
      const testo = z.tag.replace(/&apos;/g, "'").replace(/<[^>]+>/g, "");
      const trovato = [testo, v ? `${v.fa} ${v.prima} ${v.nota ?? ""}` : ""].map((t) => t.match(SMENTISCE)?.[0]).filter(Boolean);
      return trovato.map((t) => `${z.file}: «${t}»`);
    });
    expect(sbagliate).toEqual([]);
  });
  it("nemmeno il resto della pagina dice che il file non si salva o resta solo sul PC", () => {
    const pagine = new Set(condivise.map((z) => z.percorso));
    // più le pagine che mostrano quella zona: il testo accanto spesso sta lì (l'anagrafica CDL)
    for (const f of tsx(SRC)) for (const m of fs.readFileSync(f, "utf8").matchAll(/from "(\.{1,2}\/[^"]+|@\/[^"]+)"/g)) {
      const usato = `${m[1].startsWith("@/") ? path.join(SRC, m[1].slice(2)) : path.resolve(path.dirname(f), m[1])}.tsx`;
      if (condivise.some((z) => z.percorso === usato)) pagine.add(f);
    }
    expect([...pagine].map((f) => path.relative(SRC, f))).toContain("app/(app)/costi/parametri/page.tsx");
    const smentite = [...pagine].flatMap((f) => {
      const testo = fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "").replace(/&apos;/g, "'").replace(/<\/?(b|code|i)\b[^>]*>/g, "");
      return [...testo.matchAll(/\b(file|pdf|csv|excel)\b[^.<>{}"]{0,40}?(non (viene|vengono|si) (salva|conserva)|non (va|vanno) (al|sul) sito|resta(no)? (solo )?(sul|su questo) (tuo )?pc)/gi)].map((m) => `${path.relative(SRC, f)}: «${m[0]}»`);
    });
    expect(smentite).toEqual([]);
  });
});

describe("la zona dei tracking in Costi → Fine mese", () => {
  it("chi non può mettere i file sul sito legge che restano su questo PC, non «sul sito per qualche settimana»", () => {
    expect(AIUTO["costi.tracking"].dove).toBe("CONDIVISO");
    expect(AIUTO["costi.tracking.pc"].dove).toBe("PC");
    expect(fs.readFileSync(path.join(SRC, "app/(app)/costi/fine-mese/FineMeseClient.tsx"), "utf8")).toContain('aiuto={suSito ? "costi.tracking" : "costi.tracking.pc"}');
  });
});
