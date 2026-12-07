import { describe, expect, it } from "vitest";
import { nomeRateo, perSezione, totaliPerVoce, type VoceCedolino } from "@/domain/personale/cedolino";

const voci: VoceCedolino[] = [
  { sezione: "VOCI", codice: "AA245", descrizione: "Retribuzione", quantita: 22, unitario: 80, competenza: 1760 },
  { sezione: "VOCI", codice: "T202", descrizione: "Indennità di trasferta", quantita: 9, competenza: 202.5 },
  { sezione: "VOCI", codice: "WX2545", descrizione: "Assenza ingiustificata", quantita: 8, trattenuta: 80 },
  { sezione: "VOCI", codice: "L1110", descrizione: "Totale crediti da 730", competenza: 50, esclusa: "totale" },
  { sezione: "PREVIDENZIALI", codice: "005", descrizione: "INPS c/DIP", unitario: 1900, figurato: 9.19, trattenuta: 174.61 },
  { sezione: "PREVIDENZIALI", codice: "EBI", descrizione: "EBILOG c/AZI", trattenuta: 19, esclusa: "azienda" },
  { sezione: "ALTRA", codice: "X1", descrizione: "Sezione non prevista", competenza: 1 },
];

describe("archivio dei cedolini", () => {
  it("raggruppa per sezione nell'ordine del cedolino e lascia fuori dai totali le righe escluse", () => {
    const s = perSezione(voci);
    expect(s.map((x) => x.sezione)).toEqual(["VOCI", "PREVIDENZIALI", "ALTRA"]);
    expect(s[0]).toMatchObject({ titolo: "Voci retributive", competenze: 1962.5, trattenute: 80 });
    expect(s[0].voci).toHaveLength(4);
    expect(s[1]).toMatchObject({ competenze: 0, trattenute: 174.61 });
  });
  it("somma le stesse voci su più cedolini e conta le persone", () => {
    const t = totaliPerVoce([{ id: "a", voci }, { id: "b", voci: [{ sezione: "VOCI", codice: "AA245", descrizione: "Retribuzione", quantita: 20, competenza: 1600 }] }]);
    expect(t[0]).toMatchObject({ codice: "AA245", persone: 2, quantita: 42, competenze: 3360 });
    expect(t.find((x) => x.codice === "L1110")).toBeUndefined();
    expect(t.find((x) => x.codice === "EBI")).toBeUndefined();
    expect(t.find((x) => x.codice === "005")).toMatchObject({ persone: 1, trattenute: 174.61 });
  });
  it("nomi dei ratei di SIC e STD", () => {
    expect(nomeRateo("FERIE")).toBe("Ferie");
    expect(nomeRateo("R.O.L.")).toBe("ROL");
    expect(nomeRateo("EX FES")).toBe("Ex festività");
    expect(nomeRateo("ExFEST")).toBe("Ex festività");
    expect(nomeRateo("Ban.Or")).toBe("Banca ore");
    expect(nomeRateo("FerAgg")).toBe("Ferie aggiuntive");
  });
});
