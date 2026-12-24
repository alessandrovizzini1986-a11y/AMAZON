import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bottonePayroll, esitoPayroll, parteGlsNonSalvata, righePayroll, type PartiPayroll } from "@/app/(app)/costi/consuntivo/sintesi";
import { rispostaVerificaGls } from "@/app/(app)/presenze/gls/sintesi";
import { firmaTracking, statoTracking } from "@/domain/costi/trackingArchivio";
import { controlloBadgebox, type Badgebox } from "@/domain/gls/badgebox";
import type { PersonaGrigliaGls } from "@/domain/gls/presenze";
import { verificaGls, type GiornoGls, type Timbratura } from "@/domain/gls/verifica";
import { fraseZtl } from "@/domain/costi/fo";
import { STATIONS_COSTI } from "@/domain/costi/festivi";
import { STATION_ORDINE } from "@/lib/costi/stimaPersonale";

/** Un file, un posto solo dove caricarlo (ordine del sito, 24/12/2026). Dati inventati. */
const leggi = (p: string) => readFileSync(p, "utf8");

describe("payroll: un caricamento solo salva Amazon e GLS", () => {
  const amazon = { righe: 200, dipendenti: 80, totale: 1234.5 }, gls = { righe: 40, dipendenti: 1, totale: 99.9 }, niente = { righe: 0, dipendenti: 0, totale: 0 };
  const tutti: PartiPayroll = { amazon, gls };
  it("i due totali restano separati, nell'anteprima e nell'esito: la somma non si scrive mai", () => {
    const righe = righePayroll(tutti);
    expect(righe.map((r) => r.frase)).toEqual(["Amazon (CDC 5569): 1.234,50 €, 80 dipendenti.", "GLS (CDC 5565): 99,90 €, 1 dipendente."]);
    expect(esitoPayroll(tutti, "2031-03")).toBe("Costi del personale 03/2031: Amazon e GLS salvati. Amazon 1.234,50 €, GLS 99,90 €.");
    for (const x of [...righe.map((r) => r.frase), esitoPayroll(tutti, "2031-03"), bottonePayroll(tutti, "2031-03")]) expect(x).not.toContain("1.334,40");
  });
  it("il pulsante dice che cosa salva e per quale mese di paga", () => {
    expect(bottonePayroll(tutti, "2031-03")).toBe("Salva Costi del personale 03/2031, Amazon e GLS");
    expect(bottonePayroll({ amazon, gls: niente }, "2031-03")).toMatch(/solo Amazon$/);
    expect(bottonePayroll({ amazon: niente, gls }, "2031-03")).toMatch(/solo GLS$/);
    expect(bottonePayroll(tutti, "")).toBe("Salva Costi del personale, Amazon e GLS");
  });
  it("una parte che nel file non c'è si dice, prima e dopo, e il mese salvato non si tocca", () => {
    expect(righePayroll({ amazon, gls: niente })[1].frase).toBe("GLS (CDC 5565): nel file non c'è nessuna riga. Quello che il sito ha già resta com'è.");
    expect(esitoPayroll({ amazon, gls: niente }, "2031-03")).toMatch(/Amazon salvato.*nessuna riga di GLS: quella parte resta com'era/);
    expect(esitoPayroll({ amazon: niente, gls }, "2031-03")).toMatch(/GLS salvato.*nessuna riga di Amazon/);
    const c = leggi("src/app/(app)/costi/consuntivo/ConsuntivoClient.tsx");
    expect(c).toMatch(/if \(x\.amazon\.righe\) \{/); // Amazon: niente righe, niente cancellazione
    expect(c).toMatch(/for \(let i = 0; i < gls\.length; i \+= 4000\)[^\n]*salvaPayrollGls\(\{ mese: m,/); // GLS: zero righe = nessuna chiamata, e il mese è quello dell'anteprima
  });
  it("se GLS non si salva si legge che cosa è già entrato", () => {
    expect(parteGlsNonSalvata("2031-03", true, "connessione persa.")).toBe("La parte Amazon di 03/2031 è salvata, quella GLS no: connessione persa. Per quel mese il payroll di GLS adesso può essere vuoto o a metà: non usare «Costo del personale GLS» finché non è salvato. Premi di nuovo il pulsante: riscrive tutto da capo, senza doppioni.");
    expect(parteGlsNonSalvata("2031-03", false, "x")).toMatch(/^La parte GLS di 03\/2031 non è salvata: x\./);
  });
  it("il titolo della zona non cambia, e nessuno chiede più di ricaricare il file in Costi GLS", () => {
    const c = leggi("src/app/(app)/costi/consuntivo/ConsuntivoClient.tsx");
    expect(c).toContain('titolo="Trascina qui la fattura ADIT o i Costi del personale PS"');
    expect(c).not.toMatch(/Portalo in Costi GLS|parteGls\b/);
    expect(leggi("src/lib/caricamenti.ts")).toMatch(/id: "payroll-gls"[^\n]*href: "\/costi\/consuntivo"/);
  });
});

describe("tracking nei Costi: lo stato e il collegamento, non una seconda zona", () => {
  const tutti = STATIONS_COSTI.flatMap((station) => ["SIC", "STD"].map((tipo) => ({ station, tipo, hash: `${station}${tipo}` })));
  it("«Tracking 12 su 14: mancano …», con station e tipo", () => {
    expect([...STATION_ORDINE].sort()).toEqual([...STATIONS_COSTI].sort());
    expect(statoTracking(tutti, STATIONS_COSTI)).toMatchObject({ ci: 14, attesi: 14, mancano: [], frase: "Tracking 14 su 14: ci sono tutti" });
    const [a, b] = STATIONS_COSTI, senza = (x: string[]) => tutti.filter((t) => !x.includes(`${t.station} ${t.tipo}`));
    expect(statoTracking(senza([`${a} SIC`, `${b} STD`]), STATIONS_COSTI).frase).toBe(`Tracking 12 su 14: mancano ${a} SIC e ${b} STD`);
    expect(statoTracking(senza([`${b} STD`]), STATIONS_COSTI).frase).toBe(`Tracking 13 su 14: manca ${b} STD`);
    expect(statoTracking([], STATIONS_COSTI).frase).toBe("Tracking 0 su 14: non ce n'è ancora nessuno");
  });
  it("due file della stessa station, o di una station che non c'entra, non gonfiano il conto", () => {
    const uno = tutti[0];
    expect(statoTracking([uno, uno, { station: "XXX1", tipo: "SIC" }], STATIONS_COSTI).ci).toBe(1);
  });
  it("se dopo il calcolo l'archivio cambia si vede, anche a parità di station", () => {
    expect(firmaTracking(tutti)).toBe(firmaTracking([...tutti].reverse()));
    expect(firmaTracking(tutti)).not.toBe(firmaTracking([{ ...tutti[0], hash: "versione nuova" }, ...tutti.slice(1)]));
  });
  it("se i file del sito non si sono letti tutti non si dice che mancano: si dice che non si è riusciti a leggerli", () => {
    const x = statoTracking([], STATIONS_COSTI, true);
    expect(x).toMatchObject({ ci: 0, incerto: true, frase: "Tracking: ne vedo 0 su 14, ma non sono riuscito a leggere tutti i file del sito. Gli altri possono esserci già: ricarica la pagina" });
    expect(statoTracking(tutti.slice(1), STATIONS_COSTI, true).frase).not.toMatch(/manca|nessuno/);
    // se ci sono tutti l'errore è su altro
    expect(statoTracking(tutti, STATIONS_COSTI, true)).toMatchObject({ incerto: false, frase: "Tracking 14 su 14: ci sono tutti" });
    expect(statoTracking([], STATIONS_COSTI).incerto).toBe(false);
    expect(leggi("src/app/(app)/costi/fine-mese/FineMeseClient.tsx")).toContain("statoTracking(archivio, STATIONS_COSTI, nonLetti)");
    expect(leggi("src/app/(app)/costi/meta-mese/MetaMeseClient.tsx")).toContain("statoTracking(archivio, STATION_ORDINE, sito.nonLetti)");
  });
  it("in Costi a fine mese contano anche i tracking dei dipendenti del mese prima: la stima SIC li usa", () => {
    const fine = leggi("src/app/(app)/costi/fine-mese/FineMeseClient.tsx");
    expect(fine).toContain("firmaTracking([...archivio, ...archivioPrima]) !== calcolatoCon");
    expect(fine).toContain("setCalcolatoCon(firmaTracking([...usati.mese, ...usati.prima]))");
  });
  it("ZTL: «non c'è» e «non riesco a leggerlo» sono due frasi diverse", () => {
    const p = (richiesta: string) => ({ ztl: "RIMINI", targa: "AA000AA", richiesta, dal: null, al: null, importo: 10 });
    expect(fraseZtl(null, "2031-03", true)).toBe("il file TARGHE_ZTL non c'è ancora");
    expect(fraseZtl(null, "2031-03", false)).toMatch(/^carica il file TARGHE_ZTL qui sotto/);
    for (const altrove of [true, false]) { const f = fraseZtl("non-letto", "2031-03", altrove); expect(f).toMatch(/^non riesco a leggere/); expect(f).not.toMatch(/non c'è|carica il file/); }
    expect(fraseZtl({ nome: "ztl.xlsx", permessi: [p("2031-03-02"), p("2031-04-01")] }, "2031-03", true)).toBe("1 permesso richiesto nel mese = 10,00 € (ztl.xlsx)");
  });
  it("la zona resta solo a chi non può aprire la casa del file, e tornando sulla pagina l'archivio si rilegge", () => {
    const fine = leggi("src/app/(app)/costi/fine-mese/FineMeseClient.tsx"), meta = leggi("src/app/(app)/costi/meta-mese/MetaMeseClient.tsx");
    expect(fine).toMatch(/!p\.puoArchivio && <div className="mt-4"><Dropzone/);
    expect(fine).toMatch(/!p\.puoTelepass && <div className="mt-2"><Dropzone/);
    for (const s of [fine, meta]) { expect(s).toContain("useAlRitorno("); expect(s).not.toContain("qui sopra i tracking del mese"); expect(s).toContain("/presenze/archivio?mese="); }
    // il titolo della zona di Metà mese è la chiave dei file già in archivio: cambia solo quello che si legge
    expect(meta).toContain('const ZONA = "Tracking del mese e presenze GLS"');
    for (const p of ["fine-mese", "meta-mese"]) expect(leggi(`src/app/(app)/costi/${p}/page.tsx`)).toMatch(/puoArchivio=\{can\(user, "presenze\.run"\) && puoAprire\(user, "\/presenze\/archivio"\)\}/);
    // il collegamento al file ZTL porta alla sua zona
    expect(fine).toContain('href="/carburante-telepass/telepass#ztl"');
    expect(leggi("src/app/(app)/carburante-telepass/telepass/TelepassClient.tsx")).toContain('id="ztl"');
  });
});

describe("chi timbra a GLS: un controllo solo, nella Verifica", () => {
  const base = { righe: 0, persone: 0, fino: "2031-03-15", presenzeFinoAl: "2031-03-15", log: { finoAl: "2031-03-15", dopo: [], mancano: [] }, conTimbrature: true, conOrari: true, malattia: { certificatiFinoAl: "2031-03-20", giudicatoFinoAl: "2031-03-19", nonGiudicabili: 0 } };
  /** una persona, due giorni da 7,8 ore: le stesse timbrature lette dai due controlli */
  const prova = (timbrature: Record<string, [number, "E" | "U"][]>, oreApp: Record<string, number>) => {
    const cf = "AAAAAA00A00A000A", nome = "PROVA UNO", date = Object.keys(timbrature), persona = <T,>(giorni: T) => ({ cf, nome, giorni });
    const griglia: PersonaGrigliaGls[] = [{ cf, nome, mansione: "", voci: { Ordinarie: Object.fromEntries(date.map((d) => [d, 7.8])) } }];
    const bb: Badgebox = { persone: [{ cf, nome, gruppo: "GLS", ore: oreApp }], timbrature: new Map([[cf, Object.fromEntries(date.map((d) => [d, timbrature[d].map(([, v]) => v)]))]]), altriGruppi: 0 };
    const giorni = date.map((data): GiornoGls => ({ tipo: "SIC", pct: 1, oreGiorno: 7.8, data, cf, nome, e1: 480, u1: 720, e2: 780, u2: 1008, oreLavorate: 7.8, oreExtra: 0, giustificativi: {}, festivo: false, checkRiposo: "", cessato: false }) as GiornoGls);
    const tim = Object.fromEntries(date.map((d) => [d, timbrature[d].map(([min, verso]): Timbratura => ({ min, verso, nota: "" }))]));
    return { sede: controlloBadgebox(griglia, [], bb), righe: verificaGls({ giornaliero: { mese: "2031-03", giorni, date }, timbrature: { mese: "2031-03", persone: [persona(tim)] } }).richieste };
  };
  it("entrata, uscita, uscita: per le righe giorno per giorno è a posto, per la tabella della sede no. La risposta non è «Sì»", () => {
    const x = prova({ "2031-03-03": [[480, "E"], [1008, "U"], [1010, "U"]], "2031-03-04": [[480, "E"], [1008, "U"]] }, { "2031-03-03": 7.8, "2031-03-04": 7.8 });
    expect(x.righe).toEqual([]);
    expect(x.sede.map((e) => e.timbratureDispari)).toEqual([["2031-03-03"]]);
    expect(rispostaVerificaGls({ ...base, badgebox: x.sede.length }).tono).toBe("forse");
  });
  it("un giorno timbrato con zero ore dell'app: lo stesso", () => {
    const x = prova({ "2031-03-03": [[480, "E"], [1008, "U"]], "2031-03-04": [[480, "E"], [1008, "U"]] }, { "2031-03-03": 7.8 });
    expect(x.righe).toEqual([]);
    expect(x.sede.map((e) => e.giorniSenzaTimbratura)).toEqual([["2031-03-04"]]);
    expect(rispostaVerificaGls({ ...base, badgebox: x.sede.length })).toMatchObject({ tono: "forse", nota: expect.stringContaining("c'è una persona da guardare") });
  });
  it("tutto a posto nei due controlli: «Sì». E la pagina conta tutte le persone della tabella", () => {
    const x = prova({ "2031-03-03": [[480, "E"], [1008, "U"]] }, { "2031-03-03": 7.8 });
    expect([x.righe, x.sede]).toEqual([[], []]);
    expect(rispostaVerificaGls({ ...base, badgebox: x.sede.length }).tono).toBe("si");
    expect(leggi("src/app/(app)/presenze/gls/VerificaGlsClient.tsx")).toContain('badgebox: badgebox ? badgebox.length : "no"');
  });
  it("la risposta in testa non è «Sì» se la tabella per la sede ha persone da guardare, o se quel controllo non si è fatto", () => {
    expect(rispostaVerificaGls({ ...base, badgebox: 0 }).tono).toBe("si");
    expect(rispostaVerificaGls({ ...base, badgebox: 2 })).toEqual({ tono: "forse", frase: "Nelle righe giorno per giorno non trovo niente da correggere", nota: "Nel controllo Badgebox (timbrature), che conta il mese intero, ci sono 2 persone da guardare." });
    expect(rispostaVerificaGls({ ...base, badgebox: "no" })).toMatchObject({ tono: "forse", nota: "Non ho controllato lo scarto delle ore timbrate nel mese." });
    // senza timbrature basta dire che chi timbra non è stato controllato
    expect(rispostaVerificaGls({ ...base, conTimbrature: false, badgebox: "no" }).nota).toBe("Non ho controllato chi timbra.");
    expect(rispostaVerificaGls({ ...base, righe: 3, persone: 2, badgebox: 1 })).toMatchObject({ tono: "no", nota: expect.stringContaining("c'è una persona da guardare") });
  });
  it("in Costi GLS il controllo resta solo a chi non può aprire la Verifica, con lo stesso conto", () => {
    const costi = leggi("src/app/(app)/costi/gls/GlsClient.tsx"), verifica = leggi("src/app/(app)/presenze/gls/VerificaGlsClient.tsx");
    expect(leggi("src/app/(app)/costi/gls/page.tsx")).toContain('const puoVerifica = puoAprire(user, "/presenze/gls")');
    expect(costi).toMatch(/if \(p\.puoVerifica\) throw new Error/);
    for (const s of [costi, verifica]) { expect(s).toContain("controlloBadgebox("); expect(s).toContain("<ControlloBadgebox "); }
  });
  it("chi non può aprire Consuntivo non trova il collegamento: il payroll lo trascina in Costi GLS", () => {
    const costi = leggi("src/app/(app)/costi/gls/GlsClient.tsx");
    expect(leggi("src/app/(app)/costi/gls/page.tsx")).toContain('const puoConsuntivo = puoAprire(user, "/costi/consuntivo")');
    expect(costi).toMatch(/p\.puoConsuntivo \? <>si carica in <Link/);
    expect(costi.match(/\/costi\/consuntivo/g)).toHaveLength(1);
  });
});
