import { describe, expect, it } from "vitest";
import type { Fogli } from "@/domain/gls/offerta";
import { NESSUNA_MOSSA, erroreNomeProva, esitoCambiato, esitoDa, esitoDi, leggiPersone, mosseDa, stesseMosse, stessoNomeProva, mogCheBastano, settimane, simula, teste, type AnnoSim, type Mosse, type PersoneSim } from "@/domain/gls/simulatorePersone";
import { fraseSimulatore, mosseInParole } from "@/app/(app)/gls/tariffa/sintesi";

// numeri inventati
const d = (x: number) => Array(12).fill(x);
const anno = (): AnnoSim => ({ fissi: d(8), assenti: d(0.2), partTime: d(1), mog: d(2), costoFissi: d(1000), costoPartTime: d(0), costoMog: d(0) });
// lunedì 4 (6 rotte), martedì 5 (12), mercoledì 6 festa
const p = (): PersoneSim => ({ giorni: [["2027-01-04", 1, 6], ["2027-01-05", 2, 12], ["2027-01-06", 3, 0]].map(([data, giorno, r]) => ({ data: data as string, giorno: giorno as number, mese: 1, rotte: [r, r] as [number, number], chieste: [r, r] as [number, number] })), anni: [anno(), anno()], motricisti: 2, costoAutista: 100, costoGiornata: 10, minimoMog: 3, oggi: null });
const mossa = (x: Partial<Record<keyof Mosse, number>>): Mosse => ({ fissi: { piu: x.fissi ?? 0, mesi: {} }, partTime: { piu: x.partTime ?? 0, mesi: {} }, mog: { piu: x.mog ?? 0, mesi: {} } });

describe("simulatore delle persone GLS", () => {
  it("giorno per giorno: fissi presenti, part-time dal martedì, poi i MOG", () => {
    const e = simula(p(), 0, NESSUNA_MOSSA), [lun, mar, mer] = e.giorni;
    expect(lun).toMatchObject({ fissi: 8, partTime: 0, mogLavora: 0, senza: 0, fermi: 2 });
    expect(mar).toMatchObject({ fissi: 8, partTime: 1, mogLavora: 2, senza: 1, fermi: 0 });
    expect(mer).toMatchObject({ fissi: 0, partTime: 0, mog: 0, senza: 0 });
    // MOG: 2 persone × 3 giornate minime, non le 2 lavorate
    expect(e.mesi[0]).toMatchObject({ senza: 1, giorniScoperti: 1, peggiore: 1, costoFissi: 1000, costoPartTime: 10, costoMog: 60 });
  });
  it("le mosse: tutto l'anno, un mese solo che vince, mai sotto zero", () => {
    expect(simula(p(), 0, mossa({ fissi: -1 })).mesi[0].costoFissi).toBe(900);
    expect(teste(p(), 0, { ...mossa({ mog: 5 }), mog: { piu: 5, mesi: { 1: 0 } } }).mog.slice(0, 3)).toEqual([7, 0, 7]);
    expect(teste(p(), 0, mossa({ partTime: -9 })).partTime).toEqual(d(0));
  });
  it("i MOG che bastano coprono tutto, e uno in meno no", () => {
    const m = mossa({ fissi: -3 }), v = mogCheBastano(p(), 0, m), con = (x: number) => simula(p(), 0, { ...m, mog: { piu: 0, mesi: { 0: x } } }).senza;
    expect(con(v[0])).toBe(0); expect(con(v[0] - 1)).toBeGreaterThan(0);
  });
  it("la settimana mostra il giorno messo peggio", () => { expect(settimane(simula(p(), 0, NESSUNA_MOSSA).giorni)).toMatchObject([{ lunedi: "2027-01-04", g: { data: "2027-01-05" } }]); });
  it("la frase: sì o no davanti, e il costo contro il piano", () => {
    expect(fraseSimulatore({ senza: 0, giorniScoperti: 0, peggiore: 0, costo: 1000, piano: 1000 }, 2027)).toBe("Sì, bastano: ogni giorno del 2027 c'è chi guida. Le persone costano 1.000 € nell'anno, come nel piano.");
    expect(fraseSimulatore({ senza: 1, giorniScoperti: 1, peggiore: 1, costo: 900, piano: 1000 }, 2027)).toBe("No, non bastano: in un giorno manca qualcuno e resta senza autista una rotta. Nel giorno peggiore manca un autista. Le persone costano 900 € nell'anno, 100 € in meno del piano.");
  });
  it("si legge dai titoli delle colonne; senza i fogli interni è null, non zero", () => {
    const mesi = (t: string): Fogli[string] => [[t], ...["Autisti G1 a libro paga", "Assenti, su 100", "Part-time 60%, persone", "MOG, persone nel giorno più pieno", "Dipendenti: autisti", "Part-time 60%", "MOG"].map((v, i) => [v, ...d(i + 1)])];
    const f: Fogli = { "DOMANDA 2027": [["Giorno", "Giorno della settimana", "Mese", "Rotte che servono", "Rotte fatte", "Rotte che servono 2028", "Rotte fatte 2028"], [46391, 1, 1, 7, 6, 9, 8]], "PIANO 2027": [["Costo di una giornata di part-time o di MOG", 10], ["MOG: giornate pagate al mese, anche se non lavorano", 3], ...mesi("5 — Il 2027 mese per mese"), ...mesi("6 — Il 2028 mese per mese")], "CALCOLI E FONTI": [["Quanto costa un autista al mese", 100], ["Motricisti, sempre 2", 2]] };
    expect(leggiPersone(f)).toMatchObject({ giorni: [{ data: "2027-01-04", rotte: [6, 8], chieste: [7, 9] }], motricisti: 2, minimoMog: 3, oggi: null, anni: [{ mog: d(4), costoMog: d(7) }, { costoPartTime: d(6) }] });
    expect(leggiPersone({ ...f, "CALCOLI E FONTI": [] })).toBeNull(); expect(leggiPersone({})).toBeNull();
  });
  it("una prova salvata torna uguale; dati rovinati non passano", () => {
    const m: Mosse = { ...mossa({ fissi: -3 }), mog: { piu: 1, mesi: { 0: 5, 11: 0 } } }, r = mosseDa(JSON.parse(JSON.stringify(m)))!;
    expect(stesseMosse(r, m)).toBe(true); expect(simula(p(), 0, r).costo).toBe(simula(p(), 0, m).costo);
    expect(stesseMosse(m, mossa({ fissi: -3 }))).toBe(false);
    const con = (g: unknown) => mosseDa({ ...mossa({}), mog: g });
    for (const g of [null, { piu: "3", mesi: {} }, { piu: 151, mesi: {} }, { piu: 1.5, mesi: {} }, { piu: 0, mesi: { 12: 1 } }, { piu: 0, mesi: { 0: -1 } }, { piu: 0, mesi: { 0: 301 } }, { piu: 0, mesi: [1] }]) expect(con(g), JSON.stringify(g)).toBeNull();
    expect(mosseDa(null)).toBeNull(); expect(esitoDa({ senza: 1 })).toBeNull();
  });
  it("si vede se con l'offerta di adesso il risultato è cambiato", () => {
    const e = esitoDi(simula(p(), 0, NESSUNA_MOSSA));
    expect(esitoCambiato(e, { ...e })).toBe(false); expect(esitoCambiato(e, { ...e, senza: e.senza + 1 })).toBe(true); expect(esitoCambiato(e, { ...e, costo: e.costo + 100 })).toBe(true);
  });
  it("nomi e mosse in parole", () => {
    expect(erroreNomeProva("")).toBeTruthy(); expect(erroreNomeProva("a".repeat(61))).toBeTruthy(); expect(erroreNomeProva("Prova")).toBeNull();
    expect(stessoNomeProva(" Dieci  in meno", "dieci in MENO")).toBe(true);
    expect(mosseInParole(NESSUNA_MOSSA)).toBe("come nel piano");
    expect(mosseInParole({ ...mossa({ fissi: -10, partTime: 2 }), mog: { piu: 0, mesi: { 3: 1 } } })).toBe("−10 fissi, +2 part-time, MOG scritti a mano in un mese");
  });
});
