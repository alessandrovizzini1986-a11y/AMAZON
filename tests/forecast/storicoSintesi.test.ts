import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fraseErrore, riassuntoFurgoni } from "@/app/(app)/fatture-amazon/forecast/storico/sintesi";

const P = { settimane: 13, ultima: "sett. 12" };
describe("Storico forecast: la frase in testa", () => {
  it("dice i due errori che la pagina mostra, e quello che manca senza percentuale", () => {
    expect(fraseErrore(4.12, 2.9, null)).toBe("Amazon sbaglia in media 4,1% due settimane prima e 2,9% nella settimana stessa, in più o in meno. È l'errore in euro, non sul numero di rotte.");
    expect(fraseErrore(6, null, "DER1")).toBe("Amazon per DER1 sbaglia in media 6,0% due settimane prima, in più o in meno. È l'errore in euro, non sul numero di rotte.");
    expect(fraseErrore(null, 2.9, null)).toMatch(/2,9%, in più o in meno\. .*Due settimane prima non si può ancora dire: servono più file\.$/);
    expect(fraseErrore(null, null, null)).not.toMatch(/%/);
  });
  it("i furgoni: dove mancano, e le station senza forecast non contano come a posto", () => {
    expect(riassuntoFurgoni([{ ds: "DER1", flotta: 80, max: 84 }, { ds: "DLO2", flotta: 60, max: 60 }], P)).toBe("Nelle prossime 13 settimane (fino alla sett. 12) non bastano in 1 station su 2: DER1 ne mancano 4");
    expect(riassuntoFurgoni([{ ds: "DER1", flotta: 80, max: 70 }, { ds: "DLO2", flotta: 60, max: 0 }], P)).toBe("Nelle prossime 13 settimane (fino alla sett. 12) bastano a DER1 anche nel giorno più pieno (di 1 non lo so)");
    expect(riassuntoFurgoni([{ ds: "DLO2", flotta: 60, max: 0 }], P)).toMatch(/^Mancano le Next/);
  });
  it("le ancore delle tessere e quella dei furgoni, a cui portano le altre pagine", () => {
    const c = readFileSync("src/app/(app)/fatture-amazon/forecast/storico/StoricoClient.tsx", "utf8");
    for (const id of ["precisione", "settimana-versione", "furgoni", "evoluzione"]) expect(c, id).toContain(`<Esplodi id="${id}"`);
    expect(readFileSync("src/app/(app)/panoramica/mezzi/page.tsx", "utf8")).toContain("/fatture-amazon/forecast/storico#furgoni");
  });
});
