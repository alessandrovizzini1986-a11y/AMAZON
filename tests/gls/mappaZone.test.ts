import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import { cellaDi, contorno, dentroZona, disegnaZone, esagoniDelGiorno, sommeZone, type FermataConsegna, type RigaCella, type Somme } from "@/domain/gls/mappaZone";
import { vedeMappaZone } from "@/lib/gls/mappaZone";
import { coloreResa, conVicine, fraseVista, legendaVista, quotaPrivati, riserveDi, testoPunto, type ZonaInMappa } from "@/app/(app)/gls/zone/mappa";
import { comeCoperta } from "@/app/(app)/gls/zone/chi/sintesi";

describe("mappa delle zone di GLS", () => {
  const c = cellaDi([44.5, 11.3]), riga = (zona: string, dq: number, giorni: number): RigaCella => ({ zona, q: c.q + dq, r: c.r, giorni });
  it("le fermate vanno alla zona del palmare, solo se quel giorno ne aveva una", () => {
    const f = (pda: number, lat = 44.5): FermataConsegna => ({ pda, lat, lon: 11.3, consegne: 2, privati: 1, esiti: 2, tornate: 1 });
    expect(esagoniDelGiorno([f(1), f(1), f(2), f(3), f(4)], new Map([[1, new Set(["A1"])], [2, new Set(["A1", "B2"])], [3, new Set<string>()]]))).toEqual([{ ...c, zona: "A1", fermate: 2, consegne: 4, privati: 2, esiti: 4, tornate: 2 }]);
  });
  it("un palmare che non segna gli esiti conta per le consegne, non per i ritorni", () => {
    const f = (esiti: number): FermataConsegna => ({ pda: 1, lat: 44.5, lon: 11.3, consegne: 10, privati: 5, esiti, tornate: 2 }), z = new Map([[1, new Set(["A1"])]]);
    expect(esagoniDelGiorno([f(10), f(8)], z)[0]).toMatchObject({ consegne: 20, esiti: 18, tornate: 4 });
    expect(esagoniDelGiorno([f(10), f(7)], z)[0]).toMatchObject({ consegne: 20, esiti: 0, tornate: 0 });
  });
  it("dentro la zona: le somme, i giorni senza conteggi fuori, gli indirizzi lontani fuori", () => {
    const r = (dq: number, consegne: number | null) => ({ ...riga("A1", dq, 10), consegne, privati: 1, esiti: 1, tornate: 0 });
    expect([...sommeZone([r(0, 5), r(1, null), r(80, 5)]).get("A1")!]).toEqual([[c.q, c.r, 5, 1, 1, 0]]);
  });
  it("si torna indietro spesso solo con abbastanza consegne, e i punti attaccati sono un posto solo", () => {
    const x = (dq: number, n: number, t: number): Somme => [c.q + dq, c.r, n, n, n, t], d = dentroZona([x(0, 40, 12), x(1, 40, 10), x(20, 400, 12), x(40, 4, 4)], 10);
    expect(d.esagoni.map((e) => e.ritorni)).toEqual(["spesso", "spesso", "normali", "pochi"]);
    expect(d.spesso.posti).toBe(1); expect(d.spesso.tornate).toBeCloseTo(22 / 38); expect(d.meta).toBe(1);
    expect(fraseVista(d, "ritorni", null)).toBe("Più che altrove in un posto: lì ci sono 17 consegne su 100, ma 58 ritorni su 100.");
    expect(d.esagoni.map((e) => e.quanti)).toEqual([3, 3, 3, 0]); expect(d.esagoni[3].clienti).toBe("pochi");
    expect(dentroZona([x(0, 40, 7), x(20, 4000, 200)], 10).spesso.posti).toBe(0); // 3 ritorni su 100 della zona: non è una notizia
    expect(testoPunto(d.esagoni[3])).not.toMatch(/\d/); // un punto con quattro consegne può essere una casa sola
    expect(legendaVista(d, "ritorni")).toHaveLength(3);
  });
  it("senza esiti non dice né sì né no", () => {
    const d = dentroZona([[c.q, c.r, 50, 30, 0, 0]], 10);
    expect(d.tornano).toBeNull(); expect(fraseVista(d, "ritorni", null)).toMatch(/^Non lo so ancora/); expect(testoPunto(d.esagoni[0])).toMatch(/non lo so/);
    expect(fraseVista(d, "clienti", 0.6)).toBe("60 consegne su 100 sono a privati, contro 60 in tutte le zone.");
  });
  it("riserve, piano e zone vicine", () => {
    expect([riserveDi(false, 5), riserveDi(true, 0), riserveDi(true, 1), riserveDi(true, 2)]).toEqual(["ferma", "nessuno", "una", "piu"]);
    expect([undefined, { chi: null, solito: false, livello: null }, { chi: "x", solito: true, livello: "conosce" as const }, { chi: "x", solito: false, livello: "sa" as const }, { chi: "x", solito: false, livello: "mai" as const }].map(comeCoperta)).toEqual(["ferma", "scoperta", "solito", "cambio", "debole"]);
    const z = (codice: string, lat: number) => ({ codice, anelli: [[[lat, 11], [lat + 0.01, 11.01]]], dentro: [], righe: [["a", "b"]] }) as unknown as ZonaInMappa;
    expect(conVicine([z("A1", 44.5), z("B2", 44.515), z("C3", 44.7)], "A1").map((x) => [x.codice, x.dentro])).toEqual([["A1", []], ["B2", null]]);
    expect(quotaPrivati(new Map([["A1", [[0, 0, 10, 4, 0, 0]] as Somme[]]]))).toBe(0.4); expect(quotaPrivati(new Map())).toBeNull();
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
    for (const f of ["MappaZone.tsx", "MappaBase.tsx", "MappaColori.tsx", "mappa.ts", "sintesi.ts"]) expect(readFileSync(`src/app/(app)/gls/zone/${f}`, "utf8"), f).not.toMatch(/telematic|\bgps\b/i);
    for (const p of ["zone/page.tsx", "zone/[z]/page.tsx", "zone/chi/page.tsx", "cruscotto/[chi]/page.tsx"]) expect(readFileSync(`src/app/(app)/gls/${p}`, "utf8"), p).toContain("vedeMappaZone(user)");
  });
});
