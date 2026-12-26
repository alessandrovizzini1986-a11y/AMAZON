import { describe, expect, it } from "vitest";
import { DOMINIO, cellaGiorni, cellaMese, fraseMese, puntiCiechi, responsabili, type RigaRegistro } from "@/domain/completezza";

const sic = DOMINIO["presenze-sic"], fatt = DOMINIO.fatturato, adit = DOMINIO.adit, buste = DOMINIO["buste-sic"];

describe("registro di completezza: dati a mese", () => {
  it("il tracking del mese scorso è atteso fino al 5, poi manca", () => {
    expect(cellaMese(sic, "2026-11", "2026-12-05", false).stato).toBe("atteso");
    expect(cellaMese(sic, "2026-11", "2026-12-06", false).stato).toBe("mancante");
    expect(cellaMese(sic, "2026-11", "2026-12-06", true).stato).toBe("ok");
  });
  it("il tracking del mese in corso è grigio fino al 19 e giallo dal 20; con il file già caricato è in regola", () => {
    expect(cellaMese(sic, "2026-12", "2026-12-19", false).stato).toBe("atteso");
    expect(cellaMese(sic, "2026-12", "2026-12-20", false).stato).toBe("utile");
    expect(cellaMese(sic, "2026-12", "2026-12-20", false, { fileCaricato: true }).stato).toBe("parziale");
    // il giallo è solo per il tracking
    expect(cellaMese(buste, "2026-12", "2026-12-20", false).stato).toBe("atteso");
  });
  it("buste entro il 27 del mese dopo, ADIT entro 5 settimane", () => {
    expect(cellaMese(buste, "2026-11", "2026-12-27", false).stato).toBe("atteso");
    expect(cellaMese(buste, "2026-11", "2026-12-28", false).stato).toBe("mancante");
    expect(cellaMese(adit, "2026-10", "2026-12-05", false).stato).toBe("atteso");
    expect(cellaMese(adit, "2026-10", "2026-12-06", false).stato).toBe("mancante");
  });
  it("prima del primo caricamento non è un buco", () => {
    expect(cellaMese(sic, "2026-08", "2026-12-15", false, { inizio: "2026-10" }).stato).toBe("prima");
  });
});

describe("registro di completezza: dati a giorni (fatture entro 7 giorni)", () => {
  it("fatture fino al 10/12 il 15/12 sono in regola; fino al 05/12 sono in ritardo", () => {
    expect(cellaGiorni(fatt, "2026-12", "2026-12-15", "2026-12-10").stato).toBe("parziale");
    const c = cellaGiorni(fatt, "2026-12", "2026-12-15", "2026-12-05");
    expect(c.stato).toBe("mancante");
    expect(c.nota).toContain("06/12/2026");
  });
  it("i primi giorni del mese non sono ancora dovuti", () => {
    expect(cellaGiorni(fatt, "2026-12", "2026-12-06", null).stato).toBe("atteso");
    expect(cellaGiorni(fatt, "2026-12", "2026-12-08", null).stato).toBe("mancante");
  });
  it("un mese senza righe l'ultimo giorno è chiuso se ci sono già i mesi dopo", () => {
    expect(cellaGiorni(fatt, "2026-10", "2026-12-15", "2026-10-30").stato).toBe("mancante");
    expect(cellaGiorni(fatt, "2026-10", "2026-12-15", "2026-10-30", { dopo: true }).stato).toBe("ok");
  });
});

describe("registro di completezza: Q8 entro il 7 del mese dopo", () => {
  const q8 = DOMINIO.carburante;
  it("dicembre senza righe il 15/12 è atteso, con righe è in regola; dopo il 7/1 manca se non è completo", () => {
    expect(cellaGiorni(q8, "2026-12", "2026-12-15", null).stato).toBe("atteso");
    expect(cellaGiorni(q8, "2026-12", "2026-12-15", "2026-12-10").stato).toBe("parziale");
    expect(cellaGiorni(q8, "2026-12", "2027-01-07", null).stato).toBe("atteso");
    expect(cellaGiorni(q8, "2026-12", "2027-01-08", "2026-12-20").stato).toBe("mancante");
    expect(cellaGiorni(q8, "2026-12", "2027-01-08", "2026-12-31").stato).toBe("ok");
  });
});

describe("registro di completezza: riepiloghi", () => {
  const riga = (dominio: RigaRegistro["dominio"], station: string, celle: RigaRegistro["celle"]): RigaRegistro => ({ dominio, station, celle, mancaDal: null, mai: false });
  const righe = [
    riga("fatturato", "DER1", { "2026-12": cellaGiorni(fatt, "2026-12", "2026-12-15", "2026-12-05") }),
    riga("fatturato", "DER2", { "2026-12": cellaGiorni(fatt, "2026-12", "2026-12-15", "2026-12-10") }),
    riga("presenze-sic", "DER1", { "2026-12": cellaMese(sic, "2026-12", "2026-12-15", false) }),
  ];
  it("punti ciechi = righe con un mese mancante", () => {
    expect(puntiCiechi(righe).map((r) => `${r.dominio}/${r.station}`)).toEqual(["fatturato/DER1"]);
  });
  it("la frase del mese dice fin dove arrivano i dati e cosa è atteso", () => {
    const f = fraseMese(righe, "2026-12", ["fatturato", "presenze-sic"]).map((x) => x.testo);
    expect(f[0]).toBe("Fatture Amazon fino al 05/12, in ritardo (DER1)");
    expect(f[1]).toBe("Tracking dei dipendenti: atteso entro il 05/01/2027");
  });
  it("i responsabili vengono dalla configurazione «id: nome»; gli id sconosciuti si ignorano", () => {
    expect(responsabili(["portale: Persona A", "boh: X", "fatturato:", "adit : Persona B"])).toEqual({ portale: "Persona A", adit: "Persona B" });
  });
});

describe("certificati di malattia nel registro", () => {
  it("ogni giorno di rilascio è dovuto entro 8 giorni (un file a settimana): la stessa soglia di «chi è in malattia oggi»", async () => {
    const { DOMINIO, cellaGiorni } = await import("@/domain/completezza");
    const { GIORNI_REGISTRO_FRESCO } = await import("@/domain/personale/certificati");
    const d = DOMINIO.certificati;
    expect(d.tipo).toBe("giorno"); expect(d.ritardo).toBe(GIORNI_REGISTRO_FRESCO); expect(d.gruppo).toBe("Persone");
    expect(GIORNI_REGISTRO_FRESCO).toBe(8);
    // registro al 18/12: oggi 20/12 e ancora il 26/12 è in regola (il file della settimana può non essere arrivato); dal 27/12 manca il 19
    expect(cellaGiorni(d, "2026-12", "2026-12-20", "2026-12-18").stato).toBe("parziale");
    expect(cellaGiorni(d, "2026-12", "2026-12-26", "2026-12-18").stato).toBe("parziale");
    expect(cellaGiorni(d, "2026-12", "2026-12-27", "2026-12-18").stato).toBe("mancante");
    expect(cellaGiorni(d, "2026-11", "2026-12-20", "2026-11-30").stato).toBe("ok");
  });
});
