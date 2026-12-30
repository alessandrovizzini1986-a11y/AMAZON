import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { giudicate, sopra, zonaPersona, type GiornataZona } from "@/domain/gls/zonaPersona";
import { fraseZonaDifficile, frasePersonaZone, rispostaZonaPersona } from "@/app/(app)/gls/zone/sintesi";

const ZONE = ["A1", "B1", "C1", "D1", "E1", "F1"], CHI = ZONE.map((_, i) => `SIC:${i + 1}`);
/** Sessanta giorni inventati: ogni giorno tutti escono e si danno il cambio nelle zone; 100 pacchi, 10 riportati, più quello che dice `piu`. */
const mondo = (piu: (zona: string, chi: string) => number, gira = true): GiornataZona[] => Array.from({ length: 60 }, (_, g) => CHI.map((chi, i): GiornataZona => { const zona = ZONE[gira ? (i + g) % 6 : i]; return { data: `giorno-${String(g).padStart(2, "0")}`, zona, chi, gruppo: "VAN", affidate: 100, non: 10 + ((g * 7 + i * 3) % 5) - 2 + piu(zona, chi) }; })).flat();
const chiavi = (d: ReturnType<typeof zonaPersona>) => ({ zone: sopra(d.zone).map((x) => x.chiave), persone: sopra(d.persone).map((x) => x.chiave) });

describe("zona o persona", () => {
  it("la colpa va dove sta: alla zona, alla persona, a tutte e due", () => {
    expect(chiavi(zonaPersona(mondo((z) => (z === "A1" ? 12 : 0))))).toEqual({ zone: ["A1"], persone: [] });
    expect(chiavi(zonaPersona(mondo((_, c) => (c === "SIC:3" ? 12 : 0))))).toEqual({ zone: [], persone: ["SIC:3"] });
    expect(chiavi(zonaPersona(mondo((z, c) => (z === "A1" ? 12 : 0) + (c === "SIC:3" ? 12 : 0))))).toEqual({ zone: ["A1"], persone: ["SIC:3"] });
    expect(chiavi(zonaPersona(mondo(() => 0)))).toEqual({ zone: [], persone: [] });
  });
  it("se ognuno va sempre e solo nella sua zona non si può dire", () => {
    const d = zonaPersona(mondo((z) => (z === "A1" ? 30 : 0), false));
    expect(giudicate([...d.zone, ...d.persone])).toEqual([]); expect(rispostaZonaPersona(d).testo).toMatch(/^Non lo so ancora/);
    expect(fraseZonaDifficile(d.zone[0])).toMatch(/^Non si può dire/); expect(frasePersonaZone(undefined)).toMatch(/^Non si può dire/);
  });
  it("il mezzo e la giornata storta non sono colpa di nessuno", () => {
    const g = mondo(() => 0).map((x) => ({ ...x, non: x.non + (x.data.endsWith("7") ? 20 : 0) }));
    expect(chiavi(zonaPersona(g))).toEqual({ zone: [], persone: [] });
    const sponda = mondo(() => 0).map((x, i): GiornataZona => (i % 3 === 0 ? { ...x, gruppo: "SPONDA", non: x.non + 20 } : x));
    expect(chiavi(zonaPersona(sponda))).toEqual({ zone: [], persone: [] });
  });
  it("niente dati, lettura non riuscita, frasi", () => {
    expect(zonaPersona([])).toEqual({ giornate: 0, non: 0, zone: [], persone: [] });
    expect(rispostaZonaPersona(null).tono).toBe("neutro"); expect(rispostaZonaPersona(undefined).testo).toMatch(/non riesco a leggere/);
    expect(rispostaZonaPersona(zonaPersona(mondo((z, c) => (z === "A1" ? 12 : 0) + (c === "SIC:3" ? 12 : 0)))).testo).toBe("Tutte e due. In 1 zona su 6 si torna con più pacchi, chiunque ci vada. E 1 autista su 6 torna con più pacchi degli altri, nelle stesse zone.");
    expect(rispostaZonaPersona(zonaPersona(mondo(() => 0))).tono).toBe("ok");
  });
  it("la nota d'uso sta nella pagina e nell'Excel; niente parole da accusa", () => {
    const t = readFileSync("src/app/(app)/gls/zone/ZonaPersona.tsx", "utf8");
    expect(t.match(/NOTA_USO/g)!.length).toBeGreaterThanOrEqual(3); expect(t).not.toMatch(/colpa|contesta|sanzion|richiam/i);
  });
});
