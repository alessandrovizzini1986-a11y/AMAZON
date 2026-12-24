import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PEZZI_PANORAMICA, PEZZI_PERSONE, bastano, fotoCompleta, fotoDel, inParole, nonSo, pezziCheServono, rotteSettimana, settimanaInVista, sommaIntera, tagliateSettimana, type Foto } from "@/domain/inizio";
import { LETTURE } from "@/domain/cruscotto";
import type { GiornoStorico } from "@/domain/forecast/previsioneRotte";

// dati inventati: due station, una settimana Amazon (domenica 13 → sabato 19 dicembre 2026)
const g = (ds: string, data: string, rotte: number | null, uso: number | null = null, fonte: GiornoStorico["fonte"] = "fattura"): GiornoStorico => ({ ds, data, rotte, fonte: rotte === null ? null : fonte, uso, settimana: uso, prima: uso });
const storico: GiornoStorico[] = [
  // questa settimana, fino a mercoledì 16
  g("AAA1", "2026-12-13", 10, 12), g("AAA1", "2026-12-14", 100, 104), g("AAA1", "2026-12-15", 98, 100), g("AAA1", "2026-12-16", 95, 100),
  g("BBB2", "2026-12-14", 50, 50), g("BBB2", "2026-12-15", 52, 50), g("BBB2", "2026-12-16", 30, 20, "oggi"),
  // la settimana prima
  g("AAA1", "2026-12-06", 12), g("AAA1", "2026-12-07", 110), g("AAA1", "2026-12-08", 100), g("AAA1", "2026-12-09", 100),
  g("BBB2", "2026-12-07", 48), g("BBB2", "2026-12-08", 50),
  // un anno prima (364 giorni): BBB2 non c'era ancora
  g("AAA1", "2025-12-14", 8), g("AAA1", "2025-12-15", 90), g("AAA1", "2025-12-16", 90), g("AAA1", "2025-12-17", 92),
];

describe("in breve: la settimana da mostrare", () => {
  it("quella in corso se ha già un giorno chiuso, altrimenti quella appena finita", () => {
    expect(settimanaInVista(storico, "2026-12-17")).toEqual({ domenica: "2026-12-13", inCorso: true });
    // la domenica mattina la settimana nuova non ha ancora niente: si guarda quella chiusa
    expect(settimanaInVista(storico, "2026-12-20")).toEqual({ domenica: "2026-12-13", inCorso: false });
    // le rotte provvisorie di oggi non bastano a far partire la settimana
    expect(settimanaInVista([g("AAA1", "2026-12-20", 5, 6, "oggi"), ...storico], "2026-12-20").inCorso).toBe(false);
  });
});

describe("in breve: rotte, mele con mele", () => {
  const r = rotteSettimana(storico, "2026-12-13", "2026-12-17", ["AAA1", "BBB2"]);
  const a = r.perDs[0], b = r.perDs[1];
  it("conta solo i giorni chiusi con le rotte; quelle di oggi restano fuori", () => {
    expect(a.giorni).toHaveLength(4); expect(a.rotte).toBe(303);
    expect(b.giorni).toEqual(["2026-12-14", "2026-12-15"]); expect(b.rotte).toBe(102);
    expect(r.finoAl).toBe("2026-12-16");
  });
  it("contro il forecast, sugli stessi giorni", () => {
    expect(a.forecast).toMatchObject({ adesso: 303, allora: 316, differenza: -13, coppie: 4 });
    expect(a.forecast.pct).toBeCloseTo(-4.11, 1);
    expect(b.forecast).toMatchObject({ adesso: 102, allora: 100, differenza: 2 });
  });
  it("contro la settimana prima e un anno prima, solo dove ci sono tutti e due i dati", () => {
    expect(a.settimanaPrima).toMatchObject({ adesso: 303, allora: 322, differenza: -19, coppie: 4, attese: 4 });
    expect(a.annoPrima).toMatchObject({ adesso: 303, allora: 280, differenza: 23 });
    // una station che un anno fa non c'era: il confronto manca, non è «+100%»
    expect(b.annoPrima).toMatchObject({ adesso: null, allora: null, pct: null, coppie: 0, attese: 2 });
  });
  it("settimana non finita: si confronta fino allo stesso giorno, non con tutta la settimana di allora", () => {
    // la settimana prima e un anno prima hanno anche il giovedì, il venerdì e il sabato: non devono entrare
    const pieno = [...storico, g("AAA1", "2026-12-10", 500), g("AAA1", "2026-12-11", 500), g("AAA1", "2026-12-12", 500), g("AAA1", "2025-12-18", 700), g("AAA1", "2025-12-19", 700)];
    const x = rotteSettimana(pieno, "2026-12-13", "2026-12-17", ["AAA1"]).perDs[0];
    expect(x.settimanaPrima).toMatchObject({ adesso: 303, allora: 322, coppie: 4 });
    expect(x.annoPrima).toMatchObject({ adesso: 303, allora: 280, coppie: 4 });
    // e le rotte annullate si sommano fino allo stesso giorno
    const t = new Map<string, number | null>([["AAA1|2026-12-06", 1], ["AAA1|2026-12-09", 2], ["AAA1|2026-12-11", 50]]);
    expect(tagliateSettimana(t, "2026-12-06", "AAA1", "2026-12-09").tagliate).toBe(3);
  });
  it("prova del nove: il totale è la somma delle station, e un anno fa conta solo le station che c'erano", () => {
    expect(r.totale.rotte).toBe(a.rotte + b.rotte);
    expect(r.totale.forecast).toMatchObject({ adesso: 405, allora: 416, differenza: -11 });
    expect(r.totale.settimanaPrima).toMatchObject({ adesso: 405, allora: 420 });
    expect(r.totale.annoPrima).toMatchObject({ adesso: 303, allora: 280, coppie: 4, attese: 6 });
  });
});

describe("in breve: tagli, foto e «bastano?»", () => {
  it("le rotte tagliate si sommano solo nei giorni che hanno il dato: senza dato manca, non è zero", () => {
    const t = new Map<string, number | null>([["AAA1|2026-12-13", 0], ["AAA1|2026-12-14", 3], ["AAA1|2026-12-15", null], ["AAA1|2026-12-17", 9]]);
    expect(tagliateSettimana(t, "2026-12-13", "AAA1", "2026-12-16")).toEqual({ tagliate: 3, giorni: 2 });
    expect(tagliateSettimana(t, "2026-12-13", "BBB2", "2026-12-16")).toEqual({ tagliate: null, giorni: 0 });
  });
  it("la foto di un giorno, o la più vicina nei tre giorni prima; mai una dopo", () => {
    const f = (giorno: string, attivi: number): Foto => ({ giorno, ds: "AAA1", attivi, officina: 0, sostitutivi: 0, disponibili: attivi, sic: 1, std: 1 });
    const foto = [f("2026-12-10", 90), f("2026-12-12", 91), f("2026-12-14", 95)];
    expect(fotoDel(foto, "AAA1", "2026-12-13")?.attivi).toBe(91);
    expect(fotoDel(foto, "AAA1", "2026-12-14")?.attivi).toBe(95);
    expect(fotoDel(foto, "AAA1", "2026-12-20")).toBeNull();
    expect(fotoDel(foto, "BBB2", "2026-12-13")).toBeNull();
  });
  it("bastano o mancano; se un numero manca non si risponde", () => {
    expect(bastano(100, 96)).toEqual({ stato: "bastano", differenza: 4 });
    expect(bastano(90, 96)).toEqual({ stato: "mancano", differenza: -6 });
    expect(bastano(90, null)).toEqual({ stato: "non-so", differenza: null });
    expect(sommaIntera([1, 2, null])).toBeNull(); expect(sommaIntera([1, 2])).toBe(3); expect(sommaIntera([])).toBeNull();
    expect(inParole(12)).toBe("12 in più"); expect(inParole(-3)).toBe("3 in meno"); expect(inParole(0)).toBe("uguale"); expect(inParole(null)).toBeNull();
  });
});

describe("in breve: cosa si avvisa e quando si scatta la foto", () => {
  it("un pezzo della panoramica che la pagina non usa non si nomina", () => {
    expect(pezziCheServono(["scorecard di Amazon", "conto economico", "ROL ed ex festività"])).toEqual([]);
    expect(pezziCheServono(["scorecard di Amazon", "persone che servono per le rotte", "contratti dei somministrati"])).toEqual(["persone che servono per le rotte", "contratti dei somministrati"]);
    // i nomi sono quelli che usa davvero la panoramica: se là cambiano, l'avviso sparirebbe in silenzio
    // (o il Cruscotto, le cui letture non riuscite la panoramica aggiunge alle sue)
    const t = readFileSync("src/lib/panoramica.ts", "utf8"), delCruscotto: string[] = Object.values(LETTURE);
    for (const x of PEZZI_PANORAMICA) expect(t.includes(`"${x}"`) || delCruscotto.includes(x), x).toBe(true);
    expect(t).toContain("falliti.push(...c.falliti");
    // chi non vede la scheda delle persone legge comunque che i furgoni non si contano
    expect(PEZZI_PANORAMICA).toContain(LETTURE.furgoni); expect(PEZZI_PERSONE).not.toContain(LETTURE.furgoni); expect(PEZZI_PERSONE).toContain(LETTURE.organico);
    const i = readFileSync("src/lib/inizio.ts", "utf8");
    expect(i).toContain(`prova("${PEZZI_PERSONE.at(-1)}"`);
    expect(i).not.toMatch(/pan\.falliti\.length/);
  });
  it("«Non so dirlo» dice la causa vera: non li conto, non leggo quanti ne servono, oppure le rotte previste mancano", () => {
    // organico o somministrati non letti: mancano le persone, non le rotte previste
    for (const x of [LETTURE.organico, LETTURE.std]) expect(nonSo("le persone", null, [x, "persone che servono per le rotte"])).toBe("Non so dirlo: adesso non riesco a contare le persone.");
    expect(nonSo("i furgoni", null, [LETTURE.furgoni])).toBe("Non so dirlo: adesso non riesco a contare i furgoni.");
    // le persone si contano, il conto di quante ne servono no
    expect(nonSo("le persone", 210, ["persone che servono per le rotte"])).toBe("Non so dirlo: adesso non riesco a leggere quante ne servono.");
    expect(nonSo("i furgoni", 90, [LETTURE.forecast])).toBe("Non so dirlo: adesso non riesco a leggere quanti ne servono.");
    // letto tutto: le rotte previste non ci sono davvero (una lettura delle persone non c'entra con i furgoni)
    expect(nonSo("le persone", 210, [])).toMatch(/mi mancano le rotte previste/); expect(nonSo("i furgoni", 90, [LETTURE.organico])).toMatch(/mi mancano le rotte previste/);
    const pagina = readFileSync("src/app/(app)/inizio/page.tsx", "utf8");
    expect(pagina).toContain('nonSo("le persone", p.inForza, d.falliti)'); expect(pagina).toContain('nonSo("i furgoni", f.disponibili, d.falliti)');
  });
  const f = (ds: string, x: Partial<Foto> = {}): Foto => ({ giorno: "2026-12-24", ds, attivi: 50, officina: 2, sostitutivi: 1, disponibili: 51, sic: 40, std: 30, ...x });
  const due = ["AAA1", "BBB2"], file = { organico: "2026-12", std: "2026-12-20" };
  it("si scatta quando ogni station ha furgoni e persone", () => {
    expect(fotoCompleta([f("AAA1"), f("BBB2")], due, file)).toBe(true);
    // una station con soli dipendenti è una station vera
    expect(fotoCompleta([f("AAA1"), f("BBB2", { std: 0 })], due, file)).toBe(true);
  });
  it("le righe ci sono sempre: una station a zero vuol dire che non si è letto, e la foto non si fa", () => {
    expect(fotoCompleta([f("AAA1"), f("BBB2", { attivi: 0 })], due, file)).toBe(false);
    expect(fotoCompleta([f("AAA1"), f("BBB2", { sic: 0, std: 0 })], due, file)).toBe(false);
    expect(fotoCompleta([f("AAA1")], due, file)).toBe(false);
    expect(fotoCompleta([], [], file)).toBe(false);
  });
  it("senza il file dell'organico o quello dei somministrati la foto non si fa, e nemmeno con un gruppo a zero ovunque", () => {
    expect(fotoCompleta([f("AAA1"), f("BBB2")], due, { ...file, organico: null })).toBe(false);
    expect(fotoCompleta([f("AAA1"), f("BBB2")], due, { ...file, std: null })).toBe(false);
    expect(fotoCompleta([f("AAA1", { sic: 0 }), f("BBB2", { sic: 0 })], due, file)).toBe(false);
  });
});
