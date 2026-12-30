import { describe, expect, it } from "vitest";
import { colonneGiri, giornoDi, lettoreGiri, panDi, stationDelFoglio, telepassDi } from "@/domain/carburante/giornale";
import { casiTessere, conConsumo, daAvviso, eForte, kmPerLitro, segnaliInParole, type RifornimentoSegnato } from "@/domain/carburante/tessere";
import { fraseGiri } from "@/app/(app)/carburante-telepass/tessere/sintesi";

// Tutto inventato: targhe, tessere, autisti.
const TESTA = ["Data", "TRANSPORTER_ID", "NOME DRIVER", "TARGA MEZZO", "PIN", "Partenza", "Arrivo", "KM", "PAN CARD", "NUMERO TELEPASS", "Telepass"];
const PAN = "7000000000000000011";
const riga = (data: unknown, targa: unknown, da: unknown, a: unknown, pan: unknown, tp: unknown = "1234567890") => [data, "A1B2C3", "Mario Rossi", targa, "4321", da, a, 0, pan, 7, tp];
const leggi = (righe: unknown[][], dal = "2026-12-01") => { const l = lettoreGiri(dal); for (const r of [["titolo"], TESTA, ...righe]) l.riga(r as never); return l.fine()!; };

describe("lettore dei fogli dei giri", () => {
  it("legge solo le colonne che servono: il nome dell'autista e il PIN non escono mai", () => {
    const e = leggi([riga(46357, "ab 123 cd", 1000, 1100, PAN)]);
    expect(e.giri).toEqual([{ giorno: "2026-12-01", targa: "AB123CD", kmDa: 1000, kmA: 1100, pan: PAN, telepass: "1234567890", autista: "A1B2C3" }]);
    expect(JSON.stringify(e)).not.toMatch(/Rossi|4321/);
    expect(colonneGiri(TESTA)).not.toHaveProperty("pin");
  });
  it("il giorno: seriale di Excel, data italiana, data ISO; prima del giorno d'inizio la riga non si tiene", () => {
    expect([giornoDi(46357), giornoDi(46357.6), giornoDi("29/12/2026"), giornoDi("2026-12-29T00:00:00"), giornoDi("ieri"), giornoDi(12)]).toEqual(["2026-12-01", "2026-12-01", "2026-12-29", "2026-12-29", null, null]);
    expect(leggi([riga("30/11/2026", "AB123CD", 1, 2, PAN), riga("02/12/2026", "AB123CD", 1, 2, PAN)]).giri.map((g) => g.giorno)).toEqual(["2026-12-02"]);
  });
  it("una tessera scritta come numero ha perso le ultime cifre: non si usa e si conta", () => {
    expect(panDi(7.0e18)).toEqual({ pan: "", rovinato: true });
    expect(panDi(" 7000 0000 0000 0000 011 ")).toEqual({ pan: PAN, rovinato: false });
    expect(panDi("AMZ123").pan).toBe("");
    const e = leggi([riga("02/12/2026", "AB123CD", 10, 90, 7.0e18), riga("02/12/2026", "AB124CD", 10, 90, null), riga("02/12/2026", "AB125CD", 90, 10, PAN)]);
    expect([e.giri.length, e.panRovinati, e.senzaPan, e.senzaKm]).toEqual([3, 1, 1, 1]);
  });
  it("il Telepass è il numero dell'apparecchio: sigle e conteggi non lo sono", () => {
    expect(["1234567890", 123456789, "NT", "NON ASSEGNATO", 7, "SI", null].map(telepassDi)).toEqual(["1234567890", "123456789", "", "", "", "", ""]);
    expect(leggi([riga("02/12/2026", "AB123CD", 1, 2, PAN, "NT")]).giri[0].telepass).toBe("");
  });
  it("una riga senza una targa vera non è un giro; un foglio senza le colonne non si legge", () => {
    const e = leggi([riga("02/12/2026", "NON USCITA", 1, 2, PAN), riga("02/12/2026", "", null, null, null)]);
    expect([e.giri.length, e.senzaTarga]).toEqual([0, 1]);
    const l = lettoreGiri(); l.riga(["Data", "Targa"]); l.riga([46357, "AB123CD"]);
    expect(l.fine()).toBeNull();
  });
  it("la station la dicono le tessere: servono 20 tessere conosciute e 6 su 10 della stessa station", () => {
    const carte = Array.from({ length: 30 }, (_, i) => ({ pan: `70000000000000000${String(i).padStart(2, "0")}`, ds: i < 20 ? "DLO2" : "DER1" }));
    expect(stationDelFoglio(carte.map((c) => c.pan), carte)).toEqual({ station: "DLO2", conosciute: 30, sue: 20 });
    expect(stationDelFoglio(carte.slice(10).map((c) => c.pan), carte).station).toBeNull(); // metà e metà
    expect(stationDelFoglio(carte.slice(0, 10).map((c) => c.pan), carte).station).toBeNull(); // troppo poche
  });
});

const r = (giorno: string, x: Partial<RifornimentoSegnato> = {}): RifornimentoSegnato => ({ carta: "AMZ001", station: "DLO2", giorno, ora: "10:00:00", litri: 30, importo: 60, citta: "PAESE", indirizzo: null, km: null, ferma: false, notte: false, nuovo: false, solito: null, ...x });
describe("i segnali con i fogli dei giri: pochi e ripetuti", () => {
  it("una tessera non uscita in un giorno solo è rumore: non fa un caso", () => {
    expect(casiTessere([r("2026-12-05", { fuori: true }), r("2026-12-09")])).toEqual([]);
  });
  it("in due giorni è un segnale debole, in cinque è un caso; due rifornimenti nello stesso giorno contano un giorno", () => {
    const due = casiTessere([r("2026-12-05", { fuori: true }), r("2026-12-05", { fuori: true, ora: "18:00:00" }), r("2026-12-09", { fuori: true })])[0];
    expect([due.debole, due.segnali, segnaliInParole(due)]).toEqual([true, ["FUORI"], "2 giorni in cui la tessera non è uscita ma ha fatto gasolio"]);
    const giorni = ["05", "09", "12", "15", "19"].map((g) => r(`2026-12-${g}`, { fuori: true }));
    expect(casiTessere(giorni.slice(0, 4))[0].debole).toBe(true);
    const cinque = casiTessere(giorni)[0];
    expect([cinque.debole, eForte(cinque), daAvviso(cinque)]).toEqual([false, false, false]);
  });
  it("se anche il suo furgone beve troppo, una tessera con un segnale debole diventa da guardare per prima; senza altri segnali non nasce un caso", () => {
    const f = [{ station: "DLO2", targa: "AB123CD", mese: "2026-12", litri: 800, provati: 500, km: 1900, giorni: 19, tessere: [{ carta: "AMZ001", pan: null }, { carta: "AMZ009", pan: null }] }];
    const [c] = conConsumo(casiTessere([r("2026-12-05", { fuori: true }), r("2026-12-09", { fuori: true })]), f);
    expect([c.debole, eForte(c), daAvviso(c), c.segnali, segnaliInParole(c)]).toEqual([false, true, true, ["FUORI", "CONSUMO"], "2 giorni in cui la tessera non è uscita ma ha fatto gasolio, il suo furgone ha fatto 2,4 km con un litro"]);
    expect(conConsumo(casiTessere([r("2026-12-05")]), f)).toEqual([]);
    expect(conConsumo(casiTessere([r("2026-11-05", { notte: true })]), f)[0].segnali).toEqual(["NOTTE"]); // altro mese
  });
  it("un segnale nuovo da solo non manda avvisi; con uno di prima sì, e la chiave resta quella di prima", () => {
    const prima = casiTessere([r("2026-12-05", { notte: true })])[0];
    const dopo = casiTessere([r("2026-12-05", { notte: true }), r("2026-12-20", { fuori: true }), r("2026-12-21", { fuori: true }), r("2026-12-22", { serbatoio: true })])[0];
    expect(dopo.chiave).toBe(prima.chiave);
    expect([daAvviso(dopo), eForte(dopo), dopo.debole, dopo.segnali]).toEqual([true, true, false, ["FUORI", "SERBATOIO", "NOTTE"]]);
    expect(daAvviso(casiTessere([r("2026-12-22", { serbatoio: true }), r("2026-12-23", { serbatoio: true })])[0])).toBe(false);
  });
  it("più di un serbatoio una volta sola è debole, due volte no; dopo il blocco è sempre da guardare per prima", () => {
    expect(casiTessere([r("2026-12-22", { serbatoio: true })])[0].debole).toBe(true);
    expect(casiTessere([r("2026-12-22", { serbatoio: true }), r("2026-12-23", { serbatoio: true })])[0].debole).toBe(false);
    const b = casiTessere([r("2026-12-30", { bloccata: true })])[0];
    expect([b.debole, eForte(b), segnaliInParole(b)]).toEqual([false, true, "una volta dopo il blocco della carta"]);
  });
  it("km con un litro di un furgone; senza litri non si calcola", () => {
    expect([kmPerLitro({ km: 1921, litri: 817 }), kmPerLitro({ km: 10, litri: 0 })]).toEqual([2.4, null]);
  });
  it("fin dove arrivano i fogli: una station che manca non è «nessun caso»", () => {
    const tutte = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"].map((station) => ({ station, finoAl: "2026-12-29" }));
    expect(fraseGiri(tutte)).toBe("Fogli dei giri: arrivano al 29/12 per tutte le station Amazon.");
    expect(fraseGiri([{ station: "DLO2", finoAl: "2026-12-29" }, { station: "DER1", finoAl: "2026-12-20" }])).toBe("Fogli dei giri: DLO2 al 29/12, DER1 al 20/12. Mancano DER2, DLO4, DLO5, DLZ2, DVN1: lì non so dire se una tessera è uscita.");
    expect(fraseGiri([])).toContain("nessuno nel sito");
  });
});
