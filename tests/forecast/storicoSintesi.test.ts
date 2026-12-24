import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fraseErrore, riassuntoFurgoni } from "@/app/(app)/fatture-amazon/forecast/storico/sintesi";

const P = { settimane: 13, ultima: "wk 12" };
describe("Storico forecast: la frase in testa", () => {
  it("dice i due errori che la pagina mostra, e quello che manca senza percentuale", () => {
    expect(fraseErrore(4.12, 2.9, null)).toBe("Due settimane prima il forecast di Amazon sbaglia in media del 4,1%. Quello della settimana stessa sbaglia del 2,9%.");
    expect(fraseErrore(6, null, "DER1")).toBe("Due settimane prima il forecast di Amazon per DER1 sbaglia in media del 6,0%.");
    expect(fraseErrore(null, 2.9, null)).toMatch(/2,9%\. Quanto sbaglia due settimane prima non si può ancora dire: servono più versioni\.$/);
    expect(fraseErrore(null, null, null)).not.toMatch(/%/);
  });
  it("i furgoni: dove mancano, e le station senza forecast non contano come a posto", () => {
    expect(riassuntoFurgoni([{ ds: "DER1", flotta: 80, max: 84 }, { ds: "DLO2", flotta: 60, max: 60 }], P)).toBe("Nelle prossime 13 settimane (fino alla wk 12) non bastano in 1 station su 2: DER1 ne mancano 4");
    expect(riassuntoFurgoni([{ ds: "DER1", flotta: 80, max: 70 }, { ds: "DLO2", flotta: 60, max: 0 }], P)).toBe("Nelle prossime 13 settimane (fino alla wk 12) bastano a DER1 anche nel giorno più carico (1 senza forecast)");
    expect(riassuntoFurgoni([{ ds: "DLO2", flotta: 60, max: 0 }], P)).toMatch(/^Nessuna/);
  });
  it("le ancore delle tessere e quella dei furgoni, a cui portano le altre pagine", () => {
    const c = readFileSync("src/app/(app)/fatture-amazon/forecast/storico/StoricoClient.tsx", "utf8");
    for (const id of ["precisione", "settimana-versione", "furgoni", "evoluzione"]) expect(c, id).toContain(`<Esplodi id="${id}"`);
    expect(readFileSync("src/app/(app)/panoramica/mezzi/page.tsx", "utf8")).toContain("/fatture-amazon/forecast/storico#furgoni");
  });
});
