import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buchiMog, casiMog, coperturaMog, fattureConfrontabili, mogDaMandare } from "@/domain/mog/coperturaConto";
import { STATIONS_COSTI } from "@/domain/costi/festivi";
import { confrontoMog } from "@/domain/mog/confronto";

// La Verifica salva il conto del monte ore solo per le station contate per intero: i controlli non devono dire «nessuno»
// finché ne manca una. Station vere, date e codici inventati.
const conti = (finoA: string | null, ...st: string[]) => st.map((station) => ({ station, finoA }));
const TUTTE = [...STATIONS_COSTI];

describe("di quali station c'è il conto del monte ore", () => {
  it("mese in corso: tre station su sette, le altre si nominano e zero casi vuol dire «non so»", () => {
    const c = coperturaMog("2026-12", conti("2026-12-20", "DER1", "DER2", "DLO5"), false);
    expect(c).toEqual({ chiuse: [], ferme: [], mancano: ["DLO2", "DLO4", "DLZ2", "DVN1"] });
    expect(buchiMog(c)).toBe("manca il conto di DLO2, DLO4, DLZ2 e DVN1");
    expect([casiMog(0, !c.mancano.length), casiMog(2, !c.mancano.length), casiMog(0, true)]).toEqual([null, 2, 0]);
  });
  it("mese in corso: ferma è la station rimasta indietro rispetto alle altre, non tutte", () => {
    const c = coperturaMog("2026-12", [...conti("2026-12-20", ...TUTTE.slice(1)), ...conti("2026-12-13", "DER1")], false);
    expect(buchiMog(c)).toBe("il conto di DER1 è fermo al 13/12");
    expect(buchiMog(coperturaMog("2026-12", conti("2026-12-20", ...TUTTE), false))).toBe("");
  });
  it("mese finito: vale solo il conto fino all'ultimo giorno; quello vecchio senza data era di Fine mese", () => {
    const c = coperturaMog("2026-12", [...conti("2026-12-31", "DER1", "DLO5", "DLZ2"), ...conti(null, "DVN1"), ...conti("2026-12-27", "DLO4", "DLO2")], true);
    expect(c.chiuse).toEqual(["DER1", "DLO5", "DLZ2", "DVN1"]);
    expect(buchiMog(c)).toBe("manca il conto di DER2, il conto di DLO2 e DLO4 è fermo al 27/12");
    // tutte allo stesso giorno, ma il mese è finito: è comunque un conto a metà
    expect(buchiMog(coperturaMog("2026-12", conti("2026-12-27", ...TUTTE), true))).toMatch(/è fermo al 27\/12$/);
  });
});

describe("quale mese va chiuso prima di mandare i tracking", () => {
  const m = (mese: string, finoA: string, adit = false, st = TUTTE) => ({ mese, aditCaricato: adit, copertura: coperturaMog(mese, conti(finoA, ...st), true) });
  const nov = m("2026-11", "2026-11-30"), gen = "2027-01-03";
  it("il mese appena finito conta da quando almeno una station è a fine mese", () => {
    expect(mogDaMandare([m("2026-12", "2026-12-31", false, ["DER1"]), nov], new Set(), gen)).toEqual({ mese: "2026-12", scoperto: null });
  });
  it("finché nessuna ci arriva resta quello prima, e il mese scorso è detto scoperto: mai un verde", () => {
    expect(mogDaMandare([m("2026-12", "2026-12-27"), nov], new Set(), gen)).toEqual({ mese: "2026-11", scoperto: "2026-12" });
    expect(mogDaMandare([], new Set(["2026-11"]), gen)).toEqual({ mese: null, scoperto: "2026-12" });
  });
  it("un mese già fatturato non si sollecita", () => {
    expect(mogDaMandare([m("2026-12", "2026-12-31", true)], new Set(["2026-12"]), gen)).toEqual({ mese: null, scoperto: null });
  });
});

describe("contro la fattura", () => {
  it("un'integrazione fatturata in una station senza conto non è «non dovuta»: resta fuori, a meno che la persona sia contata altrove", () => {
    const esiti = [{ station: "DER1", cf: "a ", nome: "PROVA A", stato: "OK", oreMog: 80, gap: 2, costoIntegrazione: 0, finoA: "2026-11-30" }];
    const c = coperturaMog("2026-11", esiti, true);
    const f = [{ station: "DER2", cf: "A", nome: "PROVA A", costo: 50 }, { station: "DER2", cf: "B", nome: "PROVA B", costo: 90 }, { station: "DER1", cf: "C", nome: "PROVA C", costo: 30 }];
    const r = confrontoMog(esiti, fattureConfrontabili(f, esiti, c));
    expect(r.righe.map((x) => x.cf).sort()).toEqual(["A", "C"]);
    expect(fattureConfrontabili(f, esiti, { ...c, mancano: [] })).toEqual(f);
  });
});

describe("i semafori e Costi → Consuntivo usano questa regola", () => {
  const sem = readFileSync("src/lib/semafori.ts", "utf8"), sez = readFileSync("src/app/(app)/costi/consuntivo/SezioneMog.tsx", "utf8");
  it("i casi passano da casiMog, e «possono partire» si scrive solo senza buchi", () => {
    expect(sem).toContain("casi: mogA ? casiMog(pr?.persone ?? 0, !buchiP) : null");
    expect(sem).toContain("casi: r ? casiMog(r.persone, !r.copertura.mancano.length) : null");
    expect(sem).toMatch(/buchiP \? `\$\{mm\(pr\.mese\)\}, non posso ancora dirlo: \$\{buchiP\}` : `[^`]*possono partire`/);
    expect(sez).toMatch(/buchiP \? "non posso ancora dire se per il MOG i tracking possono partire\." : "nessuno è sotto il monte ore: per il MOG i tracking possono partire\."/);
  });
});
