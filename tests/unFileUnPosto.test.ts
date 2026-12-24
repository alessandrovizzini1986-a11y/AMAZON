import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bottonePayroll, esitoPayroll, parteGlsNonSalvata, righePayroll, type PartiPayroll } from "@/app/(app)/costi/consuntivo/sintesi";
import { rispostaVerificaGls } from "@/app/(app)/presenze/gls/sintesi";
import { firmaTracking, statoTracking } from "@/domain/costi/trackingArchivio";
import { soloNelBadgebox, type EsitoBadgebox } from "@/domain/gls/badgebox";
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
    expect(parteGlsNonSalvata("2031-03", true, "connessione persa.")).toBe("La parte Amazon di 03/2031 è salvata, quella GLS no: connessione persa. Premi di nuovo il pulsante: riscrive tutto da capo, senza doppioni.");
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
  const e = (x: Partial<EsitoBadgebox>): EsitoBadgebox => ({ cf: "A", nome: "PROVA UNO", tipo: "SIC", oreFile: 0, oreBadgebox: 0, scarto: 0, nonNelFile: 0, maiTimbra: false, giorniSenzaTimbratura: [], giorniSenzaOre: [], timbratureDispari: [], ...x });
  it("conta solo quello che le righe giorno per giorno non dicono: scarto oltre 8 ore e chi non è nel file", () => {
    expect(soloNelBadgebox([e({ maiTimbra: true }), e({ giorniSenzaTimbratura: ["2031-03-03"] }), e({ scarto: 8 })])).toBe(0);
    expect(soloNelBadgebox([e({ scarto: 8.1 }), e({ scarto: -9 }), e({ nonNelFile: 2 })])).toBe(3);
  });
  it("la risposta in testa non è «Sì» se la tabella per la sede ha persone da guardare, o se quel controllo non si è fatto", () => {
    const base = { righe: 0, persone: 0, fino: "2031-03-15", presenzeFinoAl: "2031-03-15", log: { finoAl: "2031-03-15", dopo: [], mancano: [] }, conTimbrature: true, conOrari: true, malattia: { certificatiFinoAl: "2031-03-20", giudicatoFinoAl: "2031-03-19", nonGiudicabili: 0 } };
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
});
