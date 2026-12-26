import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { fraseFatture } from "@/app/(app)/fatture-amazon/sintesi";
import { stationIntere } from "@/app/(app)/presenze/verifica/sintesi";
import { avvisoRmpp } from "@/app/(app)/carburante-telepass/telepass/sintesi";
import { caselleDeiGiorni, chiaveAssente, CASELLE, ultimiGiorniAttesi, type Casella } from "@/domain/gls/fileGls";
import { statoOreSalvate } from "@/domain/presenze/oreSalvate";
import { limiteVerifica, verificheSalvate } from "@/domain/presenze/verificheSalvate";
import { statoElaborazione } from "@/domain/telepass/elaborazione";
import { completato, cosaResta, daFare, meseDelleVerifiche, percorsoConsuntivo, percorsoCostiFineMese, percorsoFatture, percorsoFileGls, percorsoGiro, percorsoPresenze, percorsoTelepass, prossimo, stati } from "@/domain/percorsi/percorso";

const s = (p: { passi: { id: string; stato: string }[] }) => p.passi.map((x) => `${x.id}:${x.stato}`).join(" ");
const passo = (p: { passi: { id: string; nota?: string; href?: string }[] }, id: string) => p.passi.find((x) => x.id === id)!;
const leggi = (f: string) => readFileSync(f, "utf8");

describe("percorsi a binario", () => {
  it("il primo obbligatorio non fatto è 'ora', i facoltativi non bloccano", () => {
    const p = stati([{ id: "a", titolo: "", fatto: true }, { id: "b", titolo: "", fatto: false, facoltativo: true }, { id: "c", titolo: "", fatto: false }, { id: "d", titolo: "", fatto: false }]);
    expect(p.map((x) => x.stato)).toEqual(["fatto", "facoltativo", "ora", "dopo"]);
  });
  it("un passo facoltativo non entra nel conto dei passi, nemmeno quando è fatto", () => {
    const p = { id: "x", titolo: "x", passi: stati([{ id: "a", titolo: "", fatto: true, facoltativo: true }, { id: "b", titolo: "", fatto: true }, { id: "c", titolo: "", fatto: false }]) };
    expect(daFare([p])[0]).toMatchObject({ fatti: 1, obbligatori: 2, completo: false });
  });
});

describe("costi", () => {
  const base = { mese: "2026-10", oggi: "2026-11-20", anagraficaEtaMesi: 2, aditMesePrec: true, mogVersione: "2026-11-01", stimaStd: true, stimaSic: true };
  it("senza ADIT del mese prima il passo da fare è l'ADIT; tutto salvato = completato", () => {
    const a = percorsoCostiFineMese({ ...base, aditMesePrec: false, stimaStd: false, stimaSic: false });
    expect([prossimo(a)!.id, prossimo(a)!.href]).toEqual(["adit", "/costi/consuntivo#carica"]);
    const b = percorsoCostiFineMese(base);
    expect([prossimo(b), completato(b)]).toEqual([null, true]);
    expect(s(percorsoCostiFineMese({ ...base, anagraficaEtaMesi: 5, stimaSic: false }))).toBe("anagrafica:ora adit:fatto mog:fatto stima-std:fatto stima-sic:dopo teams:facoltativo");
  });
  it("il file MOG vecchio, o mai caricato, si vede ma non ferma la chiusura", () => {
    const vecchio = percorsoCostiFineMese({ ...base, mogVersione: "2026-10-01" });
    expect(s(vecchio)).toContain("mog:facoltativo"); expect(completato(vecchio)).toBe(true);
    expect(passo(vecchio, "mog").nota).toBe("del 01/10/2026");
    expect(passo(percorsoCostiFineMese({ ...base, mogVersione: null }), "mog").nota).toBe("nessun file caricato");
  });
  it("consuntivo: ADIT, poi riconciliazione STD, poi payroll, poi SIC; il Report ore non riapre un mese chiuso", () => {
    const x = { mese: "2026-09", aditMese: true, reportOre: false, payrollMeseSucc: false, ricStd: true, ricSic: false };
    expect(prossimo(percorsoConsuntivo(x))!).toMatchObject({ id: "payroll", href: "/costi/consuntivo#carica" });
    expect(completato(percorsoConsuntivo({ ...x, payrollMeseSucc: true, ricSic: true }))).toBe(true);
    // solo i passi che caricano portano alla zona del file
    expect(percorsoConsuntivo(x).passi.filter((p) => p.href?.endsWith("#carica")).map((p) => p.id)).toEqual(["adit", "report-ore", "payroll"]);
  });
  it("la zona del Consuntivo tiene il titolo che usa «Portalo lì»", () => {
    const titolo = "Trascina qui la fattura ADIT o i Costi del personale PS";
    expect(leggi("src/app/(app)/costi/consuntivo/ConsuntivoClient.tsx")).toContain(`titolo="${titolo}"`);
    expect(leggi("src/domain/riconosciFile.ts")).toContain(titolo);
  });
});

describe("fatture", () => {
  it("il primo passo è fatto con le fatture della settimana; prendere le righe è facoltativo e resta detto finché aspettano", () => {
    const p = percorsoFatture({ importateSettimana: 0, ultima: "2026-12-14", inAttesa: 0 });
    expect(prossimo(p)!.id).toBe("importa");
    expect(p.passi.map((x) => x.id)).toEqual(["importa", "file"]);
    const q = percorsoFatture({ importateSettimana: 12, ultima: "2026-12-14", inAttesa: 1 });
    expect(s(q)).toBe("importa:fatto file:facoltativo"); expect(completato(q)).toBe(true);
    expect(cosaResta(q)).toEqual(["1 fattura da copiare nel tuo Excel"]);
    expect(passo(q, "importa").nota).toBe("ultima fattura del 14/12/2026");
    expect(s(percorsoFatture({ importateSettimana: 12, ultima: null, inAttesa: 0 }))).toBe("importa:fatto file:fatto");
  });
  it("la frase in testa dice quante aspettano, e mai «niente da fare»", () => {
    expect(fraseFatture({ ultimo: "INV-X-0000012", inAttesa: 3 })).toEqual({ testo: "Nel sito ci sono le fatture fino alla INV-X-0000012. Se tieni anche il tuo Excel, ne hai 3 da copiare lì.", daPrendere: true });
    expect(fraseFatture({ ultimo: "INV-X-0000012", inAttesa: 1 }).testo).toContain("ne hai una da copiare lì");
    expect(fraseFatture({ ultimo: "INV-X-0000012", inAttesa: 0 })).toEqual({ testo: "Nel sito ci sono le fatture fino alla INV-X-0000012. Dal giro del portale non ne è arrivata nessuna da copiare.", daPrendere: false });
    expect(fraseFatture({ ultimo: null, inAttesa: null })).toEqual({ testo: "Non riesco a leggere se ce ne sono di nuove. Ricarica la pagina.", daPrendere: false });
  });
});

describe("presenze", () => {
  const ST = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
  const tutti = ST.flatMap((station) => ["SIC", "STD"].map((tipo) => ({ station, tipo })));
  const ore = (n: number) => statoOreSalvate(tutti.slice(0, n).map((x) => ({ station: x.station, gruppo: x.tipo })), ST);
  const base = { mese: "2026-11", stations: ST, file: tutti, verifiche: { stations: ST, ultima: "2026-12-01", finoA: "2026-11-30" }, richiesteAperte: [], meseFine: "2026-11", oreSalvate: ore(14), zucchettiSalvato: true };
  const fatte = (stations: string[], ultima: string | null = "2026-12-01") => ({ stations, ultima, finoA: "2026-11-30" });
  it("nessun passo aspetta più un controllo settimanale salvato (titolare 24/12/2026)", () => {
    const p = percorsoPresenze(base);
    expect(s(p)).toBe("archivio:fatto verifica:fatto ore:fatto fine-mese:fatto");
    expect(leggi("src/lib/percorsi.ts")).not.toMatch(/SETTIMANALE|presenzeRisultato/);
    expect([completato(p), daFare([p])[0].obbligatori]).toEqual([true, 4]);
  });
  it("la verifica di un operations vale per le sue station: per le altre manca", () => {
    const p = percorsoPresenze({ ...base, verifiche: fatte(["DER1", "DLO5", "DVN1", "DLO5"]) });
    expect(prossimo(p)).toMatchObject({ id: "verifica", nota: "mancano DER2, DLO2, DLO4 e DLZ2 fino al 30/11", href: "/presenze/verifica?mese=2026-11" });
    // più verifiche sommate coprono tutte
    expect(passo(percorsoPresenze({ ...base, verifiche: fatte(["DER1", "DLO5", "DVN1", "DER2", "DLO2", "DLO4", "DLZ2"]) }), "verifica")).toMatchObject({ stato: "fatto", nota: "l'ultima il 01/12/2026" });
    expect(passo(percorsoPresenze({ ...base, verifiche: fatte([], null) }), "verifica").nota).toBe("nessuna station ancora verificata per intero fino al 30/11");
    // prima della prima domenica del mese non si nomina un giorno del mese prima
    expect(passo(percorsoPresenze({ ...base, mese: "2026-12", verifiche: { stations: ST.slice(1), ultima: "2026-12-03", finoA: "2026-11-29" } }), "verifica").nota).toBe("manca DER1");
  });
  it("mese finito: vale solo una verifica arrivata alla fine del mese, non quella di metà mese", () => {
    const v = (salvataIl: string, stations: string[], x: { finoA?: string; intere?: string[] } = {}) => ({ salvataIl, stations, ...x });
    expect(limiteVerifica("2026-11", "2026-12-01")).toBe("2026-11-30");
    expect(verificheSalvate([v("2026-11-10", ST, { finoA: "2026-11-08" })], "2026-11", "2026-12-01")).toEqual({ stations: [], ultima: null, finoA: "2026-11-30" });
    // anche se il 10 si era chiesto di controllare fino al 30
    expect(verificheSalvate([v("2026-11-10", ST, { finoA: "2026-11-30" })], "2026-11", "2026-12-01").stations).toEqual([]);
    // più verifiche sommate; quella che si ferma al 29 non basta
    const r = verificheSalvate([v("2026-12-02", ["DER1"], { finoA: "2026-11-30" }), v("2026-12-03", ["DLO5", "DVN1"], { finoA: "2026-11-30" }), v("2026-12-04", ["DLO4"], { finoA: "2026-11-29" })], "2026-11", "2026-12-04");
    expect(r).toEqual({ stations: ["DER1", "DLO5", "DVN1"], ultima: "2026-12-03", finoA: "2026-11-30" });
    // le righe di prima, senza il giorno: valgono quelle salvate a mese finito
    expect(verificheSalvate([v("2026-11-30", ["DER1"]), v("2026-12-01", ["DER2"])], "2026-11", "2026-12-04").stations).toEqual(["DER2"]);
  });
  it("mese in corso: si riapre ogni lunedì, finché la settimana finita non è controllata", () => {
    const fatta = [{ salvataIl: "2026-12-14", stations: ST, intere: ST, finoA: "2026-12-13" }];
    expect([limiteVerifica("2026-12", "2026-12-20"), limiteVerifica("2026-12", "2026-12-21"), limiteVerifica("2026-12", "2026-12-24")]).toEqual(["2026-12-13", "2026-12-20", "2026-12-20"]);
    expect(verificheSalvate(fatta, "2026-12", "2026-12-20").stations).toEqual(ST);
    expect(verificheSalvate(fatta, "2026-12", "2026-12-21").stations).toEqual([]);
  });
  it("una station a cui manca un tracking o i pacchi non conta, anche se la verifica l'ha toccata", () => {
    const l = (station: string, x = {}) => ({ station, sic: true, std: true, amazon: true, pacchiFinoAl: "2026-11-30", ...x });
    const intere = stationIntere([l("DER1"), l("DLO4", { std: false, amazon: false, pacchiFinoAl: null }), l("DER2", { amazon: false, pacchiFinoAl: null }), l("DLO2", { pacchiFinoAl: "2026-11-10" })], "2026-11-30");
    expect(intere).toEqual(["DER1"]);
    expect(verificheSalvate([{ salvataIl: "2026-12-01", stations: ["DER1", "DLO4", "DER2", "DLO2"], intere, finoA: "2026-11-30" }], "2026-11", "2026-12-01").stations).toEqual(["DER1"]);
    // Natale, Santo Stefano e domenica in fila non sono pacchi che mancano
    expect(stationIntere([l("DER1", { pacchiFinoAl: "2026-12-24" })], "2026-12-27")).toEqual(["DER1"]);
    expect(stationIntere([l("DER1", { pacchiFinoAl: "2026-12-23" })], "2026-12-27")).toEqual([]);
    // la pagina le manda e il registro le tiene
    expect(leggi("src/app/(app)/presenze/verifica/VerificaClient.tsx")).toContain("intere: stationIntere(letto, a)");
    expect(leggi("src/app/(app)/presenze/actions.ts")).toContain("meta: { mese, stations, finoA, ...(intere ? { intere } : {})");
  });
  it("undici combinazioni su quattordici non sono le ore del mese salvate", () => {
    const p = percorsoPresenze({ ...base, oreSalvate: ore(11), zucchettiSalvato: false });
    expect(prossimo(p)).toMatchObject({ id: "ore", nota: "mancano 3 su 14: DLZ2 somministrati, DVN1 dipendenti e DVN1 somministrati" });
    expect(passo(p, "fine-mese")).toMatchObject({ stato: "dopo", nota: "è fatto quando premi «Salva il controllo»" });
    // il controllo salvato non fa verdi le ore, e viceversa
    expect(s(percorsoPresenze({ ...base, oreSalvate: ore(11) }))).toContain("ore:ora fine-mese:fatto");
    expect(s(percorsoPresenze({ ...base, zucchettiSalvato: false }))).toContain("ore:fatto fine-mese:ora");
  });
  it("i file: dice quali tracking mancano, i primi tre se sono tanti", () => {
    expect(prossimo(percorsoPresenze({ ...base, file: tutti.slice(1) }))).toMatchObject({ id: "archivio", nota: "manca 1 su 14: DER1 dipendenti", href: "/presenze/archivio?mese=2026-11" });
    expect(prossimo(percorsoPresenze({ ...base, file: tutti.slice(0, 2) }))!.nota).toBe("mancano 12 su 14: DER2 dipendenti, DER2 somministrati, DLO2 dipendenti e altri 9");
    expect(prossimo(percorsoPresenze({ ...base, file: [] }))!.nota).toBe("mancano 14 su 14");
  });
  it("le richieste aperte non fermano, ma non spariscono", () => {
    const p = percorsoPresenze({ ...base, richiesteAperte: [{ mese: "2026-12", n: 1 }, { mese: "2026-11", n: 3 }] });
    expect(completato(p)).toBe(true);
    expect(cosaResta(p)).toEqual(["3 richieste di novembre 2026 ancora aperte nella verifica, 1 richiesta di dicembre 2026 ancora aperta nella verifica"]);
    expect(daFare([p])[0].resta).toHaveLength(1);
    // sul telefono la fascia sparisce solo quando non resta niente
    expect(leggi("src/components/Percorso.tsx")).toContain('p.nonSo || resta.length ? "border-line bg-surface" : `border-ok/30 bg-ok-soft ${piu && aperto ? "" : "max-sm:hidden"}`');
  });
  it("file e verifica: il mese scorso finché il suo Fine mese non è salvato tutto, poi quello in corso", () => {
    const m = { meseScorso: "2026-11", meseInCorso: "2026-12" };
    expect(meseDelleVerifiche({ ...m, oreSalvate: ore(13), zucchettiSalvato: true })).toBe("2026-11");
    expect(meseDelleVerifiche({ ...m, oreSalvate: ore(14), zucchettiSalvato: false })).toBe("2026-11");
    expect(meseDelleVerifiche({ ...m, oreSalvate: ore(14), zucchettiSalvato: true })).toBe("2026-12");
  });
  it("le schede hanno la stessa fila: i tre passi, poi il controllo settimanale, che non è un passo", () => {
    const t = leggi("src/app/(app)/presenze/PresenzeTabs.tsx");
    const righe = [...t.matchAll(/\{ href: "[^"]+", label: "([^"]+)" \}/g)].map((x) => x[1]);
    expect(righe.slice(0, 5)).toEqual(["1. Archivio file", "2. Verifica tracking", "3. Fine mese", "Controllo settimanale (facoltativo)", "GLS"]);
  });
});

describe("Telepass", () => {
  const base = { mese: "2026-11", oggi: "2026-12-10", anagrafiche: { telepass: "2026-12-03", fuelcard: "2026-08-01" }, telepass: statoElaborazione({ il: "2026-12-04T09:00:00Z" }, 2026, 11), q8: statoElaborazione("DA_FARE", 2026, 11) };
  it("le anagrafiche non fermano gli altri passi, e si vede la data di tutte e due", () => {
    const p = percorsoTelepass(base);
    expect(s(p)).toBe("anagrafiche:facoltativo telepass:fatto q8:ora");
    expect(passo(p, "anagrafiche").nota).toBe("Telepass del 03/12/2026, fuel card del 01/08/2026");
    expect(passo(p, "q8").nota).toBe("sta in Soldi → Gasolio → Spesa Q8 del mese");
    expect(daFare([p])[0]).toMatchObject({ fatti: 1, obbligatori: 2 });
  });
  it("un'elaborazione salvata prima della fine del mese va rifatta, come dice Stato del mese", () => {
    const presto = statoElaborazione({ il: "2026-11-20T09:00:00Z" }, 2026, 11), p = percorsoTelepass({ ...base, telepass: presto, q8: presto });
    expect(prossimo(p)).toMatchObject({ id: "telepass", nota: "caricato il 20/11/2026, prima della fine del mese: va rifatto" });
    expect(passo(p, "q8").nota).toMatch(/^caricato il 20\/11\/2026, prima della fine del mese: va rifatto; sta in Soldi/);
  });
  it("sono aggiornate solo se lo sono tutte e due", () => {
    expect(passo(percorsoTelepass({ ...base, anagrafiche: { telepass: "2026-12-03", fuelcard: "2026-12-01" } }), "anagrafiche")).toMatchObject({ stato: "fatto" });
    expect(passo(percorsoTelepass({ ...base, anagrafiche: { telepass: "2026-12-03", fuelcard: null } }), "anagrafiche")).toMatchObject({ stato: "facoltativo", nota: "Telepass del 03/12/2026, fuel card mai caricata" });
  });
  it("senza il file RMPP si avvisa e si chiede; con il file niente", () => {
    expect(avvisoRmpp("C'È", "Novembre 2026")).toBeNull();
    const a = avvisoRmpp("MANCA", "Novembre 2026")!;
    expect(a.riga).toContain("RMPP di novembre 2026: non caricato"); expect(a.domanda).toContain("Salvo senza?");
    // lettura non riuscita: non dice che il file manca
    const n = avvisoRmpp("NON_LETTO", "Novembre 2026")!;
    expect(n.riga).toBe("Non riesco a leggere se il file RMPP di novembre 2026 c'è: ricarica la pagina prima di salvare.");
    expect(n.riga + n.domanda).not.toMatch(/non caricato|Manca/);
    expect(leggi("src/app/(app)/carburante-telepass/dati.ts").split("export async function rmppSalvati")[1]).toMatch(/catch \{\s*return null;/);
  });
});

describe("i lavori di ogni giorno", () => {
  it("il giro: da fare con l'orario, fatto con l'ora", () => {
    const no = percorsoGiro({ orario: "14:00", fattoAlle: null }), si = percorsoGiro({ orario: "14:00", fattoAlle: "14:32" });
    expect([no.titolo, prossimo(no)!.href]).toEqual(["Giro del portale di oggi (dalle 14:00)", "/portale-amazon"]);
    // Da fare, per un lavoro finito, scrive solo il titolo: l'ora sta lì
    expect([completato(si), daFare([si])[0].titolo]).toEqual([true, "Giro del portale di oggi, fatto alle 14:32"]);
  });

  const FESTIVI = new Set(["2030-12-25", "2030-12-26", "2031-01-01", "2031-01-06"]);
  const presenti = (giorni: string[], tranne: [string, Casella][] = []) => Object.fromEntries(CASELLE.map((c) => [c, new Set(giorni.filter((g) => !tranne.some(([d, t]) => d === g && t === c)))])) as Record<Casella, Set<string>>;
  it("file GLS: solo gli ultimi 7 giorni attesi, anche a cavallo di due mesi e di due anni", () => {
    // giovedì 9 gennaio 2031: fuori domeniche, sabati senza file, Capodanno e Epifania
    expect(ultimiGiorniAttesi("2031-01-09", new Set(), FESTIVI)).toEqual(["2030-12-27", "2030-12-30", "2030-12-31", "2031-01-02", "2031-01-03", "2031-01-07", "2031-01-08"]);
    // il primo del mese si guarda ancora il mese prima
    expect(ultimiGiorniAttesi("2031-04-01", new Set(), new Set()).at(-1)).toBe("2031-03-31");
  });
  it("sabato e «non c'è» non mancano; quello che manca dice quanti file e di che giorni", () => {
    const giorni = ["2030-12-12", "2030-12-13", "2030-12-14"], SAB = "2030-12-14"; // il 14 è un sabato
    const sabato = CASELLE.filter((c) => !["MANDATO", "LOG_GIORNALIERO", "REPORT_GIORNALIERO"].includes(c)).map((c): [string, Casella] => [SAB, c]);
    expect(completato(percorsoFileGls(caselleDeiGiorni(giorni, presenti(giorni, sabato))))).toBe(true);
    const buchi: [string, Casella][] = [["2030-12-12", "CONSEGNE"], ["2030-12-13", "MANDATO"], ["2030-12-13", "RITIRI_ORARIO"]];
    const p = percorsoFileGls(caselleDeiGiorni(giorni, presenti(giorni, [...sabato, ...buchi])));
    expect(prossimo(p)).toMatchObject({ nota: "mancano 3 file, dal 12/12 al 13/12", href: "/gls/file?mese=2030-12#manca" });
    const segnati = new Set([chiaveAssente("2030-12-13", "MANDATO"), chiaveAssente("2030-12-13", "RITIRI_ORARIO")]);
    expect(prossimo(percorsoFileGls(caselleDeiGiorni(giorni, presenti(giorni, [...sabato, ...buchi]), segnati)))!.nota).toBe("manca 1 file, del 12/12");
  });
});

describe("passi e avvisi solo dove servono", () => {
  it("niente passi di Amazon nelle pagine di GLS, in Ferie e nelle impostazioni delle presenze", () => {
    const costi = leggi("src/app/(app)/costi/layout.tsx"), presenze = leggi("src/app/(app)/presenze/layout.tsx");
    expect(costi).toContain('<SePagina inizia={["/costi/gls", "/costi/ferie"]} allora={null}');
    // l'avviso della tariffa di trasferta di GLS resta, per intero
    expect(costi).toContain('<SePagina inizia={["/costi/gls"]} allora={<Avvisi avvisi={avvisi.filter((a) => a.id === "tar-TRASFERTA_GLS")} />}');
    expect(presenze).toContain('<SePagina inizia={["/presenze/gls", "/presenze/configurazione", "/presenze/settimanale"]} allora={null}');
  });
  it("i passi stanno solo dove si fa quel lavoro: sulle altre pagine venivano prima della risposta (26/12/2026)", () => {
    const di = (f: string) => leggi(`src/app/(app)/${f}/layout.tsx`).replace(/\s+/g, " "), costi = di("costi");
    expect(di("gls")).toContain('<SuPagine solo={["/gls/file"]}><PercorsoGls /></SuPagine>');
    expect(di("costi/gls")).toContain('<SuPagine solo={["/costi/gls"]}><PercorsoGls /></SuPagine>');
    expect(costi).toMatch(/<SuPagine solo=\{\["\/costi\/fine-mese"\]\}> <PrimaVolta .*? \{passiDi\("costi-fine-mese"\)\} <\/SuPagine>/);
    expect(costi).toContain('<SuPagine solo={["/costi/consuntivo"]}>{passiDi("costi-consuntivo")}</SuPagine>');
    expect(costi).toContain('<SuPagine solo={["/costi/meta-mese"]}><Percorso p={stimaMeta} /></SuPagine>');
    expect(di("carburante-telepass")).toMatch(/<SuPagine solo=\{\["\/carburante-telepass\/telepass", "\/carburante-telepass\/q8"\]\}> <PrimaVolta/);
    // gli avvisi dei costi restano su tutte le schede, e il file CDL vecchio si dice sempre: il passo che lo ripeteva non è più lì
    expect(costi).toContain("<AvvisiCosti "); expect(costi).toContain('...(vecchia ? [{ id: "cdl-vecchia"');
  });
  it("Da fare non dice «tutto fatto» senza dire che cosa, e dice i lavori che non riesce a leggere", () => {
    const t = leggi("src/app/(app)/home/page.tsx");
    expect(t).not.toContain("Tutto fatto per questa settimana"); expect(t).toContain("Questi lavori sono tutti fatti:"); expect(t).toContain("Non riesco a leggere a che punto");
    // i due lavori di ogni giorno solo a chi li può fare
    expect(t).toContain("puoGiro(user)"); expect(t).toContain("puoCaricareGls(user)");
  });
});
