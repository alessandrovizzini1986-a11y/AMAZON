import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contoMese, eOfferta, faseDelMese, giorniDaFare, leggiOfferta, offertaSalvata, pareggioCon, ritmoMese, type Fogli, type Offerta } from "@/domain/gls/offerta";
import { daFareQui, fraseMese, fraseProduttivita, passiFile } from "@/app/(app)/gls/tariffa/sintesi";
import type { GiornoFile } from "@/domain/gls/fileGls";

// numeri inventati: quelli veri stanno solo nel database
const sei = (x: number) => Array(6).fill(x), dodici = (x: number) => Array(12).fill(x);
const fogli = (): Fogli => ({
  OFFERTA: [["ESODO IN TARIFFA?", "No"], ["Fase del piano di uscite", "M1–M4", "M5–M8", "M9–M12", "M13–M16", "M17–M20", "M21–M24"], ["Spedizioni affidate al giorno", ...sei(50)], ["Spedizioni affidate al mese", ...sei(1000)], ["Spedizioni affidate per rotta (produttività)", ...sei(10)], ["Rotte al mese", ...sei(100)], ["Autisti dipendenti, con i motricisti", ...sei(6)], ["Mezzi della flotta", ...sei(5)], ["Persone part-time (circa)", ...sei(0)],
    ["Personale dipendente, con gli aumenti", ...sei(500)], ["Mezzi della flotta: canoni e danni", ...sei(300)], ["Altri costi: telefoni", ...sei(100)], ["Incentivo esodo, solo se è in tariffa", ...sei(0)], ["Parte a consuntivo attesa al mese", ...sei(100)], ["Totale mensile atteso", ...sei(1000)], ["Controllo con CALCOLI E FONTI (deve essere 0)", ...sei(0)],
    ["€ PER SPEDIZIONE AFFIDATA", ...sei(1)], ["€ per rotta (la stessa offerta, pagata a rotta)", ...sei(10)], ["Affidato minimo pagato ogni mese", ...sei(900)], ["Rotte minime pagate ogni mese", ...sei(90)], ["Incasso della fase (mesi × totale)", ...sei(4000), 24000], ["€ PER SPEDIZIONE AFFIDATA, prezzo unico per 24 mesi", null, null, null, null, null, null, 1], ["€ per rotta, prezzo unico per 24 mesi", null, null, null, null, null, null, 10], ["5 — Cosa mettere nel contratto"], ["1. Un punto inventato."]],
  "BREAK EVEN": [["Costi fissi al mese: ci sono anche con zero spedizioni", ...sei(800)], ["Spedizioni che portano i nostri autisti, senza part-time", ...sei(1000)], ["Costo di ogni spedizione in più, con i part-time", ...sei(0.5)], ["BREAK EVEN, spedizioni al mese", ...sei(800)], ["Break even, rotte al mese", ...sei(80)], ["Quanto possono calare le spedizioni prima di perdere", ...sei(0.2)], ["5 — Come si calcola"], ["1. Si divide."]],
  "CONFRONTO ENGINEER": [["ENGINEER, € PER ROTTA", ...sei(12), 12], ["Engineer, tolto il suo esodo", ...sei(9), 9], ["NOI, € PER ROTTA", ...sei(10), 10]],
  "QUANTO PAGA GLS OGGI": [["1 — Quanto paga GLS, mese per mese"], ["Mese", "Fatturato"], ["Gennaio", 100, 10, 100, 10, 1, 5, 95, 9.5, 0.95], ["TOTALE", 100, 10, 100, 10, 1, 5, 95, 9.5, 0.95]],
  "PIANO 2027": [[null, "Q1 · M1–M4\ngen–apr 2027", "Q2 · M5–M8 mag–ago 2027"], ["Dipendenti: autisti, ufficio", ...sei(1)], ["Part-time 60%", ...sei(1)], ["MOG", ...sei(1)], ["Mezzi: canoni e danni", ...sei(1)], ["Telefoni, DPI", ...sei(1)], ["QUANTO SPENDO", ...sei(5)], ["Incasso con la nostra offerta a spedizione", ...sei(7)], ["RESTA, prima delle penali", ...sei(2), 12],
    ["5 — Il 2027 mese per mese"], ...["Spedizioni affidate", "Rotte che servono, media del martedì", "Rotta massima: il giorno più pieno", "MEZZI", "Autisti G1 a libro paga", "Part-time 60%, persone", "MOG, persone nel giorno più pieno", "QUANTO SPENDO", "Incasso con la nostra offerta a spedizione", "RESTA, prima delle penali"].map((v, i) => [v, ...dodici(i + 1)]), ["6 — Il 2028 mese per mese"], ["Spedizioni affidate", ...dodici(99)]],
  RIEPILOGO: [["3 — E se le cose cambiano? Quanto resta"], ["Un mese vuoto", -5, -6, "Pochi pacchi."], ["4 — In breve"], ["1. Una cosa."]],
});
const letta = (): Offerta => { const r = leggiOfferta(fogli()); if (!("offerta" in r)) throw new Error(r.manca.join()); return r.offerta; };

describe("offerta GLS letta dall'Excel", () => {
  it("si riconosce dai fogli e prende le righe giuste", () => {
    expect(eOfferta(["OFFERTA", "BREAK EVEN"])).toBe(true); expect(eOfferta(["OFFERTA"])).toBe(false);
    const o = letta();
    expect(o.volumi.mezzi).toEqual(sei(5)); expect(o.costo.mezzi).toEqual(sei(300));
    expect(o.anno.affidate).toEqual(dodici(1)); expect(o.anno.resta).toEqual(dodici(10)); expect(o.quarter.resta24).toBe(12);
    expect(o.periodi[0]).toBe("gen–apr 2027"); expect(o.oggi.mesi).toHaveLength(1);
    expect(o.testi).toMatchObject({ contratto: ["Un punto inventato."], pareggio: ["Si divide."], breve: ["Una cosa."] });
    expect(offertaSalvata(JSON.parse(JSON.stringify(o)))).toEqual(o); expect(offertaSalvata({ manca: ["x"] })).toBeNull();
  });
  it("una riga che manca o senza numeri ferma la lettura e si dice quale", () => {
    const a = fogli(); a["BREAK EVEN"] = a["BREAK EVEN"].slice(1);
    expect(leggiOfferta(a)).toEqual({ manca: [expect.stringContaining("Costi fissi al mese")] });
    const b = fogli(); b.OFFERTA.find((r) => r[0] === "Rotte al mese")![3] = null;
    expect(leggiOfferta(b)).toEqual({ manca: ["«Rotte al mese» nel foglio OFFERTA"] });
    const c = fogli(); c.OFFERTA.find((r) => String(r[0]).startsWith("Controllo"))![2] = 40;
    expect("manca" in leggiOfferta(c)).toBe(true);
    // un file salvato senza i valori delle formule: zero non è un prezzo
    const d = fogli(); d.OFFERTA.find((r) => r[0] === "€ PER SPEDIZIONE AFFIDATA")!.splice(1, 6, ...sei(0));
    expect("manca" in leggiOfferta(d)).toBe(true);
  });
  it("il conto del mese: minimo garantito, costo delle spedizioni in più, pareggio", () => {
    const o = letta();
    expect(contoMese(o, 0, 1000)).toMatchObject({ incasso: 1000, costi: 800, resta: 200, sottoMinimo: false });
    expect(contoMese(o, 0, 500)).toMatchObject({ incasso: 900, resta: 100, sottoMinimo: true });
    expect(contoMese(o, 0, 500, 1, false).resta).toBe(-300);
    expect(contoMese(o, 0, 1200).costi).toBe(900);
    expect(pareggioCon(o, 0, 1)).toBe(800); expect(pareggioCon(o, 0, 0.7)).toBeCloseTo(1500); expect(pareggioCon(o, 0, 0.5)).toBeNull(); expect(pareggioCon(o, 0, 0)).toBeNull();
  });
  it("fase, ritmo e giorni che mancano", () => {
    expect(["2026-12", "2027-01", "2027-04", "2027-05", "2028-12", "2030-01"].map(faseDelMese)).toEqual([0, 0, 0, 1, 5, 5]);
    expect(ritmoMese([{ data: "a", affidate: 100, feriale: true }, { data: "b", affidate: 200, feriale: true }, { data: "c", affidate: 10, feriale: false }], [null, 40])).toEqual({ affidate: 310, giorni: 2, mancano: 2, conPrevisione: 1, alGiorno: 150, stima: 500 });
    expect(ritmoMese([], [100]).stima).toBeNull();
    // febbraio 2027: 20 giorni da lunedì a venerdì
    expect(giorniDaFare("2027-02", new Set(["2027-02-01"]), new Set(["2027-02-02"]))).toHaveLength(18);
  });
  it("le frasi: risposta davanti, mai un sì senza dati", () => {
    expect(fraseProduttivita(12, 10, "a marzo 2027")).toMatch(/^Sì: .*2,0 in più/); expect(fraseProduttivita(9, 10, "a marzo 2027")).toMatch(/^No: .*1,0 in meno/); expect(fraseProduttivita(null, 10, "a marzo 2027")).toMatch(/^Non lo so/);
    const o = letta(), r = ritmoMese([{ data: "a", affidate: 1000, feriale: true }], []);
    expect(fraseMese("2027-03", r, contoMese(o, 0, 1000), true)).toMatch(/^Sì/); expect(fraseMese("2027-03", ritmoMese([], [null]), null, false)).toMatch(/^Non lo so/);
  });
  it("i passi: il primo che manca è il mandato, con il nome del file; le stampe non fermano la pagina", () => {
    const g = (manca: GiornoFile["manca"]) => ({ giorno: "2027-03-02", manca, nonCe: [], nonPrevisti: [], ha: {} }) as unknown as GiornoFile;
    const base = { oggi: "2027-03-03", forecastFinoAl: "2027-04-01", targhe: 0, offerta: { nome: "o.xlsx" }, nonLetta: null, al: {} };
    const p = passiFile({ ...base, giorni: [g(["LOG_GIORNALIERO", "MANDATO"])] });
    expect(daFareQui(p).map((x) => x.id)).toEqual(["MANDATO", "LOG_GIORNALIERO"]); expect(p[0].mancano[0].nome).toBe("E3_A_020327.txt");
    expect(daFareQui(passiFile({ ...base, giorni: [g(["CONSEGNE"])] }))).toEqual([]);
    expect(daFareQui(passiFile({ ...base, giorni: [], forecastFinoAl: "2027-03-01", targhe: 2, nonLetta: "n.xlsx" })).map((x) => x.id)).toEqual(["FORECAST", "TARGHE", "OFFERTA"]);
  });
  it("nel codice niente cifre dell'offerta", () => {
    for (const f of ["src/domain/gls/offerta.ts", "src/app/(app)/gls/tariffa/OffertaVista.tsx", "src/app/(app)/gls/tariffa/ComeVa.tsx"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/\d[\d.]*,\d{2} ?€|\b80[._]?000\b/);
  });
});
