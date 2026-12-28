import { readFileSync } from "node:fs";
import { settimanaInFattura, type GiornoStorico } from "@/domain/forecast/previsioneRotte";
import { describe, expect, it } from "vitest";
import { confrontabile, daRileggere, euroPer, furgoniInsieme, furgoniRiunione, ilGiorno, penaliPerMese, proposte, scarto, testeDs, testeInsieme, type Decisione, type TesteSettimana } from "@/domain/riunione";
import { differenza, euroVoce, fraseFurgoni, fraseGiornata, fraseGls, frasePenali, frasePersone, frasiAmazon, inTesto, riga } from "@/app/(app)/riunione/sintesi";
import type { MeseAvanti, PeriodoAmazon, PeriodoGls } from "@/lib/riunione";
import { baseAnnoPrima, provaAnnoPrima } from "@/domain/forecast/rotteMese";
import { chiMancaBase, fraseMese } from "@/app/(app)/fatture-amazon/forecast/sintesiRotte";

const p = (x: Partial<Omit<PeriodoAmazon, "rotte" | "massime" | "euro">> & { rotte?: Partial<PeriodoAmazon["rotte"]>; massime?: Partial<PeriodoAmazon["massime"]>; euro?: Partial<PeriodoAmazon["euro"]> } = {}): PeriodoAmazon => ({
  chiave: "2031-03-09", dal: "2031-03-09", al: "2031-03-15", stato: "finita", senza: [], giorniSenza: 0, tipi: null, ...x,
  rotte: { ora: 100, previste: 110, prima: 90, annoFa: 80, fatte: null, da: null, a: null, errore: null, dalloStorico: false, ...x.rotte },
  massime: { ora: 20, previste: 22, prima: 18, annoFa: 20, giorno: null, vere: true, ...x.massime }, euro: { ora: 31_000, previste: null, prima: 28_000, annoFa: 25_000, inFattura: 31_000, tipo: "fattura", ...x.euro },
});
const testo = (x: PeriodoAmazon, posto: number) => frasiAmazon(x, posto).map(inTesto).join(" ");

describe("le frasi da leggere in riunione", () => {
  it("la settimana finita: rotte, furgoni ed euro, sempre con lo stesso ordine dei confronti", () => {
    expect(testo(p(), -1)).toBe("La settimana scorsa abbiamo fatto 100 rotte: 10 in meno del previsto e 20 in più di un anno fa. Nel giorno più pieno servivano 20 furgoni: come un anno fa. Abbiamo fatturato 31 mila euro: 6 mila in più di un anno fa.");
  });
  it("in corso e prevista: si capisce che è una stima, con la forchetta", () => {
    expect(testo(p({ stato: "in corso", rotte: { fatte: 60 }, euro: { tipo: "previsto" } }), 0)).toContain("Questa settimana chiude a circa 100 rotte, 60 già fatte");
    expect(testo(p({ stato: "prevista", rotte: { da: 95, a: 104 }, euro: { tipo: "previsto" } }), 1)).toContain("La settimana prossima ci aspettiamo 100 rotte, tra 95 e 104");
  });
  it("se manca una station lo dice e non confronta: mai una risposta sicura su un pezzo solo", () => {
    const t = testo(p({ senza: ["DLO2", "DVN1"] }), -1);
    expect(t).toContain("mancano ancora quelle di DLO2 e DVN1"); expect(t).not.toMatch(/in più|in meno|euro/);
    expect(inTesto(riga(p({ senza: ["DLO2"] })))).toBe("mancano DLO2");
  });
  it("un confronto che manca sparisce, non diventa zero", () => {
    expect(testo(p({ rotte: { previste: null, annoFa: null }, massime: { ora: null }, euro: { ora: null } }), -1)).toBe("La settimana scorsa abbiamo fatto 100 rotte.");
    expect(frasiAmazon(p({ rotte: { ora: null } }), 1).length).toBe(1);
    expect(differenza(66.96, 61.62, { d: 1 })).toEqual({ t: "5,4 in più", tono: "su" }); // 67,0 − 61,6
    expect(differenza(5, null)).toBeNull(); expect(scarto(3, 0)).toEqual({ diff: 3, pct: null });
  });
  it("gli euro come si dicono a voce, le date con l'apostrofo giusto", () => {
    expect([1_121_898, 4_372_107, 2_000_000, 624_364, 300].map(euroVoce)).toEqual(["1 milione e 122 mila euro", "4 milioni e 372 mila euro", "2 milioni di euro", "624 mila euro", "300 euro"]);
    expect([ilGiorno("2031-01-08"), ilGiorno("2031-01-02")]).toEqual(["l'8 gennaio", "il 2 gennaio"]);
    expect(testo(p({ chiave: "2031-04", stato: "prevista", euro: { tipo: "previsto" } }), 1)).toMatch(/^Ad aprile ci aspettiamo/);
  });
});

describe("euro alla pari", () => {
  it("incentivi e voci una tantum stanno a parte", () => {
    const e = euroPer([{ ds: "DER1", data: "2031-03-10", classe: "ND_STANDARD", avere: 100 }, { ds: "DER1", data: "2031-03-10", classe: "EXTRA_CARBURANTE", avere: 10 }, { ds: "DER1", data: "2031-03-11", classe: "EXTRA_INCENTIVI", avere: 50 }]);
    expect(e.settimana.get("DER1|2031-03-09")).toEqual({ alPari: 110, altro: 50 }); expect(e.mese.get("DER1|2031-03")).toEqual({ alPari: 110, altro: 50 });
    expect([confrontabile("SD_A"), confrontabile("EXTRA_ALTRO")]).toEqual([true, false]);
  });
});

const giro = (station: string, giorno: string, quantita: number, x: object = {}) => ({ giorno, station, tipo: "RESTITUZIONE" as const, quantita, stato: "DA_FARE" as const, fatti: null, dove: null, ...x });
describe("furgoni dopo le riconsegne", () => {
  const flotta = [{ ds: "DER1", ho: 20, servono: 18 }, { ds: "DER2", ho: 40, servono: 20 }];
  const f = furgoniRiunione(flotta, [giro("DER1", "2031-03-08", 2), giro("DER1", "2031-03-12", 3), giro("DER1", "2031-03-01", 4, { stato: "FATTO", fatti: 4 }), giro("DER2", "2031-03-12", 5, { fatti: 1, stato: "PROBLEMA" }), giro("GLS", "2031-03-12", 6, { tipo: "SPOSTAMENTO", dove: "DER2" })], "2031-03-10", { DER1: [{ domenica: "2031-03-16", servono: 15 }, { domenica: "2031-03-23", servono: 19 }] });
  it("toglie quelle da fare, conta a parte quelle scadute senza esito, aggiunge gli arrivi; le fatte non si tolgono due volte", () => {
    expect(f[0]).toMatchObject({ avanza: 2, daRestituire: 3, senzaEsito: 2, dopo: 15, avanzaDopo: -3, peggio: { domenica: "2031-03-23", servono: 19, avanza: -4 } });
    expect(f[1]).toMatchObject({ daRestituire: 4, arrivi: 6, arriviSenzaEsito: 0, dopo: 42, avanzaDopo: 22, peggio: null });
    expect(furgoniInsieme(f)).toMatchObject({ ho: 60, servono: 38, dopo: 57, avanzaDopo: 19 });
  });
  it("uno spostamento non è una restituzione; un arrivo con la data passata non si conta due volte", () => {
    const g = furgoniRiunione([{ ds: "DLO2", ho: 30, servono: 20 }, { ds: "DLO4", ho: 10, servono: 9 }], [giro("DLO2", "2031-03-12", 7, { tipo: "SPOSTAMENTO", dove: "DLO4" }), giro("GLS", "2031-03-08", 3, { tipo: "SPOSTAMENTO", dove: "DLO4" })], "2031-03-10");
    expect(g[0]).toMatchObject({ daRestituire: 0, spostati: 7, dopo: 23 }); expect(g[1]).toMatchObject({ arrivi: 7, arriviSenzaEsito: 3, dopo: 17 });
  });
  it("senza riconsegne non si propone di restituirne di meno", () => {
    const g = furgoniRiunione([{ ds: "DER1", ho: 50, servono: 60 }, { ds: "DER2", ho: 40, servono: 20 }], [], "2031-03-10");
    expect(proposte({ furgoni: g, teste: null })[0].testo).toBe("DER1: mancano 10 furgoni. Prenderli da DER2, che ne avrebbe 20 in più.");
  });
  it("il totale basta ma una station resta corta: la frase lo dice", () => {
    expect(inTesto(fraseFurgoni(furgoniInsieme(f), f, null, true))).toBe("Oggi sì. Nel giorno più pieno delle prossime tre settimane ne servono 38 e ne abbiamo 60: 22 in più. Finite le restituzioni in programma ne restano 57: 19 in più. Ma ne mancano 3 a DER1.");
  });
  it("manca un numero: non si inventa", () => {
    const g = furgoniRiunione([{ ds: "DER1", ho: null, servono: 5 }, flotta[1]], [], "2031-03-10");
    expect(furgoniInsieme(g).ho).toBeNull(); expect(inTesto(fraseFurgoni(furgoniInsieme(g), g, null, true))).toMatch(/^Non te lo so dire/);
    expect(proposte({ furgoni: g, teste: null })).toEqual([]);
  });
  it("le proposte: la settimana peggiore, chi ne ha in più, gli esiti da scrivere", () => {
    const x = proposte({ furgoni: f, teste: null });
    expect(x[0].testo).toBe("DER1: dopo le restituzioni mancano 4 furgoni nella settimana del 23 marzo. Restituirne di meno, o prenderli da DER2, che ne avrebbe 22 in più.");
    expect(x[1].testo).toContain("2 furgoni che dovevano già essere restituiti");
  });
});

const w = (domenica: string, rinnovi: number, x: Partial<TesteSettimana> = {}): TesteSettimana => ({ domenica, si: true, mancano: 0, servono: 10, senzaRinnovi: 12, conRinnovi: 15, inScadenza: 3, rinnovi, ...x });
describe("persone", () => {
  const per = [{ ds: "DER1", settimane: [w("2031-03-16", 0), w("2031-03-23", 2)] }, { ds: "DER2", settimane: [w("2031-03-16", 0), w("2031-03-23", 5)] }];
  it("una data sola e dove; i rinnovi sono la somma di quelli di ogni station", () => {
    const t = testeInsieme(per.map((x) => x.settimane)); expect(t[1]).toMatchObject({ rinnovi: 7, servono: 20 });
    expect(inTesto(frasePersone(t, per, null, () => "2031-03-22"))).toBe("Adesso sì, poi no. Entro il 22 marzo vanno rinnovati almeno 7 contratti: 5 a DER2 e 2 a DER1.");
    expect(inTesto(frasePersone([w("2031-03-16", 0)], per, "DER1", (d) => d))).toMatch(/^Sì\. /);
    expect(inTesto(frasePersone([], [], null, (d) => d))).toMatch(/^Adesso non te lo so dire: non riesco a leggere/); expect(testeInsieme([[], per[0].settimane])).toEqual([]);
  });
});

describe("persone: mai un «sì» quando non si sa o quando mancano comunque", () => {
  const per = (settimane: TesteSettimana[]) => [{ ds: "DER1", settimane }];
  it("mancano anche rinnovando tutti", () => {
    const xs = testeDs([{ settimana: "2031-03-16", rotte: 480, necessari: 120, disponibili: 109, daRinnovare: 1, rinnoviNecessari: 1 }]); expect(xs[0]).toMatchObject({ si: true, mancano: 10 });
    expect(inTesto(frasePersone(xs, per(xs), "DER1", (d) => d))).toBe("No. Nella settimana del 16 marzo ne mancano 10 a DER1, anche rinnovando tutti i contratti.");
    expect(proposte({ furgoni: [], teste: per(xs) }).map((x) => x.id)).toEqual(["persone-2031-03-16", "rinnovi-2031-03-16"]);
  });
  it("oltre il forecast non lo so", () => {
    const xs = testeDs([{ settimana: "2031-03-16", rotte: 100, necessari: 20, disponibili: 30, daRinnovare: 0, rinnoviNecessari: 0 }, { settimana: "2031-03-23", rotte: 0, necessari: 0, disponibili: 5, daRinnovare: 25, rinnoviNecessari: 0 }]);
    const t = inTesto(frasePersone(xs, per(xs), null, (d) => d)); expect(t).not.toMatch(/^Sì/); expect(t).toContain("Oltre la settimana del 16 marzo non lo so");
  });
  it("una station senza rotte in fattura: si dice quale, non si dà la colpa ai contratti", () => {
    expect(inTesto(frasePersone([], [{ ds: "DER1", settimane: [w("2031-03-16", 0)] }, { ds: "DVN1", settimane: [] }], null, (d) => d))).toContain("per DVN1 non ho ancora rotte in fattura");
  });
});
it("una settimana che finisce con due festivi è in fattura quando lo è il suo ultimo giorno con rotte", () => {
  const g = (data: string, rotte: number | null, uso: number | null) => ({ data, ds: "DER1", rotte, fonte: null, uso, settimana: null, prima: null }) as GiornoStorico;
  const xs = [g("2031-12-23", 5, 5), g("2031-12-24", 4, 4), g("2031-12-25", null, 0)];
  expect([settimanaInFattura(xs, "2031-12-27", "2031-12-24"), settimanaInFattura(xs, "2031-12-27", "2031-12-23"), settimanaInFattura(xs, "2031-12-27", undefined)]).toEqual([true, false, false]);
});
it("le decisioni non buttano via le copie dei conti pesanti", () => { expect(readFileSync("src/lib/versioneDati.ts", "utf8")).toContain("action not like 'riunione.%'"); expect(readFileSync("src/app/(app)/riunione/actions.ts", "utf8")).not.toContain("revalidatePath("); });

describe("GLS", () => {
  const n = (affidateRotta: number) => ({ rotte: 100, affidate: affidateRotta * 100, affidateRotta, stopConsegne: 50, stopRitiri: 6, ritiri: 700, ritiriRotta: 7, performance: 0.92 });
  const g = (chiave: string, a: number, x: Partial<PeriodoGls> = {}): PeriodoGls => ({ chiave, dal: chiave, al: "2031-03-08", finoAl: "2031-03-08", giorni: 5, inCorso: false, scorsa: true, primaStessi: null, previste: null, tutti: n(a), mezzi: [], ...x });
  it("meglio o peggio contro la settimana prima; una settimana a metà non riceve un voto", () => {
    expect(inTesto(fraseGls(g("2031-03-03", 67), g("2031-02-24", 62.8), null, null, false))).toBe("Meglio. La settimana scorsa ogni rotta è uscita in media con 67 spedizioni affidate: 4,2 in più della settimana prima. Facciamo 20 rotte al giorno, 1340 spedizioni e 140 ritiri al giorno.".replace("1340", (1340).toLocaleString("it-IT", { useGrouping: true })));
    const t = inTesto(fraseGls(g("2031-03-10", 59, { inCorso: true, giorni: 2, finoAl: "2031-03-11" }), g("2031-03-03", 67), null, null, true));
    expect(t).not.toMatch(/Meglio|Peggio/); expect(t).toContain("Sono solo 2 giorni, fino all'11 marzo.");
    const s = inTesto(fraseGls(g("2031-03-10", 59, { inCorso: true, giorni: 2, finoAl: "2031-03-11", primaStessi: { giorni: 2, tutti: n(60), mezzi: [] } }), g("2031-03-03", 67), null, null, true)); expect(s).toContain("1 in meno degli stessi giorni della settimana prima");
    expect(inTesto(fraseGls(g("2031-02-24", 60, { scorsa: false, al: "2031-03-01" }), null, null, null, false))).toMatch(/^Nella settimana 24 febbraio – 1 marzo ogni rotta/);
  });
  it("le penali: di oggi non si sa, si dice l'ultimo mese e perché", () => {
    const x = penaliPerMese([{ mese: "2031-02", causale: "NAP INCONGRUENTE", quante: 1, euro: -25 }, { mese: "2031-02", causale: "nap incongruente", quante: 1, euro: -25 }, { mese: "2031-02", causale: "EXCHANGE NON EFFETTUATO", quante: 1, euro: -100 }]);
    expect(x[0]).toMatchObject({ quante: 3, euro: 150 }); expect(x[0].motivi.map((m) => m.causale)).toEqual(["Exchange non effettuato", "NAP incongruente"]);
    const t = inTesto(frasePenali(x, "2031-03")); expect(t).toContain("Quelle di oggi non le so ancora"); expect(t).not.toContain("In media"); expect(inTesto(frasePenali(x, "2031-03", { alGiorno: 40.9, daArrivare: 1300 }))).toContain("In media ci costano 41 euro al giorno, e ne devono ancora arrivare circa 1.300 euro."); expect(t).toContain("Quelle di marzo non sono ancora arrivate. L'ultimo mese è febbraio: 3 penali, 150 euro");
  });
  it("la giornata: quante, quante no, e quante perché non c'era nessuno", () => {
    expect(inTesto(fraseGiornata({ dal: "2031-03-04", al: "2031-03-04", consegne: { da: 10, fatte: 7, perche: [{ nome: "Nessuno in casa, primo passaggio", quanti: 2, daGuardare: false }] }, ritiri: null }, "Martedì 4 marzo"))).toBe("Martedì 4 marzo avevamo 10 consegne e ne abbiamo fatte 7: ne sono rimaste indietro 3, 2 perché non c'era nessuno in casa.");
  });
});

it("le decisioni aperte si rileggono finché non sono chiuse; una chiusa resta una settimana", () => {
  const d = (settimana: string, stato: Decisione["stato"], chiusaIl: string | null = null): Decisione => ({ id: settimana + stato, appalto: "AMAZON", settimana, testo: "x", chi: null, entro: null, stato, chiusaIl });
  const xs = [d("2031-03-09", "APERTA"), d("2031-01-12", "FATTA", "2031-03-11"), d("2031-02-23", "FATTA", "2031-02-28"), d("2031-01-05", "APERTA")];
  expect(daRileggere(xs, "2031-03-11").map((x) => x.settimana + x.stato)).toEqual(["2031-01-12FATTA", "2031-01-05APERTA"]); // conta quando è stata chiusa, non quando è stata presa
});

describe("rotte del mese, anche dal solo anno prima (28/12/2026)", () => {
  // un anno e mezzo di una station finta: 10 Next al giorno un anno fa, 12 quest'anno; SWA/Micro cominciata solo quest'anno
  const g = (data: string, next: number, mfn: number): GiornoStorico => ({ data, ds: "DER1", rotte: next + mfn, fonte: "fattura", rotteTipi: { next, same: 0, mfn }, furgoniTipi: { next, same: 0, mfn }, uso: null, settimana: null, prima: null } as GiornoStorico);
  const giorni: GiornoStorico[] = []; for (let t = Date.UTC(2030, 0, 1); t < Date.UTC(2031, 11, 28); t += 86_400_000) { const d = new Date(t).toISOString().slice(0, 10); giorni.push(g(d, d < "2031-01-01" ? 10 : 12, d < "2031-06-01" ? 0 : 2)); }
  it("stesso mese dell'anno prima per la crescita delle ultime otto settimane; un tipo nuovo non si inventa e si dice", () => {
    const b = baseAnnoPrima(giorni, "2031-12-28", "DER1", "2032-01");
    expect(b.tipi.next).toEqual({ annoFa: 372, fattore: 1.2, stima: 372 * 1.2 }); expect(b).toMatchObject({ rotte: 446, massima: 14, nuovi: ["mfn"] });
    expect(chiMancaBase(b.nuovi)).toBe("Qui mancano SWA/Micro di chi un anno fa non ne faceva: il numero è un po' basso.");
  });
  it("un mese dell'anno prima letto a metà non fa da base", () => {
    const xs = giorni.map((x) => (x.data === "2031-01-10" ? { ...x, rotte: null, fonte: null, uso: 12, tipi: { uso: { next: 12, same: 0, mfn: 0 }, settimana: null, prima: null } } : x));
    expect(baseAnnoPrima(xs, "2031-12-28", "DER1", "2032-01").rotte).toBeNull();
  });
  it("la prova sui mesi chiusi dà un errore, e senza mesi non lo inventa", () => {
    expect(provaAnnoPrima(giorni, "2031-12-28", ["DER1"]).mesi).toBeGreaterThan(5);
    expect(provaAnnoPrima(giorni.filter((x) => x.data > "2031-06-01"), "2031-12-28", ["DER1"])).toEqual({ errore: null, mesi: 0 });
  });
  it("la frase in testa", () => {
    const m = { ...p({ chiave: "2032-01", stato: "prevista", rotte: { ora: 1313, annoFa: 1190 }, massime: { ora: 65 } }), perTipo: null, base: {} } as unknown as MeseAvanti;
    expect(fraseMese(m, "DER1")).toBe("A gennaio 2032 DER1 dovrebbe fare circa 1.313 rotte: 123 in più (10,3%) rispetto al 2031. Nel giorno più pieno servono 65 furgoni.");
    expect(fraseMese({ ...m, giorniSenza: 9 }, null)).toBe("A gennaio 2032 non lo so ancora: Amazon non ha dato le rotte di 9 giorni.");
  });
});
