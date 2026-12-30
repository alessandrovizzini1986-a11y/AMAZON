import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import { cellaDi, contorno, disegnaZone, fuoriZona, leggiIndirizzo, puntoDi, type PuntoVia, type RigaCella } from "@/domain/gls/mappaZone";
import { vedeMappaZone } from "@/lib/gls/mappaZone";
import { coloreResa } from "@/app/(app)/gls/zone/mappa";

// vie inventate: «VIA PROVA» c'è in due paesi lontani
const vie = new Map<string, PuntoVia[]>([
  ["@ALFA", [[null, 44.5, 11.3]]], ["@BETA", [[null, 44.8, 11.6]]],
  ["VIA PROVA", [[2, 44.501, 11.301], [40, 44.504, 11.304], [2, 44.801, 11.601]]],
  ["VIA LUNGA", [[1, 44.49, 11.29], [900, 44.52, 11.33]]],
]);
describe("mappa delle zone di GLS", () => {
  it("l'indirizzo: civico, paese, accenti; senza una via non vale", () => {
    expect(leggiIndirizzo("Via De' Carràcci, 32/4, Bologna, Bo, Emilia-romagna…")).toEqual({ via: "VIA DE CARRACCI", civico: 32, paese: "@BOLOGNA" });
    expect(leggiIndirizzo("Bologna, Bo, Emilia-romagna, Italia")).toBe(null);
    expect(leggiIndirizzo(null)).toBe(null);
    expect(fuoriZona("VIA MARINO SERENARI")).toBe(true);
  });
  it("la stessa via in due paesi va in quello scritto; quello che non si sa non si mette a caso", () => {
    expect(puntoDi({ via: "VIA PROVA", civico: 38, paese: "@ALFA" }, vie)).toEqual([44.504, 11.304]);
    expect(puntoDi({ via: "VIA PROVA", civico: 3, paese: "@BETA" }, vie)).toEqual([44.801, 11.601]);
    expect(puntoDi({ via: "VIA LUNGA", civico: null, paese: "@ALFA" }, vie)).toBe(null);
    expect(puntoDi({ via: "VIA LUNGA", civico: 400, paese: "@ALFA" }, vie)).toBe(null);
    expect(puntoDi({ via: "VIA PROVA", civico: 2, paese: "@GAMMA" }, vie)).toBe(null);
  });
  const c = cellaDi([44.5, 11.3]), riga = (zona: string, dq: number, giorni: number): RigaCella => ({ zona, q: c.q + dq, r: c.r, giorni });
  it("l'esagono va a chi ci va nella quota più alta dei suoi giorni; una zona vista poco non si disegna", () => {
    const z = disegnaZone([riga("A1", 0, 10), riga("B2", 0, 8), riga("C3", 5, 4), riga("B2", 1, 1)], new Map([["A1", 40], ["B2", 10], ["C3", 4]]));
    expect(z.map((x) => [x.codice, x.esagoni])).toEqual([["B2", 19]]); // un esagono e due giri intorno
    expect(z[0].anelli).toHaveLength(1);
    expect(cellaDi(z[0].centro)).toEqual(c);
  });
  it("il contorno di due esagoni attaccati ha dieci lati, di due staccati due anelli", () => {
    expect(contorno([c, { q: c.q + 1, r: c.r }]).map((a) => a.length)).toEqual([10]);
    expect(contorno([c, { q: c.q + 4, r: c.r }]).map((a) => a.length)).toEqual([6, 6]);
  });
  it("il colore dei consegnati è contro la media, e con pochi giorni non si dice", () => {
    expect([coloreResa(0.95, 0.92, 20), coloreResa(0.915, 0.92, 20), coloreResa(0.9, 0.92, 20), coloreResa(0.9, 0.92, 4), coloreResa(null, 0.92, 20)]).toEqual(["sopra", "media", "sotto", "manca", "manca"]);
  });
  it("la mappa si legge solo per chi può vedere le posizioni", () => {
    expect(vedeMappaZone({ role: "GLS_PENALI" } as never)).toBe(false);
    expect(vedeMappaZone({ role: "GLS_COMPLETO" } as never)).toBe(true);
    expect(readFileSync("src/app/(app)/gls/zone/page.tsx", "utf8")).toMatch(/vede \? await datiMappaZone/);
  });
});
