import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DOMINI } from "@/domain/completezza";
import { solleciti, type Combinazione } from "@/domain/presenze/solleciti";

/** Un semaforo, un sollecito o un dato che manca devono aprire il punto dove si risolve: la pagina c'è e l'ancora anche. */
const APP = join(process.cwd(), "src/app/(app)");
const file = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? file(p) : p.endsWith(".tsx") ? [p] : []; });
const semafori = readFileSync("src/lib/semafori.ts", "utf8"), caricamenti = readFileSync("src/lib/caricamenti.ts", "utf8");
/** gli indirizzi scritti nel codice con un'ancora, senza la parte che cambia (mese, anno) */
const conAncora = (testo: string) => [...testo.matchAll(/["`](\/[a-z][^"`\s]*#[\w-]+)["`]/g)].map((m) => m[1].replace(/\?[^#]*/, ""));
const blocco = (id: string) => { const i = semafori.indexOf(`id: "${id}"`); return semafori.slice(i, semafori.indexOf("guida:", i)); };

describe("un avviso porta dove si risolve", () => {
  it("ogni pagina e ogni ancora di semafori, caricamenti e registro esistono", () => {
    const tutti = [...new Set([...conAncora(semafori), ...conAncora(caricamenti), ...DOMINI.map((d) => d.href.replace(/\?[^#]*/, ""))])];
    expect(tutti.length).toBeGreaterThan(15);
    for (const href of tutti) {
      const [pagina, ancora] = href.split("#"), dir = join(APP, pagina);
      expect(existsSync(join(dir, "page.tsx")), href).toBe(true);
      if (ancora) expect(file(dir).some((f) => readFileSync(f, "utf8").includes(`id="${ancora}"`)), href).toBe(true);
    }
  });
  it("presenze del mese scorso, MOG da chiudere e scadenze dei mezzi", () => {
    expect(blocco("presenze-mese")).toContain('href: "/presenze/fine-mese"');
    expect(blocco("mog-prima")).toContain('href: "/costi/consuntivo#mog-prima"');
    expect(blocco("scadenze-mezzi")).toContain('"/vehicles#scadenze"');
    // il MOG si chiude in Fine mese: dal riquadro ci si arriva con un pulsante, sul mese giusto
    expect(readFileSync(join(APP, "costi/consuntivo/SezioneMog.tsx"), "utf8")).toMatch(/btn-primary[^>]*\/presenze\/fine-mese\?mese=/);
  });
  it("la telematica che manca porta dove si scaricano i giorni", () => {
    expect(DOMINI.find((d) => d.id === "telematica")!.href).toBe("/telematica/mese#scarico");
    expect(caricamenti).toMatch(/id: "telematica"[^\n]*href: "\/telematica\/mese#scarico"/);
  });
  it("il sollecito del mese scorso apre il Fine mese di quel mese, quello di metà mese l'archivio dei file", () => {
    const combinazioni: Combinazione[] = [{ station: "AAA", gruppo: "SIC" }];
    expect(solleciti({ oggi: "2027-01-04", combinazioni, salvati: [], fileMese: [] })[0].href).toBe("/presenze/fine-mese?mese=2026-12");
    expect(solleciti({ oggi: "2026-12-21", combinazioni, salvati: combinazioni, fileMese: [] })[0].href).toBe("/presenze/archivio");
    // l'indirizzo con il mese serve solo se la pagina lo legge
    expect(readFileSync(join(APP, "presenze/fine-mese/page.tsx"), "utf8")).toContain("searchParams");
  });
});
