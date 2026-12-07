import { describe, expect, it } from "vitest";
import { annoDaNome } from "@/domain/fatture/consuntivo";
import { costoDi, gruppoDi, leggiConsuntivoCompleto, nomeFornitore, totaliMeseGruppo } from "@/domain/consuntivo/completo";

const H = ["Mese", "Category code", "Rapp. Lavoro", "CDC", "Customer type", "Cognome e Nome Collaboratore / Ragione Sociale Fornitore", "Tipologia Costo", "Zona", "Note", "Costo Accantonato", "Costo Effettivo", "Costo del venduto", "Fatturato Effettivo", "Fatturato"];
const r = (mese: string, cat: string, rap: string, cdc: string, forn: string, tip: string | null, zona: string | null, acc: number | null, eff: number | null, fatt: number | null = null) => [mese, cat, rap, cdc, "x", forn, tip, zona, "nota con un nome", acc, eff, (acc ?? 0) + (eff ?? 0), null, fatt];
const M = [[], H,
  r("Gennaio", "COSTO LAVORO", "SIC", "5569 - TRASPORTO PS", "CDL GENNAIO 2030", "CDL SIC", "PRV1".replace("PRV", "DER"), 0, 1000),
  r("Gennaio", "COSTO LAVORO", "SIC", "5569 - TRASPORTO PS", "Rossi Mario Inventato", "NOTE SPESE", "DER1", 0, 50),
  r("Gennaio", "COSTO LAVORO", "SIC", "5569 - TRASPORTO PS", "ACCANTONAMENTO FERIE", "ACCANTONAMENTO SIC", "DER1", 200, 0),
  r("Gennaio", "COSTO LAVORO", "TD Somm.ne", "5569 - TRASPORTO PS", "FT. AGENZIA GENNAIO", "INTERNAL TEMPS", "DER1", 0, 700),
  r("Gennaio", "COSTO LAVORO", "P.IVA Fornitore", "5569 - TRASPORTO PS", "Buoni Inventati S.r.l.", "BUONI PASTO", "DER1", 0, 30),
  r("Gennaio", "MEZZI TRASPORTO", "P.IVA Fornitore", "5569 - TRASPORTO PS", "Noleggi Inventati S.P.A.", "AUTOMEZZI", "der1 ", 10, 300),
  r("Gennaio", "MEZZI TRASPORTO", "P.IVA Fornitore", "5569 - TRASPORTO PS", "NOLEGGI INVENTATI SPA.", "AUTOMEZZI", "DER1", 0, 100),
  r("Gennaio", "MEZZI TRASPORTO", "P.IVA Fornitore", "5569 - TRASPORTO PS", "Storno", "AUTOMEZZI", null, -40, 0),
  r("Gennaio", "MEZZI TRASPORTO", "P.IVA Fornitore", "5569 - TRASPORTO PS", "Zona strana", "DANNI", "MILANO", 0, 9),
  r("Gennaio", "RICAVO", "Fattura emessa", "5569 - TRASPORTO PS", "Storno accantonamento", null, "DER1", null, null, 5000),
  r("Febbraio", "MEZZI TRASPORTO", "P.IVA Fornitore", "5565 - LOGISTICA PS", "Benzina Inventata Spa", "CARBURANTE", null, 0, 80),
  r("Febbraio", "MEZZI TRASPORTO", "P.IVA Fornitore", "5566 - ALTRO", "Altro cliente", "CARBURANTE", null, 0, 999),
  r("Totale", "", "", "", "", "", "", 0, 0),
];

describe("consuntivo contabile completo", () => {
  const l = leggiConsuntivoCompleto(M as never, 2030);
  it("tiene Amazon e GLS, scarta gli altri centri di costo e le zone che non sono DS", () => {
    expect(l.mesi).toEqual([1, 2]);
    expect(l.altriCdc).toBe(1);
    expect(l.scartate).toBe(1);
    expect(l.righe.find((x) => x.cdc === "5565")).toMatchObject({ ds: "GLS", tipologia: "CARBURANTE", effettivo: 80 });
  });
  it("somma lo stesso fornitore scritto in due modi e tiene i costi non ripartiti", () => {
    const n = l.righe.filter((x) => x.tipologia === "AUTOMEZZI");
    expect(n.find((x) => x.ds === "DER1")).toMatchObject({ fornitore: "NOLEGGI INVENTATI SPA", accantonato: 10, effettivo: 400 });
    expect(n.find((x) => x.ds === "")).toMatchObject({ accantonato: -40 });
  });
  it("non salva nomi di dipendenti né note", () => {
    expect(l.righe.filter((x) => x.categoria === "COSTO LAVORO" && x.rapporto !== "P.IVA Fornitore").every((x) => x.fornitore === "")).toBe(true);
    expect(JSON.stringify(l.righe)).not.toMatch(/Rossi|nota con/i);
    expect(l.righe.find((x) => x.tipologia === "BUONI PASTO")?.fornitore).toBe("BUONI INVENTATI SRL");
  });
  it("gruppi e totali per mese", () => {
    const t = totaliMeseGruppo(l.righe, "5569");
    expect(t["1|PERSONALE_SIC"]).toBe(1250);
    expect(t["1|PERSONALE_STD"]).toBe(700);
    expect(t["1|PERSONALE_ALTRO"]).toBe(30);
    expect(t["1|FURGONI"]).toBe(370);
    expect(t["1|RICAVI"]).toBe(5000);
    expect(totaliMeseGruppo(l.righe, "5565")["2|CARBURANTE"]).toBe(80);
  });
  it("regole dei gruppi", () => {
    expect(gruppoDi("COSTO LAVORO", "CDL SIC - STAFF")).toBe("STAFF");
    expect(gruppoDi("COSTO LAVORO", "ACCANTONAMENTO SIC - STAFF")).toBe("STAFF");
    expect(gruppoDi("COSTO LAVORO", "TICKET COMPLIMENTS")).toBe("PERSONALE_SIC"); // PDR
    expect(gruppoDi("MEZZI TRASPORTO", "PEDAGGI", "BEEDEEZ")).toBe("ALTRO"); // corsi di formazione
    expect(gruppoDi("MEZZI TRASPORTO", "PEDAGGI", "ALTRO FORNITORE")).toBe("PEDAGGI");
    expect(gruppoDi("MEZZI TRASPORTO", "MULTE FURGONI")).toBe("DANNI");
    expect(gruppoDi("MEZZI TRASPORTO", "AFFITTI AMAZON")).toBe("PARCHEGGI");
    expect(gruppoDi("MEZZI TRASPORTO", "AUTO")).toBe("ALTRO");
    expect(gruppoDi("SUPPORTO BUSINESS", "TELEFONICHE")).toBe("ALTRO");
    expect(nomeFornitore(" Prova  S.p.A. ")).toBe("PROVA SPA");
    expect(costoDi({ accantonato: 1.1, effettivo: 2.2 })).toBe(3.3);
  });
  it("anno dal nome del file", () => {
    const oggi = new Date("2031-01-10");
    expect(annoDaNome("consuntivo_costi_fatturato_2030.xlsx", oggi)).toBe(2030);
    expect(annoDaNome("09_30_FO_PER_PROVA.xlsx", oggi)).toBe(2030);
    expect(annoDaNome("abc123-09_30_FO_PER_PROVA.xlsx", oggi)).toBe(2030);
    expect(annoDaNome("Outsourcing_PROVA_del_mese_di_Dicembre.xlsx", oggi)).toBeNull();
    expect(annoDaNome("13_99_altro.xlsx", oggi)).toBeNull();
  });
  it("divide tra le 7 station la consulenza senza DS", () => {
    const x = leggiConsuntivoCompleto([H, r("Marzo", "SUPPORTO BUSINESS", "P.IVA Fornitore", "5569 - TRASPORTO PS", "Agicom", "CONSULENZA", null, 3200, 0)] as never, 2030).righe;
    expect(x).toHaveLength(7);
    expect(x.map((y) => y.ds)).toEqual(["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"]);
    expect(x.every((y) => y.accantonato === 457.14)).toBe(true);
  });
  it("senza le colonne giuste lo dice", () => {
    expect(() => leggiConsuntivoCompleto([["a", "b"]], 2030)).toThrow(/SOLITO/);
  });
});
