import { describe, expect, it } from "vitest";
import { titoloAvviso, casiComparsi, avvisiDaMandare, casiAperti, casiNuovi, chiaveCaso, statoPerChiave, type Caso } from "@/domain/casi";

const caso = (controllo: Caso["controllo"], chiave: string): Caso => ({ controllo, chiave, titolo: `PROVA ${chiave}`, href: "/x" });
describe("casi dei controlli", () => {
  const attuali = [caso("FORFAIT", "PRV1|2026-05"), caso("FORFAIT", "PRV2|2026-06"), caso("NETTO", "2026-03|SIC|DER1|PRV3")];
  it("chiavi stabili", () => {
    expect(chiaveCaso.forfait({ codice: "PRV1", mese: "2026-05" })).toBe("PRV1|2026-05");
    expect(chiaveCaso.assenza({ codice: "PRV1", famiglia: "SOSPENSIONE" }, 2026)).toBe("PRV1|SOSPENSIONE|2026");
  });
  it("nuovi = non ancora salvati; aperti = non gestiti", () => {
    const salvati = [{ controllo: "FORFAIT", chiave: "PRV1|2026-05", stato: "GESTITO", nota: "chiesto a paghe" }];
    expect(casiNuovi(attuali, salvati).map((c) => c.chiave)).toEqual(["PRV2|2026-06", "2026-03|SIC|DER1|PRV3"]);
    expect(casiAperti(attuali, salvati).map((c) => c.chiave)).toEqual(["PRV2|2026-06", "2026-03|SIC|DER1|PRV3"]);
    expect(statoPerChiave(salvati, "FORFAIT")["PRV1|2026-05"].nota).toBe("chiesto a paghe");
    expect(statoPerChiave(salvati, "NETTO")).toEqual({});
  });
  it("avviso solo per i controlli gravi che hanno già una storia", () => {
    expect(avvisiDaMandare(attuali, [])).toEqual([]); // primo giro: in silenzio
    const a = avvisiDaMandare(casiNuovi(attuali, [{ controllo: "FORFAIT", chiave: "PRV1|2026-05", stato: "APERTO", nota: null }]), [{ controllo: "FORFAIT", chiave: "PRV1|2026-05", stato: "APERTO", nota: null }]);
    expect(a).toHaveLength(1); expect(a[0].controllo).toBe("FORFAIT"); expect(a[0].casi.map((c) => c.chiave)).toEqual(["PRV2|2026-06"]);
  });
  it("il titolo dell'avviso dice cosa è successo, con il numero giusto", () => {
    expect([titoloAvviso("FORFAIT", 3), titoloAvviso("ASSENZE", 1), titoloAvviso("COMPLIANCE", 1), titoloAvviso("TARIFFE", 2), titoloAvviso("TARIFFA_NUOVA", 1)]).toEqual([
      "3 buste da contestare: straordinari pagati a chi ha il forfait", "Un'assenza non retribuita risulta pagata: da verificare", "Scaduto: un documento da mandare",
      "Amazon ha pagato meno del giusto: 2 righe di fattura", "Amazon ha cambiato una tariffa"]);
  });
  it("novità: i casi della fotografia di partenza non sono novità", () => {
    const s = (chiave: string, quando: string) => ({ controllo: "FORFAIT", chiave, stato: "APERTO", nota: null, vistoIl: quando });
    const salvati = [s("a", "2026-12-01T02:15:00Z"), s("b", "2026-12-01T02:15:30Z"), s("c", "2026-12-08T02:15:00Z")];
    expect(casiComparsi(salvati, new Date("2026-12-01T00:00:00Z")).map((x) => x.chiave)).toEqual(["c"]);
    expect(casiComparsi(salvati, new Date("2026-12-09T00:00:00Z"))).toEqual([]);
  });
});
