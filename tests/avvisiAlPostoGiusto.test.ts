import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DOMINI, hrefBuco } from "@/domain/completezza";
import { solleciti, type Combinazione } from "@/domain/presenze/solleciti";

/** Un semaforo, un sollecito o un dato che manca devono aprire il punto dove si risolve: la pagina c'è e l'ancora anche. */
const APP = join(process.cwd(), "src/app/(app)");
const file = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? file(p) : p.endsWith(".tsx") ? [p] : []; });
const semafori = readFileSync("src/lib/semafori.ts", "utf8"), caricamenti = readFileSync("src/lib/caricamenti.ts", "utf8");
/** senza la parte che cambia (mese, anno): restano pagina e ancora */
const pulito = (href: string) => href.replace(/\?[^#]*/, "");
/** tutti gli indirizzi che un controllo o un file può aprire, con e senza ancora: quelli scritti dopo «href:» fino alla virgola
    fuori dalle virgolette (così entrano anche le due vie di un «c'è / non c'è»). Fuori quelli con un id nel percorso. */
const indirizzi = (testo: string) => [...testo.matchAll(/\bhref: (?:"[^"]*"|`[^`]*`|[^,"`\n])+/g)]
  .flatMap((m) => [...m[0].matchAll(/["`](\/[^"`]*)["`]/g)].map((x) => pulito(x[1]))).filter((h) => !h.includes("${"));
const blocco = (id: string) => { const i = semafori.indexOf(`id: "${id}"`); return semafori.slice(i, semafori.indexOf("guida:", i)); };

describe("un avviso porta dove si risolve", () => {
  it("ogni pagina e ogni ancora di semafori, caricamenti e registro esistono", () => {
    const tutti = [...new Set([...indirizzi(semafori), ...indirizzi(caricamenti), ...DOMINI.map((d) => pulito(d.href))])];
    // ogni controllo e ogni file ha il suo «href:»: se la ricerca ne perde qualcuno il test non guarda più niente
    for (const [testo, minimo] of [[semafori, 25], [caricamenti, 30]] as const) expect(indirizzi(testo).length).toBeGreaterThanOrEqual(minimo);
    expect(tutti).toEqual(expect.arrayContaining(["/telematica/furgoni-casa", "/vehicles#scadenze", "/costi/consuntivo#mog", "/personale-assenze/certificati#tracking", "/vehicles/riconsegne"]));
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
    expect(readFileSync(join(APP, "costi/consuntivo/SezioneMog.tsx"), "utf8")).toMatch(/btn-secondary[^>]*\/presenze\/fine-mese\?mese=/);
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
    expect(readFileSync(join(APP, "presenze/fine-mese/page.tsx"), "utf8")).toMatch(/<FineMeseClient[^>]* mese=\{mese\}/);
    expect(readFileSync(join(APP, "presenze/fine-mese/FineMeseClient.tsx"), "utf8")).toContain("useState(() => meseChiesto ?? mesePrecedente())");
  });
  it("un dato che manca apre il mese che manca, se la pagina lo legge", () => {
    expect(hrefBuco("telematica", "2026-11")).toBe("/telematica/mese?mese=2026-11#scarico");
    expect(hrefBuco("presenze-std", "2026-10")).toBe("/presenze/fine-mese?mese=2026-10");
    expect(hrefBuco("telematica")).toBe("/telematica/mese#scarico");
    expect(hrefBuco("carburante", "2026-11")).toBe("/carburante-telepass/q8");
    expect(readFileSync(join(APP, "telematica/mese/page.tsx"), "utf8")).toMatch(/<MeseClient mese=\{mese\}/);
  });
});
