import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { effettoInsieme, effettoMandati, giorniMandato, sintesiMandato } from "@/domain/gls/anteprimaMandati";
import { controlliMandato, decodificaMandato, giorniDaScrivere, leggiMandato, numIt, valoriControllo } from "@/domain/gls/mandato";
import { COPERTURA_MINIMA, PDA_FUORI, PDA_STESSO_CAMION, divisioneNota, eRotta, leggiLogMezzi, meseIntero, rotteMese, targaPulita, tipoRotta } from "@/domain/gls/rotte";
import { mandatoFinto, type OpzioniFinto } from "./mandatoFinto";
import { riconosciLettura } from "@/domain/riconosciFile";

const g = (data: string, gg: number, aff: number, fatte: number, non: number, shop: number, stop = Math.min(aff, 30), ritFatti = 0) => ({ data, gg, aff, fatte, non, shop, stop, ritFatti });
const BASE: OpzioniFinto = {
  dal: "2031-03-01", al: "2031-03-31",
  societa: [{ cod: 91, nome: "DITTA DI PROVA SRL", sanzioni: [{ data: "2031-03-03", causale: "RITIRO NON FATTO", q: 2, unitario: -30, note: "sped AA 123" }, { data: "2031-03-04", causale: "NAP INCONGRUENTE", q: 1, unitario: -1250.5 }],
    blocchi: [
      { pda: 200, descr: "200,Sponda P", giorni: [g("2031-03-03", 1, 1067, 1000, 60, 7, 30, 12), g("2031-03-04", 0.5, 40, 30, 8, 2, 20, 3), g("2031-03-05", 0, 0, 0, 0, 0, 0)] },
      { pda: 280, giorni: [g("2031-03-03", 1, 50, 50, 0, 0), g("2031-03-04", 0, 0, 0, 0, 0, 0), g("2031-03-05", 0, 0, 0, 0, 0, 0)] },
      { pda: 971, descr: "TKS 1", giorni: [g("2031-03-03", 0.5, 20, 18, 2, 0), g("2031-03-04", 0, 0, 0, 0, 0, 0), g("2031-03-05", 1, 30, 30, 0, 0)] },
      { pda: 9002, giorni: [g("2031-03-03", 1, 5, 5, 0, 0), g("2031-03-04", 0, 0, 0, 0, 0, 0), g("2031-03-05", 0, 0, 0, 0, 0, 0)] },
    ] }],
  magazzino: [["2031-03-03", 4476, 3008], ["2031-03-04", 0, 2], ["2031-03-05", 1200, 900]],
};

describe("mandato GLS: lettura (docs/gls/MANDATI_E3_formato.md)", () => {
  it("numeri in formato italiano: il punto separa le migliaia; un valore scritto male è un errore, non uno zero", () => {
    expect(numIt("1.067")).toBe(1067);
    expect(numIt("9.194,8")).toBe(9194.8);
    expect(numIt("-2.171,25")).toBe(-2171.25);
    expect(numIt("1459,0")).toBe(1459);
    expect(() => numIt("12.5")).toThrow();
    expect(() => numIt("abc")).toThrow();
  });
  it("legge tutto così com'è: periodo, società, blocchi, righe a zero, sanzioni e magazzino, e i controlli passano", () => {
    const o = leggiMandato(mandatoFinto(BASE), "finto.txt");
    expect([o.stato, o.filiale, o.periodo_dal, o.periodo_al]).toEqual(["PREVENTIVO", "E3", "2031-03-01", "2031-03-31"]);
    expect(o.societa.map((s) => s.cod)).toEqual([91]);
    expect(o.blocchi.map((b) => [b.pda, b.descrizione, b.n_righe])).toEqual([[0, "", 3], [200, "200,Sponda P", 3], [280, "280", 3], [971, "TKS 1", 3], [9002, "9002", 3]]);
    expect(o.righe).toHaveLength(15); // anche le righe a zero e il blocco «Autista: 0»
    const r = o.righe.find((x) => x.pda === 200 && x.data === "2031-03-03")!;
    expect([r.cons_affid, r.cons_fatte, r.cons_non_fatte, r.cons_shop, r.cons_stop_tot, r.rit_fatti, r.gg, r.tipo_tariffa]).toEqual([1067, 1000, 60, 7, 30, 12, 1, "Servizio"]);
    expect(r.cons_kg_aff).toBe(10136.5);
    expect(o.righe.find((x) => x.pda === 0)!.tipo_tariffa).toBe("Giornata");
    expect(o.sanzioni.map((s) => [s.data, s.causale, s.quantita, s.unitario, s.totale, s.note])).toEqual([["2031-03-03", "RITIRO NON FATTO", 2, -30, -60, "sped AA 123"], ["2031-03-04", "NAP INCONGRUENTE", 1, -1250.5, -1250.5, ""]]);
    expect(o.societa[0].riepilogo.totale_sanzioni).toBe(-1310.5);
    expect(o.magazzino.righe.map((m) => [m.data, m.part_sped, m.arr_sped])).toEqual([["2031-03-03", 4476, 3008], ["2031-03-04", 0, 2], ["2031-03-05", 1200, 900]]);
    // la riga totale del magazzino ha celle vuote: letta per posizione, i valori restano nella loro colonna
    expect([o.magazzino.n_giorni, o.magazzino.totale?.part_sped, o.magazzino.totale?.arr_sped, o.magazzino.totale?.part_costo_sped]).toEqual([3, 5676, 3910, undefined]);
    expect(controlliMandato(o)).toEqual({ ok: true, errori: [] });
    const v = valoriControllo(o);
    expect([v.blocchi, v.righe, v.righe_attive, v.giorni, v.cons_affid, v.gg, v.n_sanzioni, v.tot_sanzioni, v.mag_giorni, v.mag_part_sped]).toEqual([5, 15, 6, 3, 1212, 5, 2, -1310.5, 3, 5676]);
  });
  it("dai mandati di novembre 2026 «Totale» vale come «Totale Imponibile»", () => {
    const o = leggiMandato(mandatoFinto({ ...BASE, etichettaTotale: "Totale" }));
    expect(o.avvisi).toEqual([]);
    expect(o.societa[0].riepilogo.totale_imponibile).toBe(-1310.5);
    expect(controlliMandato(o).ok).toBe(true);
  });
  it("se GLS cambia il tracciato la lettura si ferma, non legge colonne sbagliate", () => {
    expect(() => leggiMandato(mandatoFinto({ ...BASE, rompi: (t) => t.replace(/Kg\.Aff\./g, "Kg.Xxx.") }))).toThrow(/intestazione della distribuzione/);
    // una colonna in meno nella riga di trattini
    expect(() => leggiMandato(mandatoFinto({ ...BASE, rompi: (t) => t.replace(/---------- -------- ------ /g, "---------- --------------- ") }))).toThrow(/gruppi di trattini/);
  });
  it("un file sbagliato non entra: totale del blocco che non torna (C1, C2), riga non riconosciuta (C8), sanzioni (C6)", () => {
    // una consegna in più in una riga giornaliera: non tornano il blocco, la società e affidate = fatte + non + shop
    const rotto = leggiMandato(mandatoFinto({ ...BASE, rompi: (t) => t.replace("  1.067   1.000", "  1.068   1.000") }));
    const e = controlliMandato(rotto);
    expect(e.ok).toBe(false);
    expect(e.errori.map((x) => x.slice(0, 2))).toEqual(expect.arrayContaining(["C1", "C2", "C3"]));
    const strano = controlliMandato(leggiMandato(mandatoFinto({ ...BASE, rompi: (t) => t.replace(" TOTALE SOCIETA'", "RIGA CHE NON ESISTE\r\n TOTALE SOCIETA'") })));
    expect(strano.errori.some((x) => x.startsWith("C8"))).toBe(true);
    const sanz = controlliMandato(leggiMandato(mandatoFinto({ ...BASE, rompi: (t) => t.replace("Totale Sanzioni              -1.310,50", "Totale Sanzioni              -1.300,50") })));
    expect(sanz.errori.some((x) => x.startsWith("C6"))).toBe(true);
  });
  it("una data fuori dal periodo ferma il file (C5); un file senza righe non entra", () => {
    const fuori = controlliMandato(leggiMandato(mandatoFinto({ ...BASE, dal: "2031-03-04" })));
    expect(fuori.errori.some((x) => x.startsWith("C5"))).toBe(true);
    expect(controlliMandato(leggiMandato("testo qualsiasi\r\n")).ok).toBe(false);
  });
  it("codifica: prima UTF-8 (senza BOM), poi Windows-1252; i caratteri non si correggono", () => {
    expect(decodificaMandato(new Uint8Array([0xef, 0xbb, 0xbf, 0x63, 0x69, 0x61, 0x6f]))).toEqual({ testo: "ciao", codifica: "utf-8" });
    expect(decodificaMandato(new Uint8Array([0x6c, 0x75, 0x6e, 0x65, 0x64, 0xec]))).toEqual({ testo: "lunedì", codifica: "cp1252" });
  });
  it("quale versione vale per un giorno: non si tocca quello già caricato da un file con il periodo più lungo", () => {
    const gia = new Map([["2031-03-03", "2031-03-31"], ["2031-03-04", "2031-03-20"], ["2031-03-05", "2031-03-27"]]);
    expect(giorniDaScrivere(["2031-03-03", "2031-03-04", "2031-03-05", "2031-03-06", "2031-03-06"], "2031-03-27", gia)).toEqual({ nuovi: ["2031-03-06"], sostituiti: ["2031-03-04", "2031-03-05"], saltati: ["2031-03-03"] });
  });
});

describe("mandato GLS: cosa cambia caricandolo, prima di caricarlo", () => {
  const bytes = (o: OpzioniFinto) => new TextEncoder().encode(mandatoFinto(o));
  it("legge i numeri del file e i giorni che tocca; un file rotto dice perché e non ha anteprima", () => {
    const x = sintesiMandato(bytes(BASE), "prova.txt");
    if (!("sintesi" in x)) throw new Error("doveva passare i controlli");
    const o = leggiMandato(mandatoFinto(BASE));
    expect(x.sintesi).toMatchObject({ rotte: 6, periodoAl: o.periodo_al, valori: valoriControllo(o) });
    expect(x.sintesi.giorni).toEqual(giorniMandato(o));
    expect(x.sintesi.giorni).toEqual([...x.sintesi.giorni].sort());
    expect(sintesiMandato(bytes({ ...BASE, dal: "2031-03-04" }), "prova.txt")).toMatchObject({ errori: expect.arrayContaining([expect.stringMatching(/^C5/)]) });
    expect("errori" in sintesiMandato(new TextEncoder().encode("testo qualsiasi"), "x.txt")).toBe(true);
  });
  it("più mandati insieme: ognuno tiene conto di quelli caricati prima di lui", () => {
    const giorno = { giorni: ["2031-03-03"], periodoAl: "2031-03-03" }, decade = { giorni: ["2031-03-03", "2031-03-04"], periodoAl: "2031-03-10" };
    expect(effettoMandati([giorno, decade], new Map())).toEqual([{ nuovi: ["2031-03-03"], sostituiti: [], saltati: [] }, { nuovi: ["2031-03-04"], sostituiti: ["2031-03-03"], saltati: [] }]);
    // nell'ordine opposto il file di un giorno non tocca quello già entrato con la decade
    expect(effettoMandati([decade, giorno], new Map())[1]).toEqual({ nuovi: [], sostituiti: [], saltati: ["2031-03-03"] });
    // rispetto a com'è il sito adesso, ogni giorno conta una volta sola
    expect(effettoInsieme(effettoMandati([giorno, decade], new Map([["2031-03-04", "2031-03-04"]])))).toEqual({ nuovi: ["2031-03-03"], sostituiti: ["2031-03-04"], saltati: [] });
    const gia = new Map([["2031-03-03", "2031-03-31"]]);
    expect(effettoInsieme(effettoMandati([giorno, decade], gia))).toEqual({ nuovi: ["2031-03-04"], sostituiti: [], saltati: ["2031-03-03"] });
    expect([...gia]).toEqual([["2031-03-03", "2031-03-31"]]); // la mappa del sito non si tocca
  });
  it("File GLS chiede i giorni prima di caricare, e la stessa anteprima è in Mandati", () => {
    const leggi = (p: string) => readFileSync(p, "utf8"), file = leggi("src/app/(app)/gls/file/CaricaFileGls.tsx"), carica = leggi("src/app/(app)/costi/gls/mandati/Carica.tsx");
    expect(file.indexOf("await giorniMandatiNelSito(")).toBeGreaterThan(0);
    expect(file.indexOf("await giorniMandatiNelSito(")).toBeLessThan(file.indexOf("await caricaParteGls("));
    for (const s of [file, carica]) expect(s).toContain("<RiepilogoMandato");
    expect(leggi("src/app/(app)/gls/file/actions.ts")).toMatch(/giorniMandatiNelSito[^\n]*\n\s*await requireFileGls\(\)/);
  });
});

describe("mandato GLS: il sito lo riconosce da cosa c'è dentro", () => {
  it("un testo che comincia con «MANDATO DI PAGAMENTO» va in File GLS, qualunque nome abbia", () => {
    const r = riconosciLettura({ nome: "file senza nome.txt", csv: mandatoFinto(BASE).slice(0, 65536) });
    expect([r?.id, r?.href]).toEqual(["mandato-gls", "/gls/file#carica"]);
    expect(riconosciLettura({ nome: "E3_AL_310331.txt", csv: "Colonna;Altra\n1;2" })).toBeNull();
  });
  it("il log GLS resta il log anche se dentro ha un foglio con l'export Q8", () => {
    const q8 = { name: "Q8", rows: [["Cod. Main", "PAN Carta", "N. carta", "N. ticket", "Data", "Targa", "Imp. Scontato no IVA"], ["1", "7000", "1", "2", "2031-03-03", "AB123CD", 10]] };
    const log = { name: "LOG_GIORNALIERO", rows: [["DATA", "COD", "DRIVER", "TARGA"], ["2031-03-03", 200, "Nome Inventato", "AB123CD"]] };
    // la sua casa è File GLS (salva giri e furgoni); serve anche alla Verifica GLS, quindi si dicono tutte e due
    const r = riconosciLettura({ nome: "GLS_Log_Giornaliero.xlsx", fogli: [q8, log] as never });
    expect([r?.id, r?.href, r?.zona, r?.anche?.id]).toEqual(["file-gls", "/gls/file#carica", null, "gls-verifica"]);
  });
});

describe("rotte GLS dai mandati", () => {
  it("rotta = riga con GG > 0 della nostra società (91 e 94); mezza giornata vale una rotta; fuori il PDA 0 e le motrici di terzi", () => {
    const o = leggiMandato(mandatoFinto(BASE));
    const rotte = o.righe.filter((r) => eRotta(r));
    // 200 (1 e 0,5), 280, 971 taskforce (0,5 e 1) e, con la regola del 23/12/2026, anche il 9002 se GLS gli dà una giornata; fuori il PDA 0 e le righe a zero
    expect(rotte.map((r) => `${r.pda}@${r.data.slice(8)}`)).toEqual(["200@03", "200@04", "280@03", "971@03", "971@05", "9002@03"]);
    expect(PDA_FUORI).toEqual([770, 775, 780]);
    expect(eRotta({ data: "2031-03-03", societa_cod: 92, pda: 770, gg: 1 })).toBe(false); // motrice di terzi: altra società
    expect(eRotta({ data: "2031-03-03", societa_cod: 91, pda: 775, gg: 1 })).toBe(false); // …e fuori anche se fosse scritta sotto la nostra
    expect(eRotta({ data: "2031-03-03", societa_cod: 94, pda: 975, gg: 0.5 })).toBe(true); // la taskforce del 2026 è nostra
    expect(eRotta({ data: "2031-03-03", societa_cod: 91, pda: 280, gg: 1 }, [280])).toBe(false); // l'elenco si cambia dalla Configurazione
    expect(eRotta({ data: "2031-03-03", societa_cod: 91, pda: 8500, gg: 1 })).toBe(true); // city depot
    // i dedicati ai clienti li fa un camion già uscito: dal 2027 non sono un'altra rotta, il 2026 non cambia (titolare 30/12/2026)
    expect(PDA_STESSO_CAMION).toEqual([900, 950]);
    for (const pda of PDA_STESSO_CAMION) expect(["2026-09-30", "2026-12-31", "2027-01-01"].map((data) => eRotta({ data, societa_cod: 91, pda, gg: 1 }))).toEqual([true, true, false]);
    expect(eRotta({ data: "2027-01-04", societa_cod: 91, pda: 200, gg: 0.5 })).toBe(true);
    expect(eRotta({ data: "2031-03-03", societa_cod: 91, pda: 0, gg: 1 })).toBe(false);
  });
  it("elettrica solo se quel giorno il PDA ha usato un furgone elettrico; senza targa non si indovina", () => {
    const el = new Set(["EL001AA"]);
    expect(tipoRotta(["EL001AA"], el)).toBe("elettrica");
    expect(tipoRotta(["AB123CD", "EL001AA"], el)).toBe("elettrica");
    expect(tipoRotta(["AB123CD"], el)).toBe("normale");
    expect(tipoRotta([], el)).toBe("senzaTarga");
    expect(tipoRotta(undefined, el)).toBe("senzaTarga");
  });
  it("rotte per mese: la divisione vale solo se quasi tutte le rotte hanno la targa", () => {
    const giorni = new Map([["2031-03", { giorni: 24, primo: "2031-03-01", ultimo: "2031-03-31" }], ["2031-04", { giorni: 10, primo: "2031-04-01", ultimo: "2031-04-12" }]]);
    const r = rotteMese([{ mese: "2031-03", tipo: "normale", rotte: 900 }, { mese: "2031-03", tipo: "elettrica", rotte: 80 }, { mese: "2031-03", tipo: "senzaTarga", rotte: 20 }, { mese: "2031-04", tipo: "senzaTarga", rotte: 300 }, { mese: "2031-04", tipo: "normale", rotte: 100 }], giorni);
    expect(r[0]).toMatchObject({ mese: "2031-03", rotte: 1000, elettriche: 80, normali: 900, senzaTarga: 20, copertura: 0.98 });
    expect(divisioneNota(r[0])).toBe(true);
    expect(r[1].copertura).toBeLessThan(COPERTURA_MINIMA);
    expect(divisioneNota(r[1])).toBe(false);
    expect(meseIntero("2031-03", "2031-03-31", "2031-04-12")).toBe(true);
    expect(meseIntero("2031-04", "2031-04-12", "2031-04-12")).toBe(false);
    expect(meseIntero("2031-05", "2031-05-30", "2031-05-30")).toBe(true); // il 31 è sabato: basta il 30
  });
  it("log dei furgoni: solo giorno, PDA e targa; le targhe scritte male non entrano", () => {
    const m = [["titolo"], ["DATA", "COD", "DRIVER", "TARGA", "KM"], [new Date(Date.UTC(2031, 2, 3)), 200, "Nome Inventato", "ab 123 cd", 10], ["2031-03-03", 200, "Nome Inventato", "AB123CD", 12], ["2031-03-04", 971, "Altro Nome", "AFFIANCAMENTO", 0], ["2031-03-04", "x", "", "EL001AA", 0], [null, null, null, null]];
    const l = leggiLogMezzi(m)!;
    expect(l.righe).toEqual([{ giorno: "2031-03-03", pda: 200, targa: "AB123CD" }]);
    expect(l.scartate).toBe(2);
    expect(JSON.stringify(l)).not.toContain("Inventato");
    expect(leggiLogMezzi([["A", "B"]])).toBeNull();
    expect(targaPulita("gz 490-yk")).toBe("GZ490YK");
    expect(targaPulita("RIMINI")).toBeNull();
  });
});
