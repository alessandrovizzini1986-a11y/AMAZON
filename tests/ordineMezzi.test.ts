import { describe, expect, it } from "vitest";
import { passiCensimento } from "@/app/(app)/telefoni/censimento/sintesi";
import { fraseMese, statoElaborazione } from "@/app/(app)/carburante-telepass/sintesi";
import { fraseNotti } from "@/app/(app)/telematica/furgoni-casa/sintesi";
import { datiMancanti, fileQ8Corto, fraseCarburante } from "@/app/(app)/telematica/carburante/sintesi";
import { ultimoCaricamento } from "@/domain/telefoni/censimentoSim";
import { fraseCosti, riassuntoConteggio, totaliPerAppalto, type RigaConfronto } from "@/domain/flotta/costiMese";
import { esitoCollegamento, fraseCollegamento } from "@/domain/telematicaProva";

// Ordine del sito, 23/12/2026: le frasi in testa alle pagine di Mezzi, telematica e telefoni. Dati inventati.

describe("censimento SIM: i passi", () => {
  const q = (compilati: number[], x: { ultimo?: string | null; soglia?: string | null } = {}) => ({
    ultimo: x.ultimo === undefined ? "2027-06-20T10:00:00.000Z" : x.ultimo, giro: { soglia: x.soglia ?? null },
    schede: compilati.map((c) => ({ numeri: 10, compilati: c })), candidate: Array.from({ length: 7 }),
  });
  it("senza file caricati il numero delle SIM senza padrone manca, non è «tutte»", () => {
    expect(passiCensimento(q([0, 0], { ultimo: null }))).toEqual({ caricatoIl: null, schede: { complete: 0, tutte: 2, finite: false }, senzaPadrone: null, provvisorio: false });
  });
  it("provvisorio finché manca una scheda, poi definitivo", () => {
    expect(passiCensimento(q([10, 4]))).toMatchObject({ schede: { complete: 1, tutte: 2, finite: false }, senzaPadrone: 7, provvisorio: true });
    expect(passiCensimento(q([10, 10]))).toMatchObject({ schede: { complete: 2, finite: true }, senzaPadrone: 7, provvisorio: false });
  });
  it("un file del giro di prima non vale per questo giro, anche se qualche numero è già cessato", () => {
    expect(passiCensimento(q([1, 0], { ultimo: "2027-01-10T10:00:00.000Z", soglia: "2027-05-31" }))).toMatchObject({ caricatoIl: null, senzaPadrone: null, provvisorio: false });
  });
  it("una riga nata solo da un passo su una SIM non è un file caricato", () => {
    const d = (g: string) => new Date(`${g}T10:00:00Z`);
    expect(ultimoCaricamento([{ uso: null, caricatoIl: d("2027-06-20") }])).toBeNull();
    const ultimo = ultimoCaricamento([{ uso: "ASSEGNATO", caricatoIl: d("2027-01-10") }, { uso: null, caricatoIl: d("2027-06-20") }]);
    expect(ultimo).toEqual(d("2027-01-10"));
    expect(passiCensimento(q([1, 0], { ultimo: ultimo!.toISOString(), soglia: "2027-05-31" }))).toMatchObject({ caricatoIl: null, senzaPadrone: null });
  });
  it("nessuna SIM nel sito: le schede non sono «tutte complete»", () => {
    expect(passiCensimento(q([])).schede).toEqual({ complete: 0, tutte: 0, finite: false });
  });
});

describe("costo dei furgoni: la risposta in testa", () => {
  const blocco = (etichetta: string, canone: number, mezzi: number | null = 1) => ({ etichetta, dati: { totale: { canone, mezzi } as RigaConfronto } });
  const blocchi = [blocco("AMAZON", 123456.7), blocco("GLS", 4321.2)];
  it("Amazon e GLS sono due cifre, mai sommate; «costano» solo nel mese in corso", () => {
    expect(fraseCosti({ nome: "dicembre 2026", corrente: true, fonte: "ADESSO", blocchi })).toBe("A dicembre 2026 i furgoni costano 123.457 € per Amazon e 4.321 € per GLS.");
    expect(fraseCosti({ nome: "agosto 2026", corrente: false, fonte: "SITO", blocchi })).toBe("Ad agosto 2026 i furgoni sono costati 123.457 € per Amazon e 4.321 € per GLS.");
  });
  it("senza dati niente frase; un appalto senza niente nel mese non compare come zero", () => {
    expect(fraseCosti({ nome: "gennaio 2025", corrente: false, fonte: "NESSUNO", blocchi: [] })).toBeNull();
    expect(totaliPerAppalto([blocco("AMAZON", 100, null), blocco("GLS", 0, null)])).toEqual([{ nome: "Amazon", euro: "100 €" }]);
  });
  it("il riassunto di «come li conto» dice solo quello che c'è", () => {
    expect(riassuntoConteggio({ parziali: 3, spostati: 1, senzaCanone: 2 })).toBe("3 contano solo in parte · 1 spostato tra GLS e Amazon · 2 senza canone");
    expect(riassuntoConteggio({ parziali: 0, spostati: 0, senzaCanone: 0 })).toBe("ogni mezzo paga i giorni in cui è a noleggio");
  });
});

describe("Telepass e carburante: lo stato del mese", () => {
  const il = (g: string) => ({ il: `${g}T09:00:00.000Z` });
  const base = { anno: 2026, mese: 11, telepass: il("2026-12-05"), q8: il("2026-12-07"), anomalie: 0 };
  it("sì, no e anomalie", () => {
    expect(fraseMese({ ...base, q8: "DA_FARE" })).toBe("No, novembre 2026 non è ancora completo: Telepass fatto il 05/12/2026, gasolio da fare.");
    expect(fraseMese(base)).toBe("Sì, novembre 2026 è fatto: Telepass fatto il 05/12/2026, gasolio fatto il 07/12/2026.");
    expect(fraseMese({ ...base, anomalie: 4 })).toContain("ma restano 4 cose da sistemare");
  });
  it("se la lettura non riesce non risponde «no»", () => {
    expect(fraseMese({ ...base, telepass: "NON_LETTA", q8: "NON_LETTA" })).toBe("Non te lo so dire: non riesco a leggere Telepass e gasolio. Riprova tra poco.");
    expect(fraseMese({ ...base, q8: "NON_LETTA" })).toContain("non riesco a leggere gasolio.");
  });
  it("un'elaborazione fatta prima della fine del mese non è un «sì»", () => {
    expect(fraseMese({ ...base, telepass: il("2026-11-20") })).toBe("No, novembre 2026 non è ancora completo: Telepass fatto il 20/11/2026, prima della fine del mese (va rifatto con il file intero), gasolio fatto il 07/12/2026.");
    // le 23:30 UTC del 30 novembre a Roma sono già il 1° dicembre
    expect(statoElaborazione({ il: "2026-11-30T23:30:00.000Z" }, 2026, 11)).toEqual({ stato: "FATTO", il: "01/12/2026" });
    expect(statoElaborazione(il("2027-01-04"), 2026, 12)).toMatchObject({ stato: "FATTO" });
  });
});

describe("collegamento GPS: il sito entra?", () => {
  const riga = (chiamata: string, ok: boolean, errore: string | null = null) => ({ chiamata, ok, errore, eseguitaIl: "2026-12-20T08:00:00.000Z" });
  it("la risposta viene solo dall'accesso: una lettura non riuscita si dice a parte", () => {
    const e = esitoCollegamento([riga("/a", false, "ha risposto 500"), riga("login", true), riga("/b", true), riga("/c", true)]);
    expect(e).toMatchObject({ stato: "SI", letture: 3, nonRiuscite: 1, credenziali: false });
    expect(fraseCollegamento(e, "20/12/2026", true)).toBe("Sì, il sito entra. Una lettura su 3 non è riuscita.");
  });
  it("una prova vecchia dice com'era allora, mai un «sì» di adesso", () => {
    const e = esitoCollegamento([riga("login", true), riga("/a", true)]);
    expect(fraseCollegamento(e, "27/11/2026", false)).toBe("Il 27/11/2026 il sito entrava. Se entra ancora non lo so: premi «Prova il collegamento».");
  });
  it("accesso rifiutato: no, e le letture vecchie non si contano; Portali fornitori solo se mancano utente e password", () => {
    const no = esitoCollegamento([riga("login", false, "Il portale ha rifiutato utente o password."), riga("/a", true)]);
    expect(no).toMatchObject({ stato: "NO", nonRiuscite: null, credenziali: false });
    expect(fraseCollegamento(no, "20/12/2026", true)).toBe("No, il sito non entra. Il portale ha rifiutato utente o password.");
    expect(fraseCollegamento(no, "20/12/2026", false)).toBe("No: il 20/12/2026 il sito non è entrato. Il portale ha rifiutato utente o password.");
    expect(esitoCollegamento([riga("login", false, "La password salvata non si legge più: reinseriscila in Portali fornitori.")]).credenziali).toBe(true);
  });
  it("mai provato: non è un no", () => {
    expect(fraseCollegamento(esitoCollegamento([]), "20/12/2026", true)).toContain("Non provato");
  });
});

describe("furgoni a casa e carburante: prima la risposta", () => {
  it("notti da guardare e chi lo fa spesso; senza telematica non si dice «nessuno»", () => {
    expect(fraseNotti({ notti: 9, daVerificare: 3, recidivi: 1, letta: true })).toBe("3 notti da guardare, una persona lo fa spesso.");
    expect(fraseNotti({ notti: 9, daVerificare: 0, recidivi: 0, letta: true })).toBe("Nessuna notte da guardare, nessuno lo fa spesso.");
    expect(fraseNotti({ notti: 0, daVerificare: 0, recidivi: 0, letta: false })).toContain("Non te lo so dire");
  });
  const base = { mese: "novembre 2026", anomalie: 12, litriMancanti: 340.5, euroMancanti: 561.2, righe: 1000, nonVerificabili: 200, archiviate: 0, scelta: null, incompleto: null };
  it("righe, litri ed euro con la copertura nella stessa frase", () => {
    expect(fraseCarburante(base)).toBe("12 rifornimenti da guardare; 340,5 litri pagati e non entrati nel serbatoio, circa 561 €. Ho potuto verificare 800 rifornimenti su 1.000 (80%).");
    expect(fraseCarburante({ ...base, anomalie: 0, litriMancanti: 0, euroMancanti: 0 })).toBe("Nessun rifornimento da guardare tra quelli che ho potuto verificare: 800 su 1.000 (80%).");
  });
  it("con i dati incompleti lo dice per prima cosa; senza righe verificabili non risponde", () => {
    expect(fraseCarburante({ ...base, anomalie: 0, litriMancanti: 0, incompleto: "mancano giorni del GPS" })).toBe("I dati non sono completi (mancano giorni del GPS). Per ora: nessun rifornimento da guardare tra quelli che ho potuto verificare: 800 su 1.000 (80%).");
    expect(fraseCarburante({ ...base, righe: 5, nonVerificabili: 5 })).toBe("Non te lo so dire: i rifornimenti sono 5 e nessuno si può verificare.");
    expect(fraseCarburante({ ...base, righe: 0, nonVerificabili: 0 })).toBe("Per novembre 2026 non c'è ancora niente da confrontare.");
  });
  it("righe tutte archiviate o targa senza righe: il mese non è vuoto", () => {
    const zero = { ...base, anomalie: 0, litriMancanti: 0, euroMancanti: 0, righe: 0, nonVerificabili: 0 };
    expect(fraseCarburante({ ...zero, archiviate: 7, scelta: "la targa AB123CD" })).toBe("Nessun rifornimento da guardare: sono 7, tutti già chiusi.");
    expect(fraseCarburante({ ...zero, archiviate: 1 })).toBe("Nessun rifornimento da guardare: l'unico è già chiuso.");
    expect(fraseCarburante({ ...zero, scelta: "la targa AB123CD" })).toBe("Per la targa AB123CD a novembre 2026 non c'è niente da confrontare.");
    expect(fraseCarburante({ ...zero, scelta: "GLS", incompleto: "manca il file Q8 di GLS" })).toBe("I dati non sono completi (manca il file Q8 di GLS). Per ora: per GLS a novembre 2026 non c'è niente da confrontare.");
  });
  it("una riga sola", () => {
    const una = { ...base, righe: 1, litriMancanti: 0, scelta: "la targa AB123CD" };
    expect(fraseCarburante({ ...una, anomalie: 0, nonVerificabili: 1 })).toBe("Non te lo so dire: l'unico rifornimento non si può verificare.");
    expect(fraseCarburante({ ...una, anomalie: 1, nonVerificabili: 0 })).toBe("Un rifornimento da guardare. Ho potuto verificare un rifornimento su 1 (100%).");
  });
  it("il file Q8 che si ferma prima della fine del mese è un dato incompleto", () => {
    const c = (flotta: string, ultimoGiorno: string | null, x: { transazioni?: number; giorniScaricati?: number } = {}) => ({ flotta, q8: { transazioni: x.transazioni ?? 50, ultimoGiorno }, targa: { giorniScaricati: x.giorniScaricati ?? 30, giorniDaScaricare: 30 } });
    expect(datiMancanti([c("DER2", "2026-11-10"), c("GLS", "2026-11-29")], "2026-11", "2026-12-20")).toBe("il file Q8 di DER2 arriva solo al 10/11");
    expect(datiMancanti([c("DER2", "2026-11-30"), c("GLS", null, { transazioni: 0, giorniScaricati: 28 })], "2026-11", "2026-12-20")).toBe("manca il file Q8 di GLS, mancano giorni del GPS");
    expect(datiMancanti([c("DER2", "2026-11-28"), c("GLS", "2026-11-30")], "2026-11", "2026-12-20")).toBeNull();
    // a mese aperto un file fermo a ieri è normale
    expect(fileQ8Corto({ transazioni: 50, ultimoGiorno: "2026-11-10" }, "2026-11", "2026-11-12")).toBeNull();
    expect(fileQ8Corto({ transazioni: 50, ultimoGiorno: "2026-11-27" }, "2026-11", "2026-12-01")).toBe("2026-11-27");
  });
});
