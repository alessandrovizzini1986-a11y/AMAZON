import { describe, expect, it } from "vitest";
import { chiaveTariffa, rottaCorretta, rottePagateMeno, type RigaTariffa } from "@/domain/fatture/tariffeSotto";

const V = "Standard Parcel - Block of 9 Hours";
const riga = (ds: string, data: string, quantita: number, prezzo: number, numero = `INV-PRV-${ds}`, descrizione = V, classe = "ND_STANDARD"): RigaTariffa =>
  ({ ds, data, descrizione, quantita, avere: Math.round(prezzo * quantita * 100) / 100, numero, classe });

describe("rotte pagate meno della tariffa", () => {
  it("trova la station pagata meno delle altre nella stessa settimana", () => {
    const c = rottePagateMeno([
      riga("PRV1", "2026-11-16", 2, 315.88), riga("PRV2", "2026-11-16", 3, 315.88), riga("PRV2", "2026-11-17", 1, 315.88),
      riga("PRV3", "2026-11-16", 2, 263.72), riga("PRV3", "2026-11-18", 1, 263.72),
    ]);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ ds: "PRV3", numero: "INV-PRV-PRV3", dal: "2026-11-16", al: "2026-11-18", rotte: 3, pagato: 263.72, giusto: 315.88, differenza: 156.48, daRecuperare: 156.48 });
    expect(c[0].giorni).toEqual(["2026-11-16", "2026-11-18"]);
  });

  it("non segnala i cambi di tariffa sotto l'1% né le voci che nessun altro fa", () => {
    expect(rottePagateMeno([riga("PRV1", "2026-07-01", 5, 279.28), riga("PRV2", "2026-07-01", 5, 277)])).toEqual([]);
    expect(rottePagateMeno([riga("PRV1", "2026-07-01", 5, 100), riga("PRV1", "2026-07-02", 5, 50)])).toEqual([]);
  });

  it("guarda solo le rotte e allarga la finestra se in quei giorni nessun'altra station fa la voce", () => {
    expect(rottePagateMeno([riga("PRV1", "2026-07-01", 1, 10, "X", "Carburante", "EXTRA_CARBURANTE"), riga("PRV2", "2026-07-01", 1, 5, "Y", "Carburante", "EXTRA_CARBURANTE")])).toEqual([]);
    const c = rottePagateMeno([riga("PRV1", "2026-07-01", 4, 300), riga("PRV2", "2026-07-10", 1, 250)]);
    expect(c.map((x) => [x.ds, x.giusto, x.differenza])).toEqual([["PRV2", 300, 50]]);
  });

  it("toglie le correzioni già arrivate (Modifiche - rotta - stessa rotta)", () => {
    expect(rottaCorretta(`Modifiche - ${V} - ${V}`)).toBe(V);
    expect(rottaCorretta(`Modifiche - ${V} - AMZL Late Cancel- weekday`)).toBeNull();
    const c = rottePagateMeno([
      riga("PRV1", "2026-11-16", 2, 315.88), riga("PRV3", "2026-11-16", 2, 263.72),
      { ds: "PRV3", data: "2026-11-30", descrizione: `Modifiche - ${V} - ${V}`, quantita: 0, avere: 60, numero: "INV-PRV-CORR", classe: "ND_STANDARD" },
    ]);
    expect(c[0]).toMatchObject({ differenza: 104.32, corretto: 60, daRecuperare: 44.32 });
  });

  it("accorpa le DS come nel fatturato e ha una chiave stabile", () => {
    const c = rottePagateMeno([riga("DVN5", "2026-11-16", 1, 263.72, "INV-PRV-1"), riga("PRV1", "2026-11-16", 1, 315.88)]);
    expect(c[0].ds).toBe("DVN1");
    expect(chiaveTariffa(c[0])).toBe(`INV-PRV-1|${V}|263.72`);
  });
});

describe("righe che non si giudicano", () => {
  it("lo storico senza numero di fattura e le righe a prezzo zero o negativo fanno solo da confronto o restano fuori", () => {
    expect(rottePagateMeno([riga("PRV1", "2026-07-01", 4, 300), riga("PRV2", "2026-07-01", 2, 200, "SENZA-NUMERO-PRV2-2026-1")])).toEqual([]);
    expect(rottePagateMeno([riga("PRV1", "2026-07-01", 4, 300), { ds: "PRV2", data: "2026-07-01", descrizione: V, quantita: 1, avere: -87.2, numero: "INV-PRV-9", classe: "ND_STANDARD" }])).toEqual([]);
    expect(rottePagateMeno([riga("PRV1", "2026-07-01", 4, 300, "SENZA-NUMERO-PRV1-2026-1"), riga("PRV2", "2026-07-01", 1, 250, "INV-PRV-8")]).map((x) => x.numero)).toEqual(["INV-PRV-8"]);
  });
});

describe("tariffe in vigore e tariffe cambiate", () => {
  it("prende il prezzo delle più station, trova il cambio e non si fa spostare dall'errore di una station sola", async () => {
    const { tariffeInVigore, tariffeCambiate, testoCambioTariffa, chiaveCambioTariffa } = await import("@/domain/fatture/tariffeSotto");
    const t = tariffeInVigore([
      riga("PRV1", "2026-03-10", 2, 253), riga("PRV2", "2026-03-11", 1, 253),
      riga("PRV1", "2026-11-05", 1, 315.88), riga("PRV2", "2026-11-06", 2, 315.88), riga("PRV4", "2026-11-12", 1, 315.88),
      riga("PRV3", "2026-11-16", 5, 263.72, "INV-PRV-3"),
    ]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ prezzo: 315.88, dal: "2026-11-05", prima: 253, station: ["PRV1", "PRV2", "PRV4"], altriPrezzi: 5 });
    expect(tariffeCambiate(t)).toHaveLength(1);
    expect(testoCambioTariffa(t[0])).toBe(`${V}: 315,88 € (prima 253,00 €, +24,9%) dal 05/11/2026`);
    expect(chiaveCambioTariffa(t[0])).toBe(`${V}|315.88`);
  });

  it("una voce sempre allo stesso prezzo non è cambiata", async () => {
    const { tariffeInVigore, tariffeCambiate } = await import("@/domain/fatture/tariffeSotto");
    const t = tariffeInVigore([riga("PRV1", "2026-04-12", 3, 279.28), riga("PRV2", "2026-11-20", 3, 279.28), riga("PRV2", "2026-03-01", 1, 277)]);
    expect(t[0]).toMatchObject({ prezzo: 279.28, prima: null });
    expect(tariffeCambiate(t)).toEqual([]);
  });
});
