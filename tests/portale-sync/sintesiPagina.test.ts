import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { daRiprovare, passiChiusi, riassuntoDati, quantoDalPrevisto, riassuntoScadenze, rigaGiro, rispostaGiro, ultimiGiri, ultimoFatturato, versionePreferito, vociResta } from "@/app/(app)/portale-amazon/sintesi";

describe("Dati Amazon: la risposta sul giro di oggi", () => {
  it("fatto, non finito, da fare", () => {
    expect(rispostaGiro({ fattoAlle: "14:32", nonFinitoAlle: null, orario: "14:00" })).toBe("Sì, è fatto: alle 14:32.");
    // un secondo giro fermato non toglie quello finito bene
    expect(rispostaGiro({ fattoAlle: "14:32", nonFinitoAlle: "16:10", orario: "14:00" })).toMatch(/^Sì/);
    expect(rispostaGiro({ fattoAlle: null, nonFinitoAlle: "14:05", orario: "14:00" })).toMatch(/^No, non è finito: quello delle 14:05/);
    expect(rispostaGiro({ fattoAlle: null, nonFinitoAlle: null, orario: "14:00" })).toBe("No, è ancora da fare: dalle 14:00, pochi minuti.");
  });
  it("la riga in testa: fatto solo se è finito bene", () => {
    expect(rigaGiro({ fattoAlle: "14:32", nonFinitoAlle: null, orario: "14:00" })).toBe("Giro del portale di oggi: fatto alle 14:32.");
    expect(rigaGiro({ fattoAlle: null, nonFinitoAlle: "14:05", orario: "14:00" })).toContain("non è finito");
    expect(rigaGiro({ fattoAlle: null, nonFinitoAlle: null, orario: "14:00" })).toContain("ancora da fare, dalle 14:00");
  });
  it("il numero grande delle rotte, in parole", () => {
    expect(quantoDalPrevisto(-2.34)).toBe("2,3% in meno del previsto");
    expect(quantoDalPrevisto(1)).toBe("1% in più del previsto");
    expect(quantoDalPrevisto(0.04)).toBe("Come previsto");
    expect(quantoDalPrevisto(null)).toBe("—");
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
      "1 fattura nuova da prendere in Fatture → Importa", "2 letture non riuscite: le rifà il prossimo giro", "3 dati che Amazon sta per cancellare e che il sito non ha: serve un altro giro"]);
  });
  // mercoledì 23/12: la settimana in corso comincia domenica 20
  const x = { oggi: "2026-12-23", ultimoGiro: "2026-12-23", harmony: { modo: "attivo" as const, nelSito: [], fatturatoFinoAl: { DER1: "2026-12-12", DLO5: "2026-12-05", DVN1: "2026-12-12" } } };
  const e = (fonte: string, periodo: string, stazione = "DER1", esito = "errore") => ({ fonte, stazione, periodo, esito });
  it("da riprovare: solo le letture che il prossimo giro rifà davvero", () => {
    const si = [e("rotte_oggi", "2026-12-23"), e("rotte_giorno", "2026-12-10"), e("fatture", "2026-12-23"), e("harmony", "2026-12-13"), e("harmony", "2026-12-20"), e("qualita_driver_settimana", "2026-W50")];
    const no = [e("rotte_oggi", "2026-12-22"), e("rotte_giorno", "2026-03-01"), e("fatture", "2026-12-20"), e("harmony", "2026-12-06"), e("harmony", "2026-10-04"), e("harmony_prova", "2026-12-13"), e("driver_settimana", "2026-W50")];
    expect(daRiprovare([...si, ...no], x)).toEqual(si);
    expect(daRiprovare(si, { ...x, harmony: { ...x.harmony, modo: "spento" } }).map((y) => y.fonte)).not.toContain("harmony");
  });
  it("da riprovare: la rilettura fallita di un periodo già letto bene conta, se il giro lo rilegge ancora", () => {
    const si = [e("rotte_oggi", "2026-12-23", "DER1", "ok"), e("rotte_giorno", "2026-12-21", "DER1", "ok"), e("stazione_giorno", "2026-12-16", "DER1", "vuoto"), e("harmony", "2026-12-13", "DER1", "ok")];
    const no = [e("rotte_oggi", "2026-12-22", "DER1", "ok"), e("rotte_giorno", "2026-12-20", "DER1", "ok"), e("stazione_giorno", "2026-12-15", "DER1", "ok"), e("harmony", "2026-12-06", "DER1", "ok")];
    expect(daRiprovare([...si, ...no], x)).toEqual(si);
    // Harmony: una settimana chiusa, o già letta oggi in un altro modo, il giro non la chiede più
    const letta = (o: object) => ({ ...x, harmony: { ...x.harmony, nelSito: [{ stazione: "DER1", domenica: "2026-12-13", lettaIl: "2026-12-22T13:00:00.000Z", aperti: 0, ...o }] } });
    expect(daRiprovare([si[3]], letta({}))).toEqual([]);
    expect(daRiprovare([si[3]], letta({ aperti: 1 }))).toEqual([si[3]]);
    expect(daRiprovare([si[3]], letta({ aperti: 1, lettaOggi: true }))).toEqual([]);
  });
  it("da riprovare: Harmony guarda l'ultima fattura di ogni station, non una data sola", () => {
    const l = [e("harmony", "2026-12-06", "DER1"), e("harmony", "2026-12-06", "DLO5"), e("harmony", "2026-12-06", "DVN5"), e("harmony", "2026-12-06", "DLO2")];
    // DLO5 è fatturata fino al 5: la settimana dal 6 serve ancora; DVN5 segue DVN1; DLO2 senza fatture note guarda solo la settimana scorsa
    expect(daRiprovare(l, x).map((y) => y.stazione)).toEqual(["DLO5"]);
  });
  it("la versione del preferito: un giro interrotto non dice niente, vale quello chiuso prima", () => {
    const aperto = { chiamate: 40, rimandate: 0, recupero: false }, chiuso = (v?: number | null) => ({ chiamate: 40, errori: 0, fermato: null, ...(v === undefined ? {} : { versionePreferito: v }) });
    expect(versionePreferito([])).toBeNull();
    expect(versionePreferito([aperto])).toBeNull();
    expect(versionePreferito([aperto, chiuso(5), chiuso(2)])).toBe(5);
    expect(versionePreferito([chiuso(), chiuso()])).toBe(2);
    expect(versionePreferito([aperto, chiuso(null)])).toBe(2);
  });
  it("il recupero su file aperto non è un giro non finito", () => {
    const g = (nomeFile: string, completato: boolean) => ({ nomeFile, completato });
    const ieri = g("Giro portale 2026-12-22", true);
    expect(ultimiGiri([g("Recupero portale (file) 2026-12-23", false), ieri])).toEqual({ giro: ieri, daMostrare: ieri });
    const caricato = g("Recupero portale (file) 2026-12-23", true);
    expect(ultimiGiri([caricato, ieri])).toEqual({ giro: ieri, daMostrare: caricato });
    expect(ultimiGiri([])).toEqual({ giro: null, daMostrare: null });
  });
  it("il riassunto dei dati: le rotte in fattura della station più avanti", () => {
    expect(ultimoFatturato(x.harmony.fatturatoFinoAl)).toBe("2026-12-12");
    expect(ultimoFatturato({})).toBeNull();
    expect(riassuntoDati({ pacchi: "22/12/2026", rotte: "22/12/2026", fatturate: "—" })).toBe("Pacchi fino al 22/12/2026, rotte fino al 22/12/2026, rotte in fattura fino al —");
  });
  it("il riassunto delle scadenze", () => {
    expect(riassuntoScadenze(0, 0, 0)).toBe("Nessun dato in scadenza · letture tutte riuscite");
    expect(riassuntoScadenze(2, 5, 1)).toBe("2 dati in scadenza · 5 letture non riuscite, 1 da rifare");
    expect(riassuntoScadenze(1, 1, 0)).toBe("1 dato in scadenza · 1 lettura non riuscita, nessuna da rifare");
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
