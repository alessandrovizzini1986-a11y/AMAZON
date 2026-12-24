import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AIUTO } from "@/content/aiuto";
import { doveRestaIlFile } from "@/domain/archivio/doveResta";

const base = { archivio: true, condividi: true as boolean | "a-parte", riservato: false, giorniPc: 120, mbSito: 25 };

describe("dove resta il file trascinato: lo scrive la zona di caricamento", () => {
  it("di base resta su questo PC e nell'archivio del sito, con chi lo vede", () => {
    expect(doveRestaIlFile(base)).toBe("resta su questo PC per 120 giorni e nell'archivio del sito per 90. Lì lo vede chi può aprire questa pagina. Se pesa più di 25 MB resta solo su questo PC.");
    expect(doveRestaIlFile({ ...base, riservato: true })).toMatch(/lo vedono chi l'ha caricato, il titolare e chi sceglie lui/);
  });
  it("solo su questo PC, oppure da nessuna parte", () => {
    expect(doveRestaIlFile({ ...base, condividi: false })).toBe("resta solo su questo PC, per 120 giorni. Non va sul sito.");
    expect(doveRestaIlFile({ ...base, archivio: false })).toMatch(/non resta da nessuna parte/);
    expect(doveRestaIlFile({ ...base, archivio: false, condividi: false, riservato: true })).toMatch(/non resta da nessuna parte/);
  });
  it("tace dove decide la pagina o dove i file hanno il loro archivio", () => {
    expect(doveRestaIlFile({ ...base, condividi: "a-parte" })).toBeNull();
    expect(doveRestaIlFile({ ...base, condividi: false, suoArchivio: true })).toBeNull();
  });
});

type Zona = { file: string; tag: string };
/** I tag <Dropzone …/> interi: si contano le graffe, perché dentro ci sono altri tag. */
function zone(): Zona[] {
  const tsx = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsx(path.join(d, e.name)) : e.name.endsWith(".tsx") ? [path.join(d, e.name)] : []));
  return tsx(path.join(process.cwd(), "src")).flatMap((file) => {
    const s = fs.readFileSync(file, "utf8");
    return [...s.matchAll(/<Dropzone\b/g)].map((m) => {
      let i = m.index!, graffe = 0;
      for (; i < s.length; i++) { if (s[i] === "{") graffe++; else if (s[i] === "}") graffe--; else if (graffe === 0 && s.startsWith("/>", i)) break; }
      return { file: path.basename(file), tag: s.slice(m.index!, i) };
    });
  });
}
const SMENTISCE = /non (si |viene |vengono )?(salva|conserva)|non (va|vanno) (mai )?(al|sul) sito|non viene inviat|(al|sul) sito (vanno|va|arrivano|arriva|restano|resta) solo|non il file|restano solo|resta solo|(nell'archivio|per \d+ giorni)/i;

describe("nessun testo smentisce la zona", () => {
  const tutte = zone();
  it("le zone si trovano (se cambia il componente il controllo non deve tacere)", () => {
    expect(tutte.length).toBeGreaterThan(25);
  });
  it("una zona che mette il file nell'archivio del sito non ha un testo o un aiuto che dice il contrario", () => {
    const condivise = tutte.filter((z) => !/archivio=\{false\}|condividi=(\{false\}|"a-parte")/.test(z.tag));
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
});
