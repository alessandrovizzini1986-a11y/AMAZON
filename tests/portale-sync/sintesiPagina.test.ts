import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { daRiprovare, passiChiusi, riassuntoScadenze, rispostaGiro, vociResta } from "@/app/(app)/portale-amazon/sintesi";

describe("Dati Amazon: la risposta sul giro di oggi", () => {
  it("fatto, non finito, da fare", () => {
    expect(rispostaGiro({ fattoAlle: "14:32", nonFinitoAlle: null, orario: "14:00" })).toBe("Sì, il giro di oggi è fatto: alle 14:32.");
    // un secondo giro fermato non toglie quello finito bene
    expect(rispostaGiro({ fattoAlle: "14:32", nonFinitoAlle: "16:10", orario: "14:00" })).toMatch(/^Sì/);
    expect(rispostaGiro({ fattoAlle: null, nonFinitoAlle: "14:05", orario: "14:00" })).toMatch(/^No, il giro di oggi non è finito: quello delle 14:05/);
    expect(rispostaGiro({ fattoAlle: null, nonFinitoAlle: null, orario: "14:00" })).toBe("No, il giro di oggi è ancora da fare: si fa alle 14:00, pochi minuti.");
  });
  it("i passi si chiudono solo a giro fatto e a chi ha già usato il preferito aggiornato", () => {
    expect(passiChiusi(true, 5, 3)).toBe(true);
    expect(passiChiusi(true, 3, 3)).toBe(true);
    expect(passiChiusi(true, null, 3)).toBe(false); // l'ha fatto un collega
    expect(passiChiusi(true, 2, 3)).toBe(false); // preferito vecchio: i passi servono
    expect(passiChiusi(false, 5, 3)).toBe(false);
  });
  it("cosa resta: un numero che non si legge non è zero", () => {
    expect(vociResta({ fatture: 0, letture: 0, inScadenza: 0 })).toEqual([]);
    expect(vociResta({ letture: 0, inScadenza: 0 })).toEqual([]);
    expect(vociResta({ fatture: null, letture: 0, inScadenza: 0 }).map((v) => v.chiave)).toEqual(["ignoto"]);
    expect(vociResta({ fatture: 1, letture: 2, inScadenza: 3 }).map((v) => v.testo)).toEqual([
      "1 fattura nuova da prendere in Fatture → Importa", "2 letture non riuscite: le riprova da solo il prossimo giro", "3 dati che il portale sta per cancellare e che il sito non ha: serve un altro giro"]);
  });
  it("da riprovare: solo le letture che il prossimo giro rifà davvero", () => {
    const x = { oggi: "2026-12-23", ultimoGiro: "2026-12-23", harmony: "attivo" as const, fatturatoFinoAl: "2026-12-12" };
    const e = (fonte: string, periodo: string) => ({ fonte, stazione: "DER1", periodo });
    const si = [e("rotte_oggi", "2026-12-23"), e("rotte_giorno", "2026-12-20"), e("fatture", "2026-12-23"), e("harmony", "2026-12-13"), e("qualita_driver_settimana", "2026-W50")];
    const no = [e("rotte_oggi", "2026-12-22"), e("rotte_giorno", "2026-03-01"), e("fatture", "2026-12-20"), e("harmony", "2026-12-06"), e("harmony", "2026-10-04"), e("harmony_prova", "2026-12-13"), e("driver_settimana", "2026-W50")];
    expect(daRiprovare([...si, ...no], x)).toEqual(si);
    expect(daRiprovare(si, { ...x, harmony: "spento" }).map((y) => y.fonte)).not.toContain("harmony");
  });
  it("il riassunto delle scadenze", () => {
    expect(riassuntoScadenze(0, 0, 0)).toBe("Nessun dato in scadenza · nessuna lettura non riuscita");
    expect(riassuntoScadenze(2, 5, 1)).toBe("2 dati in scadenza · 5 letture non riuscite nel registro, 1 da riprovare");
    expect(riassuntoScadenze(1, 1, 0)).toBe("1 dato in scadenza · 1 lettura non riuscita nel registro, nessuna da riprovare");
  });
});

describe("Dati Amazon: le ancore a cui puntano le altre pagine", () => {
  const pagina = readFileSync("src/app/(app)/portale-amazon/page.tsx", "utf8");
  it("ci sono tutte, e la zona di Harmony resta dentro #harmony", () => {
    for (const id of ["giro", "telefono", "forecast", "rotte-forecast", "harmony", "incentivi", "recupero", "file", "scadenze"]) expect(pagina.split(`id="${id}"`).length - 1, id).toBe(1);
    const da = pagina.indexOf('id="harmony"');
    expect(pagina.slice(da, pagina.indexOf('titolo="Cosa c\'è nel sito"', da))).toContain("<HarmonyZip />");
  });
  it("il numero delle fatture viene dallo stesso elenco di Importa", () => {
    expect(pagina).toContain("where: DAL_GIRO");
    expect(readFileSync("src/app/(app)/fatture-amazon/importa/page.tsx", "utf8")).toContain("where: DAL_GIRO");
  });
  it("una zona o un'anteprima dentro una sezione chiusa la apre", () => {
    expect(readFileSync("src/components/Dropzone.tsx", "utf8")).toContain("apriSezioni(input.current)");
    expect(readFileSync("src/components/InVista.tsx", "utf8")).toContain("apriSezioni(ref.current)");
  });
});
