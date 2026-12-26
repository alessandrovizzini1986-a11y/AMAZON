import { describe, expect, it } from "vitest";
import { gradinoDelGiorno, solleciti, type Combinazione } from "@/domain/presenze/solleciti";

const COMB: Combinazione[] = ["AAA", "BBB"].flatMap((station) => (["SIC", "STD"] as const).map((gruppo) => ({ station, gruppo })));
const tutti = COMB;

describe("solleciti del tracking", () => {
  it("gradini: gentile 1–2, urgente 3–5, scaduto dal 6", () => {
    expect([1, 2, 3, 5, 6, 10].map(gradinoDelGiorno)).toEqual(["gentile", "gentile", "urgente", "urgente", "scaduto", "scaduto"]);
  });
  it("conta solo il tracking salvato: chi l'ha salvato esce dall'elenco", () => {
    const s = solleciti({ oggi: "2027-01-04", combinazioni: COMB, salvati: [{ station: "AAA", gruppo: "SIC" }], fileMese: [] });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ gradino: "urgente", mese: "2026-12", push: true });
    expect(s[0].mancano).toEqual(["AAA STD", "BBB SIC", "BBB STD"]);
  });
  it("tutto salvato: nessun sollecito", () => {
    expect(solleciti({ oggi: "2027-01-08", combinazioni: COMB, salvati: tutti, fileMese: [] })).toEqual([]);
  });
  it("scaduto: dice la conseguenza; gentile: solo campanella", () => {
    const s = solleciti({ oggi: "2027-01-07", combinazioni: COMB, salvati: [], fileMese: [] })[0];
    expect(s.testo).toBe("Manca il tracking salvato di AAA e BBB: la scadenza del 5 è passata. Salvalo in Fine mese. Finché manca, i costi di quelle station restano una stima.");
    expect(solleciti({ oggi: "2027-01-01", combinazioni: COMB, salvati: [], fileMese: [] })[0].push).toBe(false);
  });
  it("dal 20: promemoria di metà mese per le station senza file del mese", () => {
    const s = solleciti({ oggi: "2026-12-21", combinazioni: COMB, salvati: tutti, fileMese: ["AAA"] });
    expect(s).toEqual([expect.objectContaining({ gradino: "meta-mese", mancano: ["BBB"], push: false })]);
    expect(solleciti({ oggi: "2026-12-19", combinazioni: COMB, salvati: tutti, fileMese: [] })).toEqual([]);
  });
});
