import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import { cellaDi, contorno, disegnaZone, esagoniDelGiorno, type RigaCella } from "@/domain/gls/mappaZone";
import { vedeMappaZone } from "@/lib/gls/mappaZone";
import { coloreResa } from "@/app/(app)/gls/zone/mappa";

describe("mappa delle zone di GLS", () => {
  const c = cellaDi([44.5, 11.3]), riga = (zona: string, dq: number, giorni: number): RigaCella => ({ zona, q: c.q + dq, r: c.r, giorni });
  it("le fermate vanno alla zona del palmare, solo se quel giorno ne aveva una", () => {
    const f = (pda: number, lat = 44.5) => ({ pda, lat, lon: 11.3 });
    expect(esagoniDelGiorno([f(1), f(1), f(2), f(3), f(4)], new Map([[1, new Set(["A1"])], [2, new Set(["A1", "B2"])], [3, new Set<string>()]]))).toEqual([{ ...c, zona: "A1", fermate: 2 }]);
  });
  it("si rifà a ogni giro, a ogni log e ogni notte", () => {
    expect(readFileSync("src/app/giro-bettermile/actions.ts", "utf8")).toContain("registraEsagoni([g])");
    for (const p of ["src/app/(app)/gls/file/actions.ts", "src/app/api/telematica/cron/route.ts"]) expect(readFileSync(p, "utf8")).toContain("await registraEsagoniRecenti()");
  });
  it("l'esagono va a chi ci va nella quota più alta dei suoi giorni; una zona vista poco non si disegna", () => {
    const z = disegnaZone([riga("A1", 0, 10), riga("B2", 0, 8), riga("C3", 15, 4), riga("B2", 1, 1)], new Map([["A1", 40], ["B2", 10], ["C3", 4]]));
    expect(z.map((x) => [x.codice, x.esagoni])).toEqual([["B2", 61]]); // un esagono e quattro giri intorno
    expect(z[0].anelli).toHaveLength(1);
    expect(cellaDi(z[0].centro)).toEqual(c);
  });
  it("un indirizzo sbagliato che si ripete lontano dalla zona non si disegna", () => {
    const z = disegnaZone([riga("A1", 0, 10), riga("A1", 1, 9), riga("A1", 80, 10)], new Map([["A1", 10]]));
    expect(z[0].anelli).toHaveLength(1); expect(Math.abs(cellaDi(z[0].centro).q - c.q)).toBeLessThanOrEqual(1);
  });
  it("il contorno di due esagoni attaccati ha dieci lati, di due staccati due anelli", () => {
    expect(contorno([c, { q: c.q + 1, r: c.r }]).map((a) => a.length)).toEqual([10]);
    expect(contorno([c, { q: c.q + 4, r: c.r }]).map((a) => a.length)).toEqual([6, 6]);
  });
  it("il colore dei consegnati è contro la media, e con pochi giorni non si dice", () => {
    expect([coloreResa(0.95, 0.92, 20), coloreResa(0.915, 0.92, 20), coloreResa(0.9, 0.92, 20), coloreResa(0.9, 0.92, 4), coloreResa(null, 0.92, 20)]).toEqual(["sopra", "media", "sotto", "manca", "manca"]);
  });
  it("la mappa la vede solo chi segue GLS, e non nomina la telematica", () => {
    for (const role of ["GLS_PENALI", "GLS_COMPLETO"]) expect(vedeMappaZone({ role } as never), role).toBe(true);
    for (const role of ["ADMIN", "OPERATIONS"]) expect(vedeMappaZone({ role } as never), role).toBe(false);
    for (const f of ["MappaZone.tsx", "mappa.ts"]) expect(readFileSync(`src/app/(app)/gls/zone/${f}`, "utf8"), f).not.toMatch(/telematic|\bgps\b/i);
    expect(readFileSync("src/app/(app)/gls/zone/page.tsx", "utf8")).toMatch(/vede \? await datiMappaZone/);
  });
});
