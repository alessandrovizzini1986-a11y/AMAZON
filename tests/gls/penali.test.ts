import { describe, expect, it } from "vitest";
import { cosaDice, dovutoExpress12, famigliaPenale, finestra, attesoInTutto, nonTornano, numeriDaNota, pezzi, stimaPenali, tondo, tracciaDi, type Sanzione, type Traccia } from "@/domain/gls/penali";
import { fraseAttese, fraseContestare, fraseGrandi, risposta } from "@/app/(app)/costi/gls/mandati/sintesi";

// numeri e sigle inventati
const s = (data: string, causale: string, totale: number, note = "", quantita = 1): Sanzione => ({ data, causale, totale, note, quantita });
const t = (x: Partial<Traccia>): Traccia => ({ chiave: "AA 100000001", tipo: "CONSEGNA", giorno: "2031-03-04", pda: 300, zona: null, fatto: true, motivo: null, ora: 760, ultimo: "2031-03-04", ultimoFatto: true, ultimaOra: 760, volte: 1, ...x });

describe("penali di GLS", () => {
  it("legge i numeri dalla nota, anche due, e non quelli tagliati", () => {
    expect(numeriDaNota("sped TC 100000001 e V7 100000002")).toEqual([{ chiave: "TC 100000001", tipo: "CONSEGNA" }, { chiave: "V7 100000002", tipo: "CONSEGNA" }]);
    expect(numeriDaNota("nap incompleto ritiro bs 9000000001")).toEqual([{ chiave: "BS 9000000001", tipo: "RITIRO" }]);
    expect(numeriDaNota("e-rod 1 non effettuato sped M6 100000003 e R4 1000")).toHaveLength(1);
    expect(["ritiro BR9000000002", "sped LVv100000004", "sped VT 10000005 e CZ 100000006"].flatMap((x) => numeriDaNota(x).map((y) => y.chiave))).toEqual(["BR 9000000002", "LV 100000004", "VT 10000005", "CZ 100000006"]); // attaccati, e a otto cifre
    expect(numeriDaNota("document return non effettuato per la sped AA 10000")).toEqual([]); expect(numeriDaNota(`${"x".repeat(38)} AA 10000000`)).toEqual([]); // finisce sul taglio: può essere a metà
    expect(numeriDaNota("mancato target resa Agosto 2026")).toEqual([]);
  });
  it("mette ogni causale nella sua famiglia", () => {
    expect(["RESA MANCATA", "BACKLOG POST LUNEDI'", "EXPRESS 12 NON EFFETTUATO", "entro le 12 non effettuato", "EXCHANGE NON EFFETTUATO", "ROD NON ESEGUITO", "NAP SENZA FIRMA", "Ritiro non Fatto", "FURTO IN DISTRIBUZIONE"].map(famigliaPenale))
      .toEqual(["mese", "mese", "orario", "orario", "reso", "documento", "nap", "ritiro", "altro"]);
  });
  it("una riga da due penali diventa due pezzi, e la somma resta quella del mandato", () => {
    const p = pezzi([s("2031-05-02", "EXPRESS 12 NON EFFETTUATO", -60, "sped AA 100000001 e BB 100000002", 2)], new Map([["AA 100000001", t({})]]));
    expect(p.map((x) => x.euro)).toEqual([30, 30]);
    expect(p[0].mese).toBe("2031-03"); // dalla stampa
    expect(p[1].mese).toBe("2031-03"); // non trovata: due mesi prima del mandato
    expect(cosaDice(p[1])).toContain("ancora cercata");
    expect(cosaDice(pezzi([s("2031-05-02", "NAP", -25, "ritiro AA 9000000009")], new Map([["AA 9000000009", null]]))[0])).toContain("Non la trovo");
  });
  it("vale solo la finestra del mandato: i numeri si ripetono", () => {
    expect(finestra("2031-02-01")).toEqual({ dal: "2030-11-01", al: "2031-02-31" });
    expect(tracciaDi("X", "RITIRO", [])).toBeNull();
  });
  it("Express 12: entro 5 minuti niente, fino a 30 sono 15 €, poi 30 €", () => {
    expect([700, 725, 726, 750, 751].map((ora) => dovutoExpress12({ fatto: true, ora }))).toEqual([0, 0, 15, 15, 30]);
    expect(dovutoExpress12({ fatto: false, ora: 700 })).toBe(30); expect(dovutoExpress12({ fatto: true, ora: null })).toBeNull();
    const p = (ora: number, euro: number) => pezzi([s("2031-05-02", "EXPRESS 12 NON EFFETTUATO", -euro, "sped AA 100000001")], new Map([["AA 100000001", t({ ora })]]))[0];
    expect(nonTornano([p(728, 30)])).toMatchObject([{ perche: "Consegnata alle 12:08, con 8 minuti di ritardo: per la regola di GLS sono 15 €, ne ha messi 30.", diff: 15, entro: "2031-06-30" }]);
    expect(nonTornano([p(728, 15), p(800, 30)].map((x, i) => ({ ...x, mandato: `2031-0${i + 5}` })))).toEqual([]);
  });
  it("ritiro multato come non fatto ma fatto al primo passaggio: non torna; fatto il giorno dopo: può essere giusta", () => {
    const r = t({ chiave: "AA 9000000001", tipo: "RITIRO", ora: 841, ultimaOra: 841 }), san = [s("2031-03-01", "Ritiro non Fatto", -100, "ritiro AA 9000000001")], x = (y: Traccia) => nonTornano(pezzi(san, new Map([[r.chiave, y]])));
    expect(x(r)).toMatchObject([{ perche: "Nel file dei ritiri risulta fatto il 04/03 alle 14:01.", diff: 100, entro: "2031-04-30" }]);
    expect(x({ ...r, fatto: false, ultimo: "2031-03-05" })).toEqual([]); expect(x({ ...r, fatto: false, ultimoFatto: false })).toEqual([]);
  });
  it("due volte lo stesso numero, e un reso su una spedizione mai consegnata", () => {
    const san = [1, 2].map(() => s("2031-03-01", "Ritiro non Fatto", -100, "ritiro AA 9000000001"));
    expect(nonTornano(pezzi(san, new Map()))).toHaveLength(1);
    const r = t({ fatto: false, ultimoFatto: false, ultimo: "2031-03-05" });
    expect(nonTornano(pezzi([s("2031-03-01", "EXCHANGE NON EFFETTUATO", -100, "sped AA 100000001")], new Map([[r.chiave, r]])))[0].perche).toContain("mai consegnata: ultimo tentativo il 05/03");
  });
  it("si dice quanto è ancora in tempo e quanto no", () => {
    const x = (entro: string, diff: number) => ({ entro, diff }) as never;
    expect(fraseContestare([x("2031-06-30", 15), x("2031-04-30", 100), x("2031-04-30", 100)], "2031-06-10")).toBe("Ancora in tempo per contestare: 15 €, entro il 30/06. Per altre 2 (200 €) i 30 giorni sono passati.");
    expect(fraseContestare([x("2031-04-30", 100)], "2031-06-10")).toBe("Per contestarle è tardi: i 30 giorni sono passati. Valevano 100 €.");
    expect(fraseGrandi([], 10, [])).toBeNull(); expect(fraseGrandi([{ euro: 7000, mandato: "2031-02" }], 900, ["2031-01", "2031-02"])).toContain("sono costate 7.000 € in una volta, contro i 900 € di tutte le altre.");
  });
  it("la stima: media dei mesi arrivati per intero, il resto si aspetta; senza abbastanza mesi non si dice", () => {
    const mesi = ["01", "02", "03", "04", "05", "06", "07", "08"].map((m) => `2031-${m}`), gg = new Map(mesi.map((m) => [m, 20]));
    // 200 € al mese di consegne a orario, scritte due mesi dopo; il mandato di luglio è l'ultimo intero
    const san = mesi.slice(0, 5).map((_, i) => s(`2031-0${i + 3}-01`, "EXPRESS 12 NON EFFETTUATO", -200)), x = stimaPenali(pezzi([...san, s("2031-05-01", "RESA MANCATA", -9000)], new Map()), gg, "2031-07")!;
    expect(x.alGiorno).toBeCloseTo(10); expect(x.errore).toBeCloseTo(0); expect([x.dal, x.al, x.min, x.max]).toEqual(["2031-01", "2031-05", 200, 200]);
    expect(x.mesi.map((m) => Math.round(m.attese))).toEqual([0, 0, 0, 0, 0, 200, 200, 200]); // la resa mancata è fuori dal conto
    expect(attesoInTutto(x)).toBe(600);
    // i mandati di ogni giorno arrivano a settembre, ma senza penali: niente si dà per arrivato
    expect(stimaPenali(pezzi(san, new Map()), new Map([...gg, ["2031-09", 20]]), "2031-07")!.mesi.at(-1)!.attese).toBeCloseTo(200);
    expect(stimaPenali([], new Map([["2031-01", 20]]), "2031-01")).toBeNull();
    expect(risposta(null).grande).toBe("Non lo so ancora"); expect(risposta(x).grande).toBe("Circa 10 € al giorno");
    expect(fraseAttese(x)).toContain("circa 600 €: 200 € di giugno, 200 € di luglio e 200 € di agosto.");
  });
  it("una stima non si scrive al centesimo", () => { expect([40.9, 614, 1281].map(tondo)).toEqual([41, 610, 1300]); });
});
