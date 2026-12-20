import { describe, expect, it } from "vitest";
import { fraseApertura, fraseRotteOggi, frasiSecondoGiro, nienteDiNuovo, type SecondoGiro } from "@/domain/giroSecondo";

const base: SecondoGiro = { giaFattoAlle: "14:32", letture: 0, righe: 0, rotteOggi: 404, rotteOggiPrima: 404, fattureNuove: 0, harmonyLetti: 0, errori: 0 };

describe("secondo giro della giornata: dice solo quello che è nuovo", () => {
  it("niente di nuovo: lo dice chiaro, con l'ora del giro di prima", () => {
    expect(nienteDiNuovo(base)).toBe(true);
    const f = frasiSecondoGiro(base).join(" ");
    expect(f).toContain("Niente di nuovo dal giro delle 14:32");
    expect(f).toContain("404, come prima");
    expect(f).toContain("nessuna nuova");
  });
  it("il primo giro della giornata non è mai «niente di nuovo»", () => {
    expect(nienteDiNuovo({ ...base, giaFattoAlle: null, rotteOggiPrima: null })).toBe(false);
    expect(frasiSecondoGiro({ ...base, giaFattoAlle: null })).toEqual([]);
  });
  it("basta una cosa nuova perché non sia «niente»: rotte di oggi, fatture, dati che mancavano, Harmony", () => {
    expect(nienteDiNuovo({ ...base, rotteOggi: 410 })).toBe(false);
    expect(nienteDiNuovo({ ...base, fattureNuove: 1 })).toBe(false);
    expect(nienteDiNuovo({ ...base, letture: 2, righe: 30 })).toBe(false);
    expect(nienteDiNuovo({ ...base, harmonyLetti: 1 })).toBe(false);
  });
  it("con una lettura non riuscita non si dice «niente di nuovo»", () => {
    expect(nienteDiNuovo({ ...base, errori: 1 })).toBe(false);
  });
  it("le rotte di oggi: come prima, in più, in meno; senza un prima solo il numero", () => {
    expect(fraseRotteOggi(404, 404)).toBe("Rotte di oggi: 404, come prima.");
    expect(fraseRotteOggi(410, 404)).toBe("Rotte di oggi: 410, 6 in più di prima.");
    expect(fraseRotteOggi(400, 404)).toBe("Rotte di oggi: 400, 4 in meno di prima.");
    expect(fraseRotteOggi(404, null)).toBe("Rotte di oggi: 404.");
  });
  it("qualcosa di nuovo: dice cosa, e che il resto c'era già", () => {
    const f = frasiSecondoGiro({ ...base, rotteOggi: 410, letture: 2, righe: 31 });
    expect(f[0]).toContain("Dal giro delle 14:32 ho scaricato solo quello che mancava o è cambiato");
    expect(f).toContain("Rotte di oggi: 410, 6 in più di prima.");
    expect(f).toContain("Dati che mancavano: 2 letture, 31 righe salvate.");
    expect(frasiSecondoGiro({ ...base, rotteOggi: 410 })).toContain("Dati dei giorni passati: già tutti nel sito.");
  });
  it("all'inizio dice subito che il giro di oggi c'è già", () => {
    expect(fraseApertura("14:32", 0)).toContain("già stato fatto alle 14:32");
    expect(fraseApertura("14:32", 0)).toContain("Guardo solo le rotte di oggi");
    expect(fraseApertura("14:32", 1)).toContain("1 lettura");
  });
});
