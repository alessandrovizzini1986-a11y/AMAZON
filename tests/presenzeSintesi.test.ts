import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { coperturaMese } from "@/domain/presenze/csvAddetti";
import { elencoGiorni, fraseFile, giorniNelMese, giorniPassati, grigliaMese, nonPiuQui, ordinaFile, rispostaArchivio, sintesiArchivio, sintesiGriglia, type FileArchivio, type FileRegistrato } from "@/app/(app)/presenze/archivio/sintesi";
import { sintesiConfigurazione } from "@/app/(app)/presenze/configurazione/sintesi";

// dati inventati: due station, dicembre 2026, oggi è il 6 (quindi i giorni già passati sono 5)
const DS = ["DER1", "DER2"] as const;
const MESE = "2026-12";
const reg = (tipo: string, station: string, giorno = 0): FileRegistrato => ({ tipo, station, giorno, caricatoIl: "2026-12-03T09:00:00.000Z" });
const REGISTRATI = [reg("FLEX_CSV", "DER1", 1), reg("FLEX_CSV", "DER1", 2), reg("TRACKING_SIC", "DER1"), reg("ZUCCHETTI", "DER2")];
const LOCALI: FileArchivio[] = [
  { hash: "a", nome: "tracking_std_der1.xlsx", caricatoIl: "2026-12-04T10:00:00.000Z", kind: "TRACKING", tipo: "STD", station: "DER1", mesi: ["2026-11", MESE] },
  { hash: "b", nome: "amazon_der2.csv", caricatoIl: "2026-12-05T08:30:00.000Z", kind: "FLEX", mesi: [MESE], giorniFlex: [{ station: "DER2", data: "2026-12-03" }, { station: "DVN5", data: "2026-12-03" }] },
  { hash: "c", nome: "tracking_sic_der2_novembre.xlsx", caricatoIl: "2026-12-01T07:00:00.000Z", kind: "TRACKING", tipo: "SIC", station: "DER2", mesi: ["2026-11"] },
];
// il giro del portale ha letto DER1 dal 2 al 4 e DER2 l'1 e il 2
const PORTALE = coperturaMese(MESE, ["DER1|2026-12-02", "DER1|2026-12-03", "DER1|2026-12-04", "DER2|2026-12-01", "DER2|2026-12-02"], "2026-12-06", [...DS]);

describe("Presenze → Archivio file, sintesi in testa", () => {
  const griglia = grigliaMese(MESE, REGISTRATI, LOCALI, PORTALE, DS);
  const passati = giorniPassati(PORTALE);

  it("i giorni già passati sono quelli attesi dal giro: fino a ieri, tutto il mese se è finito, zero se non è cominciato", () => {
    expect(giorniNelMese(MESE)).toBe(31);
    expect(passati).toBe(5);
    expect(giorniPassati(coperturaMese("2026-11", [], "2026-12-06", [...DS]))).toBe(30);
    expect(giorniPassati(coperturaMese("2027-01", [], "2026-12-06", [...DS]))).toBe(0);
  });

  it("la griglia: il CSV vince sul giro, un giorno letto dal giro non manca, un file di questo PC vale come quello del registro", () => {
    const der1 = griglia[0], der2 = griglia[1];
    expect(der1.giorni.slice(0, 6)).toEqual(["csv", "csv", "portale", "portale", "manca", "manca"]);
    expect(der2.giorni.slice(0, 6)).toEqual(["portale", "portale", "csv", "manca", "manca", "manca"]);
    expect(der1.sic).toEqual({ ok: true, quando: "2026-12-03T09:00:00.000Z", locale: false });
    expect(der1.std).toEqual({ ok: true, quando: "2026-12-04T10:00:00.000Z", locale: true });
    expect(der1.zuc.ok).toBe(false);
    // il tracking SIC di DER2 su questo PC copre solo novembre: per dicembre manca
    expect(der2.sic.ok).toBe(false);
    expect(der2.zuc.ok).toBe(true);
  });

  it("i numeri in testa contano le stesse caselle della griglia, solo fino a ieri", () => {
    const s = sintesiGriglia(griglia, passati);
    expect(s).toMatchObject({ giorniPassati: 5, caselle: 10, csv: 3, portale: 4, senzaDati: 3, finito: false, fileAttesi: 4, fileCheCiSono: 2, sic: 1, std: 1, zuc: 1 });
    expect(s.csv + s.portale + s.senzaDati).toBe(s.caselle);
    expect(s.perStation).toEqual([{ st: "DER1", csv: 2, portale: 2, senzaDati: [5] }, { st: "DER2", csv: 1, portale: 2, senzaDati: [4, 5] }]);
    // a mese aperto lo Zucchetti serve «a fine mese»: DER1 non ce l'ha e non manca
    expect(s.fileMancanti).toEqual([{ st: "DER2", cosa: "Tracking SIC" }, { st: "DER2", cosa: "Tracking STD" }]);
    // i rossi sono i giorni che il giro non ha letto, meno quelli con il CSV
    const rossi = PORTALE.station.map((p, i) => p.mancanti.filter((g) => griglia[i].giorni[g - 1] !== "csv"));
    expect(s.perStation.map((x) => x.senzaDati)).toEqual(rossi);
  });

  it("un mese non ancora cominciato non ha giorni mancanti", () => {
    const futuro = coperturaMese("2027-01", [], "2026-12-06", [...DS]);
    const s = sintesiGriglia(grigliaMese("2027-01", [], [], futuro, DS), giorniPassati(futuro));
    expect(s).toMatchObject({ caselle: 0, senzaDati: 0, csv: 0, portale: 0, fileCheCiSono: 0, fileAttesi: 4 });
  });

  it("a mese finito serve anche lo Zucchetti: tre file per station", () => {
    const finito = coperturaMese(MESE, [], "2027-01-02", [...DS]);
    const s = sintesiGriglia(grigliaMese(MESE, REGISTRATI, LOCALI, finito, DS), giorniPassati(finito));
    expect(s).toMatchObject({ finito: true, fileAttesi: 6, fileCheCiSono: 3 });
    expect(s.fileMancanti).toEqual([{ st: "DER1", cosa: "Zucchetti" }, { st: "DER2", cosa: "Tracking SIC" }, { st: "DER2", cosa: "Tracking STD" }]);
  });

  it("la frase in testa: cosa manca con i nomi, oppure «ci sono tutti» e si passa alla verifica", () => {
    const con = (reg2: FileRegistrato[], oggi = "2026-12-06") => { const c = coperturaMese(MESE, [], oggi, [...DS]); return fraseFile(sintesiGriglia(grigliaMese(MESE, reg2, [], c, DS), giorniPassati(c)), "dicembre 2026"); };
    const quattro = DS.flatMap((d) => [reg("TRACKING_SIC", d), reg("TRACKING_STD", d)]);
    expect(con([])).toEqual({ testo: "Per dicembre 2026 non c'è ancora nessun tracking.", pronti: false });
    expect(con([reg("TRACKING_SIC", "DER1")])).toEqual({ testo: "Mancano ancora 3 tracking di dicembre 2026: dipendenti (SIC) di DER2; somministrati (STD) di tutte le station.", pronti: false });
    expect(con(quattro.slice(0, 3)).testo).toBe("Manca ancora un tracking di dicembre 2026: somministrati (STD) di DER2.");
    // a mese aperto dello Zucchetti non si parla; a mese finito sì
    expect(con(quattro)).toEqual({ testo: "I tracking di dicembre 2026 ci sono tutti.", pronti: true });
    expect(con([...quattro, reg("ZUCCHETTI", "DER1")], "2027-01-02")).toEqual({ testo: "I tracking di dicembre 2026 ci sono tutti. Per il Fine mese manca ancora l'export Zucchetti di DER2.", pronti: true });
  });

  it("«ci sono tutti» solo per i file che si possono leggere davvero: il registro ricorda anche quelli tolti", () => {
    const c = coperturaMese(MESE, [], "2026-12-06", [...DS]), s = (r: FileRegistrato[], l: FileArchivio[]) => sintesiGriglia(grigliaMese(MESE, r, l, c, DS), giorniPassati(c));
    const quattro = DS.flatMap((d) => [reg("TRACKING_SIC", d), reg("TRACKING_STD", d)]);
    const qui = DS.flatMap((station) => ["SIC", "STD"].map((tipo): FileArchivio => ({ hash: station + tipo, nome: `${station}_${tipo}.xlsx`, caricatoIl: "2026-12-04T10:00:00.000Z", kind: "TRACKING", tipo, station, mesi: [MESE] })));
    const r = (sito: "leggo" | "errore" | "ok", l: FileArchivio[]) => rispostaArchivio({ sito, leggibili: s([], l), registro: s(quattro, l), nomeMese: "dicembre 2026" });
    expect(r("ok", qui)).toEqual({ testo: "I tracking di dicembre 2026 ci sono tutti.", tono: "ok", pronti: true });
    // uno è scritto nel registro ma non è più sul sito: niente verde, e si dice
    expect(nonPiuQui(s([], qui.slice(0, 3)), s(quattro, qui.slice(0, 3)))).toBe(1);
    expect(r("ok", qui.slice(0, 3))).toEqual({ testo: "Manca ancora un tracking di dicembre 2026: somministrati (STD) di DER2. Un file del mese risulta caricato in passato, ma adesso sul sito non c'è più: i controlli non lo possono leggere.", tono: "manca", pronti: false });
    // prima della risposta del sito, e se non risponde: mai «passa alla verifica»
    expect(r("leggo", qui)).toEqual({ testo: "Controllo i file sul sito…", tono: "attesa", pronti: false });
    expect(r("errore", qui)).toMatchObject({ tono: "avviso", pronti: false });
    expect(r("errore", qui).testo).toMatch(/vedo solo i file di questo PC/);
  });

  it("l'archivio: file, station nostre, mesi e ultimo caricamento; senza file l'ultimo non c'è", () => {
    const s = sintesiArchivio(LOCALI, new Set(["a", "b"]), DS);
    // DVN5 è nel CSV ma non è una delle nostre station
    expect(s).toMatchObject({ file: 3, sulSito: 2, station: 2, mesi: ["2026-11", "2026-12"] });
    expect(s.ultimo).toEqual({ nome: "amazon_der2.csv", caricatoIl: "2026-12-05T08:30:00.000Z", hash: "b" });
    expect(s.perTipo).toEqual([{ tipo: "CSV Amazon", file: 1 }, { tipo: "Tracking SIC", file: 1 }, { tipo: "Tracking STD", file: 1 }]);
    expect(sintesiArchivio([], new Set(), DS)).toMatchObject({ file: 0, sulSito: 0, station: 0, mesi: [], ultimo: null });
  });

  it("l'elenco si ordina per nome (com'è) o dal più recente, senza toccare l'originale", () => {
    expect(ordinaFile(LOCALI, "nome")).toBe(LOCALI);
    expect(ordinaFile(LOCALI, "recenti").map((f) => f.hash)).toEqual(["b", "a", "c"]);
    expect(LOCALI.map((f) => f.hash)).toEqual(["a", "b", "c"]);
  });

  it("i giorni scritti corti", () => {
    expect(elencoGiorni([3, 7])).toBe("3, 7");
    expect(elencoGiorni([1, 2, 3, 4, 5], 3)).toBe("1, 2, 3 e altri 2");
  });

  it("la pagina tiene le ancore a cui portano le altre pagine e riceve i file portati da Caricamenti", () => {
    const pagina = readFileSync("src/app/(app)/presenze/archivio/ArchivioClient.tsx", "utf8");
    for (const id of ["csv-amazon", "cosa-manca", "file"]) expect(pagina).toContain(`<Esplodi id="${id}"`);
    expect(pagina).toContain("ZONA_PRESENZE");
    expect(pagina).toContain("Trascina qui i file");
    // la griglia dei giorni non è una tabella: sul telefono diventerebbe una scheda per station con una riga per giorno
    const grigliaTsx = pagina.slice(pagina.indexOf("function Griglia("), pagina.indexOf("function CsvDelMese("));
    expect(grigliaTsx).not.toContain("<table");
  });
});

describe("Presenze → Configurazione, sintesi in testa", () => {
  it("conta referenti, dispatcher, addetti ai mezzi e giustificativi, attivi e disattivati a parte", () => {
    const s = sintesiConfigurazione(
      ["DER1", "DER2", "DLO2"],
      [{ station: "DER1", nome: "Persona Uno" }, { station: "DLO2", nome: "  " }, { station: "XXX9", nome: "Fuori" }],
      [{ ruolo: "DISPATCHER", attivo: true }, { ruolo: "DISPATCHER", attivo: false }, { ruolo: "MEZZI", attivo: true }, { ruolo: "MEZZI", attivo: true }],
      [{ attivo: true }, { attivo: true }, { attivo: false }],
    );
    expect(s).toEqual({
      conReferente: 1, senzaReferente: ["DER2", "DLO2"], dispatcherAttivi: 1, dispatcherSpenti: 1, mezziAttivi: 2, mezziSpenti: 0,
      giustificativiAttivi: 2, giustificativiSpenti: 1,
    });
  });

  it("le sezioni hanno i loro id e i moduli usano le stesse azioni", () => {
    const pagina = readFileSync("src/app/(app)/presenze/configurazione/page.tsx", "utf8");
    for (const id of ["referenti", "dispatcher", "giustificativi"]) expect(pagina).toContain(`<Esplodi id="${id}"`);
    for (const azione of ["salvaReferenti", "aggiungiDispatcher", "attivaDispatcher", "eliminaDispatcher", "aggiungiGiustificativo", "attivaGiustificativo", "eliminaGiustificativo"]) expect(pagina).toContain(`action={${azione}`);
    for (const campo of ["cognome", "nome", "station", "ruolo", "codice", "descrizione"]) expect(pagina).toContain(`name="${campo}"`);
  });
});
