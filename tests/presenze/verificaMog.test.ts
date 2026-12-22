import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { controlloMog, type ContrattoMog } from "@/domain/mog/mog";
import type { Lavoratore } from "@/domain/presenze/lavoratori";
import { fraseMog, richiesteMog, salvateSenzaMog, sintesiMog, TIPO_MOG } from "@/domain/presenze/verificaMog";
import { ETICHETTA_TIPO, fondiRichieste, gruppoDi, ORDINE_TIPO } from "@/domain/presenze/verifica";

// Titolare 22/12/2026: «nel controllo tracking STD ci segnali se non è stata raggiunta la quota MOG e quante ore
// mancherebbero? … portale nella Verifica tracking per ufficio e operations». Persone e codici fiscali inventati.
const contratto = (cf: string, pct: number, x: Partial<ContrattoMog> = {}): ContrattoMog => ({
  cf, nome: "Prova", cognome: cf.slice(3, 6), station: "DER1", sito: "Valsamoggia", dataInizio: "2026-01-01", dataFine: "2027-03-31", pctMog: pct, oreMogMese: null, oreMogSett: null, giaConsolidato: null,
  rischioConsolidamento: null, mediaOreSemestre: null, ventiPctMog: null, meseProssimoConsolidamento: null, proroghe: null, oreRetribuite6m: null, oreEccedenti6m: null, mediaOreAnzianita: null,
  mesePrimoConsolidamento: null, meseConsolidato: null, supera20: null, pctDaConsolidare: null, nuovoMonteOre: null, nuovaPct: null, orarioSettConsolidato: null, ...x,
});
const lav = (cf: string, giorni: Record<string, Record<string, number>>): Lavoratore => ({ nome: `PROVA ${cf.slice(3, 6)}`, cf, matricola: "", contratto: "MOG", driverId: "", giorni } as unknown as Lavoratore);
/** `ore` di Standard in ogni giorno lun–ven del mese, da `da` a `a` compresi. */
const feriali = (da: number, a: number, ore: number) => Object.fromEntries(Array.from({ length: a - da + 1 }, (_, i) => `2026-11-${String(da + i).padStart(2, "0")}`).filter((d) => { const g = new Date(`${d}T00:00:00Z`).getUTCDay(); return g >= 1 && g <= 5; }).map((d) => [d, { Standard: ore }]));
const A = "TSTAAA80A01H501X", B = "TSTBBB80A01H501X", C = "TSTCCC80A01H501X", D = "TSTDDD80A01H501X";
const contratti = [contratto(A, 50), contratto(B, 50), contratto(C, 50), contratto("TSTZZZ80A01H501X", 50)];
// novembre 2026: 25 giorni da lunedì a sabato → MOG al 50% = 3,25 × 25 = 81,25 ore
const lavoratori = [lav(A, feriali(1, 30, 4)), lav(B, feriali(1, 20, 4)), lav(D, feriali(1, 30, 8))];

describe("righe MOG nella Verifica", () => {
  it("le ore di Accordo non sono nel conto e la riga lo dice; senza Accordo la frase non c'è (titolare 22/12/2026)", () => {
    // 4 ore di Standard e 4 di Accordo ogni giorno feriale: Adecco vede solo le 84 di Standard... il 50% sarebbe a posto, il 100% no
    const giorni = Object.fromEntries(Object.keys(feriali(1, 30, 4)).map((d) => [d, { Standard: 4, Accordo: 4 }]));
    const esiti = controlloMog({ station: "DER1", mese: "2026-11", lavoratori: [lav(A, giorni), lav(B, feriali(1, 20, 4))], contratti: [contratto(A, 100), contratto(B, 50)], finoA: "2026-11-30" });
    const [conAccordo, senza] = [A, B].map((cf) => richiesteMog(esiti, { mese: "2026-11", finoA: "2026-11-30" }).find((r) => r.chiave.includes(cf))!);
    const e = esiti.find((x) => x.cf === A)!;
    expect([e.oreLavorate, e.oreAccordo, e.computo, e.stato]).toEqual([84, 84, 84, "SOTTO MOG"]);
    expect(conAccordo.testo).toContain("nel mese ha 84 ore contro un monte ore (MOG) di 162,5");
    expect(conAccordo.testo).toContain("Le 84 ore di «Accordo» non sono nel conto: Adecco non le vede.");
    expect(senza.testo).not.toContain("Accordo");
  });
  it("mese chiuso: chi è sotto ha una riga con le ore che mancano e i giorni vuoti; chi è a posto no", () => {
    const esiti = controlloMog({ station: "DER1", mese: "2026-11", lavoratori, contratti, finoA: "2026-11-30" });
    const righe = richiesteMog(esiti, { mese: "2026-11", finoA: "2026-11-30" });
    // A: 21 giorni × 4 = 84 ore ≥ 81,25 → niente; B: 15 × 4 = 60 → mancano 21,3; C e ZZZ: contratto attivo, nessuna riga → due righe; D: non è nel file MOG → niente
    expect(righe.map((r) => r.chiave)).toEqual([`2026-11|DER1|STD|${B}|MOG|2026-11`, `2026-11|DER1|STD|${C}|MOG|2026-11`, "2026-11|DER1|STD|TSTZZZ80A01H501X|MOG|2026-11"]);
    const b = righe[0];
    expect(b.tipo).toBe(TIPO_MOG);
    expect(b.pop).toBe("STD");
    expect(b.rif).toBe("2026-11-01");
    expect(b.testo).toMatch(/^nel mese ha 60 ore contro un monte ore \(MOG\) di 81,3: mancano 21,3 ore\. Giorni senza niente scritto: 7, 14, 21, 23, 24, 25, 26, 27, 28 e 30\. Prima di mandare il tracking vanno scritte come ferie o assenza non giustificata\.$/);
    expect(b.breve).toBe("sotto il monte ore: mancano 21,3 h (60 su 81,3)");
    expect(righe[1].testo).toMatch(/contratto attivo nel file di Adecco \(fino al 31\/03\), con un monte ore \(MOG\) del mese di 81,3 ore, ma nel tracking non c'è nessuna riga/);
    // niente euro nelle righe: il costo resta nel blocco MOG dell'ufficio
    for (const r of righe) expect(`${r.testo} ${r.breve}`).not.toMatch(/€|euro|tariffa/i);
  });
  it("mese aperto: si guarda la proiezione, e la riga dice «mancherebbero»", () => {
    // al 15/11 B ha lavorato 10 giorni × 2 ore: 20 ore, proiezione 20 + 2 × 11 giorni residui = 42 → mancherebbero 39,3
    const esiti = controlloMog({ station: "DER1", mese: "2026-11", lavoratori: [lav(B, feriali(1, 30, 2))], contratti: [contratto(B, 50)], finoA: "2026-11-15" });
    const [r] = richiesteMog(esiti, { mese: "2026-11", finoA: "2026-11-15" });
    expect(r.testo).toMatch(/^al 15\/11 ha 20 ore; con il ritmo di adesso a fine mese arriverebbe a 42, contro un monte ore \(MOG\) di 81,3: mancherebbero 39,3 ore\./);
    expect(r.breve).toMatch(/^a rischio: a fine mese mancherebbero 39,3 h/);
    // stessa chiave a mese aperto e a mese chiuso: la riga è una per persona e mese, e tiene il suo stato
    expect(r.chiave).toBe(`2026-11|DER1|STD|${B}|MOG|2026-11`);
  });
  it("un giorno di malattia vale le ore di un giorno del monte ore, qualunque numero sia scritto nel tracking", () => {
    // 50% → 3,25 ore al giorno. Tutto il mese in malattia con 8 ore scritte al giorno: il conto è il monte ore, non 8 × giorni
    const malato = lav(B, Object.fromEntries(Object.keys(feriali(1, 30, 1)).map((d) => [d, { MALATTIA: 8 }])));
    const [e] = controlloMog({ station: "DER1", mese: "2026-11", lavoratori: [malato], contratti: [contratto(B, 50)], finoA: "2026-11-30" });
    expect(e.oreGiorno).toBe(3.25);
    expect(e.computo).toBe(81.3); // 25 giorni lun–sab dal 2 al 30 × 3,25 (i sabati dentro il periodo contano)
    expect(e.stato).toBe("OK");
    expect(richiesteMog([e], { mese: "2026-11", finoA: "2026-11-30" })).toEqual([]);
  });
  it("la frase sotto l'esito: quanti, quante ore, e per quanti il conto non si può fare", () => {
    const esiti = controlloMog({ station: "DER1", mese: "2026-11", lavoratori, contratti, finoA: "2026-11-30" });
    const s = sintesiMog(esiti, { mese: "2026-11", finoA: "2026-11-30", stations: ["DER1"], versione: "2026-11-30" });
    expect(s).toMatchObject({ chiuso: true, sotto: 1, zeroOre: 2, nonInFile: 1, ore: 21.3 });
    expect(fraseMog(s)).toBe("Monte ore (MOG): un somministrato è sotto il monte ore: mancano 21,3 ore in tutto; 2 hanno un contratto attivo ma non sono nel tracking. Per una persona il conto non si può fare: non è nel file MOG di Adecco.");
    expect(fraseMog({ ...s, versione: null })).toMatch(/il file MOG di Adecco non è caricato/);
    expect(fraseMog({ ...s, stations: [] })).toMatch(/manca il tracking dei somministrati/);
    expect(fraseMog({ ...s, sotto: 0, zeroOre: 0, nonInFile: 0, ore: 0 })).toBe("Monte ore (MOG): nessuno è sotto il monte ore.");
    expect(fraseMog(null)).toBe("");
  });
  it("il tipo ha il suo nome, il suo gruppo nel filtro e il suo posto nell'ordine", () => {
    expect(ETICHETTA_TIPO.MOG).toBe("Sotto il monte ore (MOG)");
    expect(gruppoDi("MOG")).toBe("MOG");
    expect(ORDINE_TIPO).toContain("MOG");
  });
});

describe("righe MOG: niente sparisce per sbaglio", () => {
  const salvata = (st: string, tipo: string, stato = "DA_FARE") => ({ chiave: `2026-11|${st}|STD|X|${tipo}|2026-11`, stato: stato as "DA_FARE", testo: "t", breve: "b" });
  it("dove il conto non è stato fatto le righe MOG salvate restano fuori dalla fusione; le altre no", () => {
    const salvate = [salvata("DER1", "MOG"), salvata("DER2", "MOG"), salvata("DER2", "7GG")];
    expect(salvateSenzaMog(salvate, new Set(["DER1"])).map((x) => x.chiave)).toEqual([salvate[0].chiave, salvate[2].chiave]);
    // DER2 controllata ma senza conto MOG: la sua riga MOG non diventa «sparita da sola»
    const f = fondiRichieste(salvateSenzaMog(salvate, new Set(["DER1"])), [], ["DER1", "DER2"], "2026-11");
    expect(f.aggiorna.map((a) => a.chiave).sort()).toEqual([salvate[0].chiave, salvate[2].chiave].sort());
  });
  it("il sito lo fa davvero: accetta le righe MOG solo delle station contate, e le salvate delle altre non le tocca", () => {
    const azione = fs.readFileSync("src/app/(app)/presenze/actions.ts", "utf8");
    expect(azione).toMatch(/trovate = trovate\.filter\(\(t\) => t\.tipo !== TIPO_MOG \|\| mogContate\.has\(t\.station\)\)/);
    expect(azione).toMatch(/salvate = salvateSenzaMog\(salvate, mogContate\)/);
  });
  it("il file MOG arriva alla Verifica con il filtro per station, e senza le colonne del consolidamento", () => {
    const a = fs.readFileSync("src/app/(app)/presenze/mogAction.ts", "utf8");
    const corpo = a.slice(a.indexOf("export async function mogPerVerifica"));
    expect(corpo).toMatch(/accessoLettura\(user\)/);
    expect(corpo).toMatch(/d\.contratti\.filter\(\(c\) => copre\(accesso, c\.station\)\)/);
    expect(corpo).toMatch(/nuovaPct: null/);
    expect(corpo).not.toMatch(/tariffa/);
  });
});
