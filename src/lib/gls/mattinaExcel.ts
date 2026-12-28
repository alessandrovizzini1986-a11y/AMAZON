/**
 * L'Excel del controllo di ogni mattina di GLS (titolare 27/12/2026: «il tutto deve poter essere scaricato in un Excel con le formule
 * e le spiegazioni, dobbiamo poter toccare con mano»; poi: «leggero e non crashare», «utilizzabile in maniera semplice da un essere
 * umano»). Un mese per file. I dati sono scritti come arrivano dai file di GLS; ogni conto è una formula, con soglie e importi in
 * «Soglie e importi». Regole: una risposta non dice mai più di quello che il file sa («Finora», «Almeno», «Non lo so»), un dato che
 * manca è una cella vuota e mai zero, e nessuna formula legge migliaia di righe per ogni riga. Puro: le letture sono in
 * `src/lib/gls/mattinaExcelDati.ts`. Niente nomi di persone delle stampe.
 */
import ExcelJS from "exceljs";
import { allargaNote, xlsxPerExcel } from "@/lib/incentivi-peak/xlsx";
import { REGOLE_GLS, type IdRegola } from "@/content/regoleGls";
import { MESE_MALUS, MIN_ESITI, MIN_STAMPE, PUNTI_SOTTO, RESA_CONTRATTO, RESA_MALUS, type IdGruppo } from "@/domain/gls/mattina";

/** «non letta» = la stampa è nel sito, ma le sue righe no: non si può dire «niente da chiudere». */
export type StatoStampa = "sì" | "no" | "non letta";
export type GiornoXls = {
  data: string; affidate: number | null; consegnate: number | null; deposito: number | null; previsti: number | null; stampaConsegne: StatoStampa; stampaRitiri: StatoStampa; /** il giorno di cui si guardano le ferme */ fermeDel: string | null;
  cause: string; nota: string; tempo: number | null; risposta: string; azione: string; ticket: string; stato: string; chiusaDa: string;
};
export type VoceXls = "Ritiro da chiarire" | "Giacenza da aprire" | "Consegna senza motivo" | "Consegna senza esito" | "Ferma da tre giorni" | "Ritiro a vuoto";
export type RigaXls = {
  giorno: string; gruppo: Exclude<IdGruppo, "tempo">; voce: VoceXls; chiave: string; pda: number | null; zona: string | null; motivo: string; data: string; ora: number | null; file: string; riga: number;
  /** quando si è saputo qualcosa dopo, e cosa */ rivista: string | null; dopo: "riuscita" | "giacenza aperta" | "non riuscita" | null; /** la spunta «fatto» messa sulla pagina vale anche per questa */ sistemata: boolean;
};
export type PenaleXls = { mandato: string; causale: string; famiglia: string; numero: string | null; euro: number; giorno: string | null; dove: string; dicono: string; esito: string; /** quanto chiedere indietro, se da contestare */ chiedo: number | null; /** dove si legge: la stampa e il numero di riga */ file: string; riga: number | null; sigle: string };
/** Le scritte della colonna «Contestazione» che contano nelle risposte. */
export const DA_CONTESTARE = "da contestare", NON_CERCATA = "prove non ancora cercate";
export type DatiExcelMattina = {
  mese: string; nome: string; scaricatoIl: string; /** il mese non è finito */ inCorso: boolean; giorni: GiornoXls[]; righe: RigaXls[]; palmari: { data: string; pda: number; esiti: number; consegnate: number }[]; motivi: { data: string; nome: string; noi: boolean; quanti: number }[];
  /** prima quelle da contestare */ penali: PenaleXls[]; /** di quali mandati sono: «nel 2026» */ penaliDi: string; /** la prima da contestare, già scritta in parole */ scade: string | null;
  /** quanto costano di solito le penali in un giorno lavorato (stima del sito) */ alGiorno: number | null;
  /** giorni attesi con una stampa che manca o non è letta: con questi «niente da chiudere» non si può dire */ giorniSenzaStampe: number; /** quali: «1, 22 e 23» */ senzaStampe: string; senzaMandato: string; senzaReport: string;
  /** i totali come li dice il sito, letti a parte: servono alla prova del nove */ sito: { affidate: number | null; consegnate: number | null; resaContratto: number | null; penali: number; nonRiuscite: number; inMeno: number; daChiudere: number };
};

export const BLU = "FF1D3A6B", VERDE = "FF1F6F5C", ANTRACITE = "FF5B6070", GRIGIO = "FFF2F4F7", GIALLO = "FFFFF4CC", MUTO = "FF667085", LINK = "FF1D4ED8";
/** Un carattere solo in tutto il file: senza il nome, Excel ne userebbe un altro per le celle in grassetto. */
export const scritta = (x: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: "Calibri", size: 11, ...x });
export const pieno = (argb: string): ExcelJS.FillPattern => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
export const TESTO: Partial<ExcelJS.Alignment> = { wrapText: true, vertical: "top", horizontal: "left", indent: 1 };
export const giorno = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);
const oraXls = (m: number | null) => (m === null ? null : m / 1440);
export const centesimi = (x: number) => Math.round(x * 100) / 100;
export type F = { formula: string; result: number | string };
export const f = (formula: string, result: number | string | null): F => ({ formula, result: result ?? "" });
export type Colonna = { t: string; w: number; /** cosa si legge, da dove viene, come si calcola: diventa la nota sul titolo e una riga di «Come si legge» */ nota: string; fmt?: string; /** il colore del titolo: blu = i dati, verde = il conto, grigio = il resto */ tinta?: string };
export const PCT = "0.0%", NUM = "#,##0", EUR = "#,##0.00 €", EUR_O_NIENTE = `#,##0.00 €;-#,##0.00 €;"–"`, DATA = "ddd dd/mm/yyyy", GMA = "dd/mm/yyyy";
/** Prima riga dei dati: titolo, spiegazione, titoli delle colonne. */
export const DA = 4;
/** I nomi dei fogli dentro le formule. */
const G = "Giorni", R = "'Da chiudere'", P = "Palmari", PP = "'Palmari per giorno'", M = "Motivi", X = "'Penali arrivate'", K = "'Soglie e importi'";

export const titoli = (r: ExcelJS.Row, altezza: number) => { r.height = altezza; r.eachCell((c) => { c.font = scritta({ bold: true, color: { argb: "FFFFFFFF" } }); c.fill = pieno(BLU); c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; }); return r; };
export const intesta = (ws: ExcelJS.Worksheet, v: string[]) => titoli(ws.addRow(v), 32);
export const grassetto = (r: ExcelJS.Row) => { r.eachCell({ includeEmpty: true }, (c) => { c.font = scritta({ bold: true }); c.fill = pieno(GRIGIO); }); return r; };
export function foglio(wb: ExcelJS.Workbook, nome: string, titolo: string, spiega: string, col: readonly Colonna[], colore = BLU): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(nome, { views: [{ state: "frozen", ySplit: DA - 1, xSplit: 1 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "3:3" }, properties: { tabColor: { argb: colore } } });
  ws.columns = col.map((c) => ({ width: c.w }));
  ws.addRow([titolo]).font = scritta({ bold: true, size: 14 }); ws.addRow([spiega]).font = scritta({ color: { argb: MUTO } });
  titoli(ws.addRow(col.map((c) => c.t)), 64).eachCell((c, i) => { c.fill = pieno(col[i - 1].tinta ?? BLU); c.note = { texts: [{ text: col[i - 1].nota }] }; });
  return ws;
}
const DATE: readonly (string | undefined)[] = [DATA, GMA, "hh:mm", "mm/yyyy"];
export function metti(ws: ExcelJS.Worksheet, col: readonly Colonna[], valori: ExcelJS.CellValue[], stile?: "totale"): ExcelJS.Row {
  const r = ws.addRow(valori);
  col.forEach((c, i) => { const x = r.getCell(i + 1); if (c.fmt) x.numFmt = c.fmt; x.alignment = c.w >= 30 ? TESTO : c.fmt && !DATE.includes(c.fmt) ? { vertical: "top" } : { horizontal: c.w >= 20 ? "left" : "center", vertical: "top" }; });
  return stile ? grassetto(r) : r;
}
/** exceljs sa mettere un menu su un intervallo intero, ma non lo dice nei tipi. Cella per cella ne farebbe due, uno sopra l'altro. */
const regolaCelle = (ws: ExcelJS.Worksheet, dove: string, v: ExcelJS.DataValidation) => (ws as unknown as { dataValidations: { add: (dove: string, v: ExcelJS.DataValidation) => void } }).dataValidations.add(dove, v);

/** Soglie e importi: la cella in cui stanno, per usarli nelle formule. Di ogni regola l'importo più basso e quello se va male. */
const VOCI: readonly { voce: VoceXls; gruppo: Exclude<IdGruppo, "tempo">; euro: number; /** l'importo se va male */ alto: number; regola: IdRegola; fai: string; nota: string }[] = [
  { voce: "Ritiro da chiarire", gruppo: "ritiri", euro: 15, alto: 125.82, regola: "os03", fai: "Fatti dire cosa è successo e metti l'esito.", nota: "Senza esito, senza motivo, o «problemi in distribuzione» senza ticket. Se il ritiro è stato dimenticato sono 100 €, più 25,82 € del contratto: è l'importo se va male." },
  { voce: "Giacenza da aprire", gruppo: "giacenze", euro: 25, alto: 25, regola: "os01", fai: "Fai aprire la giacenza.", nota: "L'esito vuole la giacenza e nella stampa il numero non c'è." },
  { voce: "Consegna senza motivo", gruppo: "consegne", euro: 2.58, alto: 2.58, regola: "consegnaContratto", fai: "Chiedi il motivo vero all'autista.", nota: "Anche «problemi in distribuzione»: il motivo vero non è scritto." },
  { voce: "Consegna senza esito", gruppo: "consegne", euro: 25, alto: 25, regola: "sa02", fai: "Fai mettere l'esito.", nota: "L'importo è per ogni giorno: qui se ne conta uno." },
  { voce: "Ferma da tre giorni", gruppo: "ferme", euro: 5, alto: 5, regola: "fifo", fai: "Falla cercare in deposito e fare uscire.", nota: "Poi 2,50 € per ogni giorno in più: qui si conta il primo. C'è una tolleranza nel mese (SA03)." },
  { voce: "Ritiro a vuoto", gruppo: "nap", euro: 25, alto: 25, regola: "os08", fai: "Controlla che ci sia il foglio firmato (NAP).", nota: "Costa solo se il foglio manca: in euro si contano quelli segnati «no» nel foglio «Da chiudere»." },
];
const NAP = VOCI.find((v) => v.gruppo === "nap")!, FERMA = VOCI.find((v) => v.gruppo === "ferme")!;
const PAR = { contratto: `${K}!$B$5`, malus: `${K}!$B$6`, peso: `${K}!$B$7`, fatturato: `${K}!$B$8`, minEsiti: `${K}!$B$9`, minStampe: `${K}!$B$10`, sotto: `${K}!$B$11` }, PESO = 0.8, VOCE_DA = 15, VOCE_A = VOCE_DA + VOCI.length - 1;
const euroDi = new Map(VOCI.map((v) => [v.voce, v.euro]));
/** Ancora aperta: la stessa regola della pagina (`risolta` in src/domain/gls/mattina.ts), rifatta anche dalla formula. */
type Aperta = "sì" | "da controllare" | "no";
const stato = (r: RigaXls): Aperta => (r.sistemata ? "no" : r.gruppo === "nap" ? "da controllare" : (r.gruppo === "ferme" ? r.rivista === null : r.dopo !== "riuscita" && r.dopo !== "giacenza aperta") ? "sì" : "no");
const valore = (r: RigaXls) => (stato(r) === "sì" ? euroDi.get(r.voce)! : 0);

const C_GIORNI: readonly Colonna[] = [
  { t: "Giorno", w: 16, fmt: DATA, nota: "Il giorno di lavoro. Ci sono anche i giorni attesi senza il mandato: le celle restano vuote, non zero." },
  { t: "Pacchi affidati", w: 11, fmt: NUM, nota: "Dal mandato di GLS: i pacchi usciti con gli autisti. In arancione un giorno insolito, con meno della metà dei pacchi previsti: controlla mandato e report." }, { t: "Consegnati", w: 11, fmt: NUM, nota: "Dal mandato: consegnati a mano più lasciati al GLS Point." },
  { t: "Non consegnati", w: 11, fmt: NUM, nota: "FORMULA: affidati − consegnati." }, { t: "Rimasti in deposito (9002)", w: 12, fmt: NUM, nota: "Dal report giornaliero della sede. Vuoto = manca il report di quel giorno." },
  { t: "Consegnati su affidati", w: 11, fmt: PCT, nota: "FORMULA: consegnati ÷ affidati. È la resa dei soli pacchi usciti, quella di «Com'è andata GLS»." },
  { t: "Resa come la conta il contratto (stima)", w: 14, fmt: PCT, nota: "FORMULA: consegnati ÷ (affidati + rimasti in deposito). Il contratto conta anche la merce non uscita (art. 3.4). È una stima nostra: quella ufficiale la calcola GLS. Vuota se manca il report." },
  { t: "Mancavano per il minimo", w: 12, fmt: NUM, nota: "FORMULA: quanti pacchi in più servivano per arrivare alla resa minima scritta in «Soglie e importi»." }, { t: "Previsti da GLS", w: 10, fmt: NUM, nota: "Dal file delle previsioni di GLS. Il totale conta solo i giorni che hanno il mandato, così si confronta con gli affidati." },
  { t: "C'è la stampa consegne", w: 11, nota: "«sì» se la stampa delle consegne di quel giorno è nel sito. «non letta» = il file c'è, ma le sue righe non sono state lette. Il sabato di solito non c'è." }, { t: "C'è la stampa ritiri", w: 11, nota: "Come sopra, per la stampa dei ritiri." },
  { t: "Ritiri da chiarire", tinta: VERDE, w: 10, fmt: NUM, nota: "FORMULA: conta le righe del foglio «Da chiudere» ancora aperte. Vuoto = la stampa non c'è o non è letta, quindi non si sa." }, { t: "Giacenze da aprire", tinta: VERDE, w: 10, fmt: NUM, nota: "FORMULA: come sopra, per le giacenze." }, { t: "Consegne da spiegare", tinta: VERDE, w: 10, fmt: NUM, nota: "FORMULA: come sopra, per le consegne senza motivo o senza esito." },
  { t: "Ferme da tre giorni", tinta: VERDE, w: 10, fmt: NUM, nota: "FORMULA: come sopra, per le spedizioni uscite una volta e non più ripartite." }, { t: "Fogli firmati (NAP) da controllare", tinta: VERDE, w: 12, fmt: NUM, nota: "FORMULA: i ritiri a vuoto in cui nessuno ha ancora scritto «sì, il foglio c'è», più quelli in cui manca." },
  { t: "Come minimo, se GLS le contestasse tutte", tinta: VERDE, w: 14, fmt: EUR, nota: "FORMULA: somma degli importi delle righe ancora aperte, con l'importo più basso di ogni regola. Non è una previsione: di solito ne arriva una piccola parte." },
  { t: "Servizi con un orario non riusciti", tinta: ANTRACITE, w: 12, fmt: NUM, nota: "Scritto a mano dopo aver sentito la sede: Exchange, Express 12, entro le 12 e documenti. Nei file di GLS non si vedono." },
  { t: "Perché", tinta: ANTRACITE, w: 30, nota: "Le cause scelte da chi ha fatto il controllo." }, { t: "Cosa è successo", tinta: ANTRACITE, w: 34, nota: "Scritto a mano nella pagina." }, { t: "Cosa ha risposto la sede", tinta: ANTRACITE, w: 34, nota: "Scritto a mano nella pagina." }, { t: "Cosa facciamo", tinta: ANTRACITE, w: 34, nota: "Scritto a mano nella pagina." },
  { t: "Ticket", tinta: ANTRACITE, w: 14, nota: "Il numero del ticket ServiceNow. Senza, GLS non tiene conto delle cause esterne (PO.00 punto 7.2). Il totale conta solo quelli aperti." }, { t: "Controllo", tinta: ANTRACITE, w: 16, nota: "A che punto è il controllo di quel giorno." }, { t: "Chiuso da", tinta: ANTRACITE, w: 18, nota: "Chi ha premuto «Chiudi la giornata»." },
];
const C_RIGHE: readonly Colonna[] = [
  { t: "Giorno del controllo", w: 16, fmt: DATA, nota: "La giornata in cui questa riga va chiusa." }, { t: "Cosa", w: 24, nota: "Il tipo di riga. Decide l'importo, preso da «Soglie e importi»." }, { t: "Numero", w: 16, nota: "Sigla della sede e numero, come nelle penali del mandato." },
  { t: "Palmare", w: 9, nota: "Per le consegne." }, { t: "Zona", w: 8, nota: "Per i ritiri." }, { t: "Cosa dice la stampa", w: 34, nota: "Il motivo scritto nella stampa di GLS, in parole nostre." }, { t: "Cosa fare", w: 44, nota: "Il passo che la chiude." },
  { t: "È a posto? Scrivi sì o no", w: 13, tinta: VERDE, nota: "Si scrive qui. «sì» = a posto, la riga si chiude. «no» = non è a posto, e l'importo si conta. Per un ritiro a vuoto: «sì» = il foglio firmato c'è, «no» = manca. Quello che scrivi non torna sul sito. I «sì» già scritti vengono dalle spunte della pagina." },
  { t: "Ancora aperta", w: 15, tinta: VERDE, nota: "FORMULA: vale prima quello che hai scritto tu. Senza, «no» se una stampa dei 30 giorni dopo la dà consegnata, fatta, o con la giacenza aperta. Per le ferme basta che siano ripartite. Un ritiro a vuoto resta «da controllare» finché non dici se il foglio c'è." },
  { t: "Importo più basso", w: 12, tinta: VERDE, fmt: EUR_O_NIENTE, nota: "FORMULA: se è ancora aperta, l'importo della voce in «Soglie e importi». Altrimenti zero, che si legge «–»." },
  { t: "Giorno del fatto", w: 12, tinta: ANTRACITE, fmt: GMA, nota: "Per le ferme è il giorno in cui la consegna non è riuscita." }, { t: "Ora", w: 8, tinta: ANTRACITE, fmt: "hh:mm", nota: "L'ora dell'esito nella stampa." },
  { t: "Rivista il", w: 12, tinta: ANTRACITE, fmt: GMA, nota: "Il giorno in cui è riuscita, o in cui la giacenza è comparsa. Altrimenti il primo giorno in cui quel numero ricompare in una stampa." }, { t: "Com'è andata poi", w: 14, tinta: ANTRACITE, nota: "«riuscita», «giacenza aperta» o «non riuscita», secondo le stampe dei giorni dopo." },
  { t: "File di GLS", w: 34, tinta: ANTRACITE, nota: "La stampa in cui sta la riga: è la prova. L'originale si scarica da «Carica i file GLS»." }, { t: "Riga del file", w: 9, tinta: ANTRACITE, nota: "Il numero di riga dentro quel file." },
];
const C_PALMARI: readonly Colonna[] = [
  { t: "Palmare", w: 12, nota: "Il codice dell'autista di GLS. I nomi non ci sono." }, { t: "Giorni usciti", w: 11, fmt: NUM, nota: "FORMULA: quante stampe del mese ha quel palmare." }, { t: "Pacchi con esito", w: 12, fmt: NUM, nota: "FORMULA: somma del mese dal foglio «Palmari per giorno»." }, { t: "Consegnati", w: 12, fmt: NUM, nota: "FORMULA: somma del mese dal foglio «Palmari per giorno», GLS Point compreso." }, { t: "Resa", w: 10, fmt: PCT, nota: "FORMULA: consegnati ÷ pacchi con esito." },
  { t: "Giorni sotto il suo solito", w: 14, tinta: VERDE, fmt: NUM, nota: "FORMULA: i giorni in cui è andato peggio del suo solito, di almeno i punti scritti in «Soglie e importi». Vuoto = è uscito poche volte e non ha ancora un solito." }, { t: "Consegne in meno", w: 14, tinta: VERDE, fmt: NUM, nota: "FORMULA: quante ne avrebbe fatte in più, in quei giorni, andando come al solito. Vuoto = non ha ancora un solito." },
];
const C_PP: readonly Colonna[] = [
  { t: "Giorno", w: 16, fmt: DATA, nota: "Ci sono anche i 35 giorni prima del mese: servono a calcolare il solito." }, { t: "Palmare", w: 9, nota: "Il codice dell'autista di GLS. I nomi non ci sono." }, { t: "Pacchi con esito", w: 10, fmt: NUM, nota: "Dalla stampa delle consegne." }, { t: "Consegnati", w: 11, fmt: NUM, nota: "Dalla stampa delle consegne, GLS Point compreso." }, { t: "Resa", w: 9, fmt: PCT, nota: "FORMULA: consegnati ÷ pacchi con esito. Solo per i giorni del mese." },
  { t: "Stampe prima", w: 9, tinta: VERDE, fmt: NUM, nota: "FORMULA: quante stampe ha quel palmare nei 35 giorni prima. Sono le righe subito sopra." }, { t: "Di solito", w: 9, tinta: VERDE, fmt: PCT, nota: "FORMULA: consegnati ÷ pacchi nei 35 giorni prima, somma diviso somma. Vuoto se le stampe sono meno del minimo in «Soglie e importi»." }, { t: "Consegne in meno", w: 11, tinta: VERDE, fmt: NUM, nota: "FORMULA: quante ne avrebbe fatte andando come al solito, meno quelle fatte. Solo se è sotto il suo solito di almeno i punti scritti in «Soglie e importi»." },
];
const C_MOTIVI: readonly Colonna[] = [{ t: "Giorno", w: 16, fmt: DATA, nota: "Il giorno della stampa delle consegne." }, { t: "Motivo", w: 42, nota: "Perché la consegna non è riuscita." }, { t: "Da spiegare noi", w: 11, nota: "«sì» se il motivo manca o dipende da chi consegna. Gli altri dipendono dal cliente o dall'indirizzo." }, { t: "Quante", w: 10, fmt: NUM, nota: "Quante consegne non riuscite con quel motivo." }];
const C_PENALI: readonly Colonna[] = [
  { t: "Mandato", w: 12, fmt: "mm/yyyy", nota: "Il mese del mandato in cui GLS ha scritto la penale." }, { t: "Causale di GLS", w: 30, nota: "Com'è scritta nel mandato." }, { t: "Tipo", w: 32, nota: "Il gruppo in cui la mette il sito." }, { t: "Numero", w: 16, nota: "La spedizione o il ritiro scritto nella nota della penale." }, { t: "Importo", w: 12, fmt: EUR, nota: "Dal mandato. Se una riga del mandato ha due numeri, l'importo è diviso." }, { t: "Giorno vero", w: 12, fmt: GMA, nota: "Il giorno in cui è successo, cercato nelle stampe. Vuoto = non trovato." },
  { t: "Palmare o zona", w: 14, nota: "Dove, secondo la stampa." }, { t: "Cosa dicono i nostri file", w: 44, nota: "Quello che si legge nelle stampe di quel numero." }, { t: "Contestazione", w: 34, tinta: VERDE, nota: "Se i nostri file la smentiscono, e cosa ne è stato fatto. «i nostri file non la smentiscono» non vuol dire che è giusta: solo che da lì non si vede." }, { t: "Quanto chiedere indietro", w: 12, tinta: VERDE, fmt: EUR, nota: "Solo per quelle che i nostri file smentiscono: tutta la penale, o la parte in più." }, { t: "Ultimo giorno per contestare", w: 13, tinta: VERDE, fmt: GMA, nota: "FORMULA: fine del mese del mandato + 30 giorni (contratto, art. 16)." }, { t: "Regola", w: 30, tinta: ANTRACITE, nota: "La regola di GLS: il testo è nel foglio «Regole di GLS»." },
  { t: "File di GLS", w: 34, tinta: ANTRACITE, nota: "Dove si legge: la stampa, o il mandato se la penale c'è due volte. Vuoto = non trovato." }, { t: "Riga del file", w: 9, tinta: ANTRACITE, nota: "Il numero di riga dentro quel file." },
];

export function excelMattina(d: DatiExcelMattina): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook(); wb.creator = "FleetDSP"; wb.created = new Date(d.scaricatoIl);
  // ogni formula ha già il suo valore: il file si apre subito, anche in «Visualizzazione protetta» e sul telefono, e si rifà solo quello che cambi
  const libero = (nome: string, colore: string, verticale = false) => wb.addWorksheet(nome, { views: [{ showGridLines: false }], properties: { tabColor: { argb: colore } }, pageSetup: { orientation: verticale ? "portrait" : "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const riep = libero("Riepilogo", VERDE, true);
  const g = foglio(wb, "Giorni", `Giorno per giorno: ${d.nome}`, "Blu: la resa. Verde: cosa resta da chiudere. Grigio: quello che avete scritto voi. Una cella vuota vuol dire che il dato manca, non zero.", C_GIORNI);
  const r = foglio(wb, "Da chiudere", "Le righe delle stampe che possono diventare una penale", "Prima quelle ancora aperte, dalla più recente. Quando una è a posto scrivi «sì» nella colonna gialla: resta in questo file, sul sito si segna in «Controllo di ogni mattina».", C_RIGHE);
  const p = foglio(wb, "Palmari", "Chi è andato peggio del suo solito", "Un palmare si confronta solo con sé stesso. In testa chi ha fatto più consegne in meno. Il conto di ogni giorno è in «Palmari per giorno».", C_PALMARI);
  const m = foglio(wb, "Motivi", "Perché le consegne non sono riuscite", "Dalla stampa delle consegne di ogni giorno.", C_MOTIVI);
  const x = foglio(wb, "Penali arrivate", `Le penali scritte da GLS nei mandati: ${d.penaliDi}`, "In testa quelle da contestare, poi dalla più recente. GLS le scrive una volta al mese, spesso uno o due mesi dopo il fatto.", C_PENALI);
  const k = libero("Soglie e importi", "FFF2C230"), reg = libero("Regole di GLS", ANTRACITE), prova = libero("Prova del nove", ANTRACITE), come = libero("Come si legge", ANTRACITE); reg.views = [{ state: "frozen", ySplit: 3 }];
  const pp = foglio(wb, "Palmari per giorno", "Il conto del solito, giorno per giorno", "È il dettaglio del foglio «Palmari». Non cambiare l'ordine delle righe: ogni formula legge quelle subito sopra.", C_PP, ANTRACITE);
  const testata = (ws: ExcelJS.Worksheet, titolo: string, spiega: string) => { ws.addRow([titolo]).font = scritta({ bold: true, size: 14 }); ws.addRow([spiega]).font = scritta({ color: { argb: MUTO } }); };

  // ---- Soglie e importi: le celle gialle si possono cambiare, e tutto il file si rifà
  k.columns = [{ width: 50 }, { width: 16 }, { width: 16 }, { width: 24 }, { width: 100 }];
  testata(k, "Soglie e importi: qui si scrive", "Le celle gialle si possono cambiare: tutto il file si ricalcola."); k.addRow([]);
  intesta(k, ["Soglia", "Valore", "", "Regola", "Cosa vuol dire"]);
  const par: [string, number | null, string, string, string][] = [
    ["Resa minima del contratto", RESA_CONTRATTO, PCT, "contratto, art. 3.4", "Sotto, il contratto non è rispettato."],
    ["Sotto questa resa GLS può togliere fatturato (malus)", RESA_MALUS, PCT, REGOLE_GLS.malus.sigla, "Vale dal 1/10/2026."],
    ["Malus: fatturato in meno per ogni punto sotto", PESO, "0.0", REGOLE_GLS.malus.sigla, "In punti: 0,8 vuol dire che per ogni punto sotto la soglia GLS può togliere lo 0,8% del fatturato."],
    ["Fatturato GLS del mese (scrivilo tu)", null, EUR, "", "Serve solo a trasformare il malus in euro. Se resta vuoto, il Riepilogo dà solo la percentuale."],
    ["Palmari: pacchi minimi per giudicarli", MIN_ESITI, NUM, "scelta nostra", "Con pochi pacchi una porta chiusa pesa troppo."],
    ["Palmari: stampe minime per avere un solito", MIN_STAMPE, NUM, "scelta nostra", "Sotto, la colonna «Di solito» resta vuota."],
    ["Palmari: punti sotto il solito per segnalarli", PUNTI_SOTTO, "0%", "scelta nostra", "Di quanto un palmare deve stare sotto il proprio solito."],
  ];
  const gialla = (q: ExcelJS.Row, col: number, fmt: string) => { const c = q.getCell(col); c.numFmt = fmt; c.fill = pieno(GIALLO); q.getCell(5).alignment = TESTO; return q; };
  // un intervallo per ogni gruppo di celle uguali, mai due regole sulla stessa cella
  const soloNumeri = (dove: string, massimo: number) => regolaCelle(k, dove, { type: "decimal", operator: "between", allowBlank: true, formulae: [0, massimo], showErrorMessage: true, errorTitle: "Numero non valido", error: massimo === 1 ? "Scrivi una percentuale tra 0% e 100%." : "Scrivi un numero, senza lettere." });
  for (const [a, v, fmt, rg, n] of par) gialla(k.addRow([a, v, null, rg, n]), 2, fmt);
  soloNumeri("B5:B6", 1); soloNumeri("B7", 100); soloNumeri("B8", 1e9); soloNumeri("B9:B10", 1e6); soloNumeri("B11", 1); soloNumeri(`B${VOCE_DA}:C${VOCE_A}`, 1e6);
  k.addRow([]); k.addRow(["Importi delle penali, l'una"]).font = scritta({ bold: true, size: 12 });
  intesta(k, ["Cosa", "Importo più basso", "Importo se va male", "Regola", "Da sapere"]);
  for (const v of VOCI) gialla(gialla(k.addRow([v.voce, v.euro, v.alto, REGOLE_GLS[v.regola].sigla, v.nota]), 2, EUR), 3, EUR);

  // le parole del menu stanno in due celle: scritte dentro la regola, Excel rifiuterebbe «Sì» con la maiuscola
  [1, 2].forEach((n, i) => { const x = k.getCell(`G${n}`); x.value = ["sì", "no"][i]; x.font = scritta({ color: { argb: "FFB8BEC9" } }); });

  // ---- Da chiudere: prima quello che resta da fare (i ritiri a vuoto dopo gli altri), poi quello già a posto; dalla giornata più recente
  const posto = (y: RigaXls) => ["sì", "da controllare", "no"].indexOf(stato(y)), ordine = VOCI.map((v) => v.voce);
  const righe = [...d.righe].sort((a, b) => posto(a) - posto(b) || b.giorno.localeCompare(a.giorno) || ordine.indexOf(a.voce) - ordine.indexOf(b.voce) || a.chiave.localeCompare(b.chiave) || a.riga - b.riga);
  const ultimaR = Math.max(DA, DA + righe.length - 1), rg = (c: string) => `${R}!$${c}$${DA}:$${c}$${ultimaR}`, fai = new Map(VOCI.map((v) => [v.voce, v.fai]));
  for (const y of righe) {
    const n = r.rowCount + 1;
    metti(r, C_RIGHE, [giorno(y.giorno), y.voce, y.chiave, y.pda, y.zona, y.motivo, fai.get(y.voce)!, y.sistemata ? "sì" : null,
      f(`IF(H${n}="sì","no",IF(H${n}="no","sì",IF(B${n}="${NAP.voce}","da controllare",IF(B${n}="${FERMA.voce}",IF(M${n}="","sì","no"),IF(OR(N${n}="riuscita",N${n}="giacenza aperta"),"no","sì")))))`, stato(y)),
      f(`IF(I${n}="sì",VLOOKUP(B${n},${K}!$A$${VOCE_DA}:$B$${VOCE_A},2,FALSE),0)`, valore(y)),
      giorno(y.data), oraXls(y.ora), giorno(y.rivista), y.dopo, y.file, y.riga]);
    if (y.sistemata || stato(y) !== "no") r.getCell(`H${n}`).fill = pieno(GIALLO);
  }
  if (!righe.length) r.addRow([d.giorniSenzaStampe ? "Nessuna riga: le stampe di questo mese mancano o non sono state lette, quindi non si sa cosa resta da chiudere." : "Nessuna riga da chiudere in questo mese."]);
  const quante = (s: Aperta, voce?: VoceXls) => righe.filter((y) => stato(y) === s && (!voce || y.voce === voce)).length, daFare = righe.filter((y) => stato(y) !== "no"), euroDiR = (xs: readonly RigaXls[]) => centesimi(xs.reduce((a, y) => a + valore(y), 0)), minimo = euroDiR(righe);
  if (righe.length) {
    regolaCelle(r, `H${DA}:H${ultimaR}`, { type: "list", allowBlank: true, formulae: [`${K}!$G$1:$G$2`], showErrorMessage: true, errorTitle: "Scrivi sì o no", error: "In questa colonna vanno solo «sì» o «no»." });
    r.autoFilter = { from: { row: DA - 1, column: 1 }, to: { row: ultimaR, column: C_RIGHE.length } };
    // SUBTOTAL conta solo le righe che si vedono: con un filtro il totale lo segue
    metti(r, C_RIGHE, ["Totale", "delle righe che vedi", f(`SUBTOTAL(103,C${DA}:C${ultimaR})`, righe.length), null, null, null, null, null, null, f(`SUBTOTAL(109,J${DA}:J${ultimaR})`, minimo)], "totale").getCell(3).numFmt = NUM;
  }

  // ---- Giorni
  const ultimaG = Math.max(DA, DA + d.giorni.length - 1), tg = ultimaG + 1, ha = d.giorni.length > 0, gg = (c: string) => `${G}!$${c}$${DA}:$${c}$${ultimaG}`;
  const conta = (n: number, voci: readonly VoceXls[]) => voci.map((v) => `COUNTIFS(${rg("A")},$A${n},${rg("B")},"${v}",${rg("I")},"<>no")`).join("+"), delGiorno = (data: string, voci: readonly VoceXls[]) => daFare.filter((q) => q.giorno === data && voci.includes(q.voce)).length;
  const letta = (y: GiornoXls) => y.stampaConsegne === "sì" || y.stampaRitiri === "sì", insolito = (y: GiornoXls) => y.affidate !== null && y.previsti !== null && y.affidate * 2 < y.previsti;
  const VERDI: readonly [string, (y: GiornoXls) => boolean, readonly VoceXls[]][] = [["K", (y) => y.stampaRitiri === "sì", ["Ritiro da chiarire"]], ["J", (y) => y.stampaConsegne === "sì", ["Giacenza da aprire"]], ["J", (y) => y.stampaConsegne === "sì", ["Consegna senza motivo", "Consegna senza esito"]], ["J", (y) => y.stampaConsegne === "sì" && !!y.fermeDel, ["Ferma da tre giorni"]], ["K", (y) => y.stampaRitiri === "sì", ["Ritiro a vuoto"]]];
  for (const y of d.giorni) {
    const n = g.rowCount + 1, tot = y.affidate === null ? null : y.affidate + (y.deposito ?? 0), resa = y.affidate ? y.consegnate! / y.affidate : null, contr = y.affidate !== null && y.deposito !== null && tot ? y.consegnate! / tot : null;
    metti(g, C_GIORNI, [giorno(y.data), y.affidate, y.consegnate, f(`IF(B${n}="","",B${n}-C${n})`, y.affidate === null ? null : y.affidate - y.consegnate!), y.deposito, f(`IF(N(B${n})=0,"",C${n}/B${n})`, resa), f(`IF(OR(B${n}="",E${n}="",N(B${n})+N(E${n})=0),"",C${n}/(B${n}+E${n}))`, contr),
      f(`IF(G${n}="","",MAX(0,ROUNDUP(ROUND((B${n}+E${n})*${PAR.contratto},6),0)-C${n}))`, contr === null ? null : Math.max(0, Math.ceil(Math.round(tot! * RESA_CONTRATTO * 1e6) / 1e6) - y.consegnate!)), y.previsti, y.stampaConsegne, y.stampaRitiri,
      // senza le stampe dei giorni prima le ferme non si sanno: la cella resta vuota e basta
      ...VERDI.map(([c, sa, voci], i) => (i === 3 && !y.fermeDel ? null : f(`IF(${c}${n}="sì",${conta(n, voci)},"")`, sa(y) ? delGiorno(y.data, voci) : null))),
      f(`IF(AND(J${n}<>"sì",K${n}<>"sì"),"",SUMIFS(${rg("J")},${rg("A")},$A${n}))`, letta(y) ? euroDiR(righe.filter((q) => q.giorno === y.data)) : null), y.tempo, y.cause || null, y.nota || null, y.risposta || null, y.azione || null, y.ticket || null, y.stato, y.chiusaDa || null]);
  }
  const con = (v: (y: GiornoXls) => number | null) => d.giorni.map(v).filter((q): q is number => q !== null), sommaDi = (xs: readonly number[]) => (xs.length ? xs.reduce((a, q) => a + q, 0) : null);
  const aff = sommaDi(con((y) => y.affidate)), cons = sommaDi(con((y) => y.consegnate)), conRep = d.giorni.filter((y) => y.affidate !== null && y.deposito !== null), dep = conRep.reduce((a, y) => a + y.affidate! + y.deposito!, 0), consRep = conRep.reduce((a, y) => a + y.consegnate!, 0), resaC = dep ? consRep / dep : null, resaU = aff ? cons! / aff : null;
  // il mese si somma solo sui giorni che hanno il mandato e il report: altrimenti la merce in deposito di un giorno mancherebbe dal conto
  const soloRep = (c: string) => `SUMIFS(${gg(c)},${gg("B")},"<>",${gg("E")},"<>")`, somma = (c: string, v: number | null) => f(`IF(COUNT(${c}${DA}:${c}${ultimaG})=0,"",SUM(${c}${DA}:${c}${ultimaG}))`, v), contaSi = (c: string, v: string, q: number) => f(`COUNTIF(${c}${DA}:${c}${ultimaG},"${v}")`, q);
  const verde = (i: number) => sommaDi(d.giorni.filter((y) => VERDI[i][1](y)).map((y) => delGiorno(y.data, VERDI[i][2])));
  if (ha) {
    metti(g, C_GIORNI, ["Totale", somma("B", aff), somma("C", cons), somma("D", aff === null ? null : aff - cons!), somma("E", sommaDi(con((y) => y.deposito))), f(`IF(N(B${tg})=0,"",C${tg}/B${tg})`, resaU), f(`IF(${soloRep("B")}+${soloRep("E")}=0,"",${soloRep("C")}/(${soloRep("B")}+${soloRep("E")}))`, resaC),
      f(`IF(G${tg}="","",MAX(0,ROUNDUP(ROUND((${soloRep("B")}+${soloRep("E")})*${PAR.contratto},6),0)-${soloRep("C")}))`, resaC === null ? null : Math.max(0, Math.ceil(Math.round(dep * RESA_CONTRATTO * 1e6) / 1e6) - consRep)), f(`IF(COUNT(I${DA}:I${ultimaG})=0,"",SUMIFS(I${DA}:I${ultimaG},B${DA}:B${ultimaG},"<>"))`, con((y) => y.previsti).length ? d.giorni.reduce((a, y) => a + (y.affidate === null ? 0 : y.previsti ?? 0), 0) : null), contaSi("J", "sì", d.giorni.filter((y) => y.stampaConsegne === "sì").length), contaSi("K", "sì", d.giorni.filter((y) => y.stampaRitiri === "sì").length),
      ...["L", "M", "N", "O", "P"].map((c, i) => somma(c, verde(i))), somma("Q", d.giorni.some(letta) ? minimo : null), somma("R", sommaDi(con((y) => y.tempo))), null, null, null, null, f(`COUNTA(W${DA}:W${ultimaG})-COUNTIF(W${DA}:W${ultimaG},"non aperto")`, d.giorni.filter((y) => y.ticket && y.ticket !== "non aperto").length), contaSi("X", "chiusa", d.giorni.filter((y) => y.stato === "chiusa").length), null], "totale");
    g.autoFilter = { from: { row: DA - 1, column: 1 }, to: { row: ultimaG, column: C_GIORNI.length } };
    g.addConditionalFormatting({ ref: `B${DA}:B${ultimaG}`, rules: [{ type: "expression", priority: 1, formulae: [`AND(ISNUMBER($B${DA}),ISNUMBER($I${DA}),$B${DA}*2<$I${DA})`], style: { font: { bold: true, color: { argb: "FFB54708" } }, fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFFFE6CC" } } } }] });
  }

  // ---- Palmari per giorno: le righe sono in fila per palmare e per giorno, così ogni formula legge solo quelle subito sopra
  // (con COUNTIFS e SUMIFS su tutto il foglio erano decine di milioni di confronti: sul telefono il file si bloccava)
  const inFila = [...d.palmari].sort((a, b) => a.pda - b.pda || a.data.localeCompare(b.data)), ultimaP = Math.max(DA, DA + inFila.length - 1), meno = (s: string, n: number) => new Date(Date.parse(`${s}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
  let inMeno = 0; const delMese = d.palmari.filter((y) => y.data.startsWith(d.mese)), perPda = new Map<number, { giorni: number; esiti: number; consegnate: number; sotto: number; meno: number; solito: boolean }>();
  inFila.forEach((y, i) => {
    const n = DA + i;
    if (!y.data.startsWith(d.mese)) { metti(pp, C_PP, [giorno(y.data), y.pda, y.esiti, y.consegnate]); return; }
    let da = i; while (da > 0 && inFila[da - 1].pda === y.pda && inFila[da - 1].data >= meno(y.data, 35)) da--;
    const pr = inFila.slice(da, i), e = pr.reduce((a, z) => a + z.esiti, 0), c = pr.reduce((a, z) => a + z.consegnate, 0), solita = pr.length >= MIN_STAMPE && e ? c / e : null, su = (l: string) => `${l}${DA + da}:${l}${n - 1}`;
    const perse = solita !== null && y.esiti >= MIN_ESITI && solita - y.consegnate / y.esiti >= PUNTI_SOTTO - 1e-9 ? Math.max(0, Math.round(solita * y.esiti - y.consegnate)) : 0; inMeno += perse;
    const q = perPda.get(y.pda) ?? { giorni: 0, esiti: 0, consegnate: 0, sotto: 0, meno: 0, solito: false }; perPda.set(y.pda, { giorni: q.giorni + 1, esiti: q.esiti + y.esiti, consegnate: q.consegnate + y.consegnate, sotto: q.sotto + (perse > 0 ? 1 : 0), meno: q.meno + perse, solito: q.solito || solita !== null });
    metti(pp, C_PP, [giorno(y.data), y.pda, y.esiti, y.consegnate, f(`IF(C${n}=0,"",D${n}/C${n})`, y.esiti ? y.consegnate / y.esiti : null), ...(pr.length ? [f(`COUNT(${su("C")})`, pr.length), f(`IF(OR(F${n}<${PAR.minStampe},SUM(${su("C")})=0),"",SUM(${su("D")})/SUM(${su("C")}))`, solita), f(`IF(G${n}="",0,IF(AND(C${n}>=${PAR.minEsiti},ROUND(G${n}-E${n},9)>=${PAR.sotto}),MAX(0,ROUND(G${n}*C${n}-D${n},0)),0))`, perse)] : [0, null, 0])]);
  });
  const primo = giorno(`${d.mese}-01`)!, inMese = `">="&DATE(${primo.getUTCFullYear()},${primo.getUTCMonth() + 1},1)`, sm = (k0: "esiti" | "consegnate") => delMese.reduce((a, y) => a + y[k0], 0), resaP = sm("esiti") ? sm("consegnate") / sm("esiti") : null;
  if (inFila.length) { const n = ultimaP + 1; metti(pp, C_PP, ["Totale del mese", null, f(`SUMIFS(C${DA}:C${ultimaP},A${DA}:A${ultimaP},${inMese})`, sm("esiti")), f(`SUMIFS(D${DA}:D${ultimaP},A${DA}:A${ultimaP},${inMese})`, sm("consegnate")), f(`IF(C${n}=0,"",D${n}/C${n})`, resaP), null, null, f(`SUM(H${DA}:H${ultimaP})`, inMeno)], "totale"); }

  // ---- Palmari: una riga per palmare
  const classifica = [...perPda.entries()].sort((a, b) => b[1].meno - a[1].meno || b[1].sotto - a[1].sotto || a[0] - b[0]), ultimaC = Math.max(DA, DA + classifica.length - 1), tp = ultimaC + 1, pg = (c: string) => `${PP}!$${c}$${DA}:$${c}$${ultimaP}`, sp = (c: string, v: number) => f(`SUM(${c}${DA}:${c}${ultimaC})`, v);
  for (const [pda, y] of classifica) {
    const n = p.rowCount + 1, w = `${pg("B")},A${n},${pg("A")},${inMese}`, conSolito = `COUNTIFS(${pg("B")},A${n},${pg("G")},">=0")=0`;
    metti(p, C_PALMARI, [pda, f(`COUNTIFS(${w})`, y.giorni), f(`SUMIFS(${pg("C")},${w})`, y.esiti), f(`SUMIFS(${pg("D")},${w})`, y.consegnate), f(`IF(C${n}=0,"",D${n}/C${n})`, y.esiti ? y.consegnate / y.esiti : null), f(`IF(${conSolito},"",COUNTIFS(${pg("B")},A${n},${pg("H")},">0"))`, y.solito ? y.sotto : null), f(`IF(${conSolito},"",SUMIFS(${pg("H")},${pg("B")},A${n}))`, y.solito ? y.meno : null)]);
  }
  if (classifica.length) { p.autoFilter = { from: { row: DA - 1, column: 1 }, to: { row: ultimaC, column: C_PALMARI.length } }; metti(p, C_PALMARI, ["Totale", sp("B", delMese.length), sp("C", sm("esiti")), sp("D", sm("consegnate")), f(`IF(C${tp}=0,"",D${tp}/C${tp})`, resaP), sp("F", classifica.reduce((a, [, y]) => a + y.sotto, 0)), sp("G", inMeno)], "totale"); }

  // ---- Motivi
  const ultimaM = Math.max(DA, DA + d.motivi.length - 1), mg = (c: string) => `${M}!$${c}$${DA}:$${c}$${ultimaM}`, totM = d.motivi.reduce((a, y) => a + y.quanti, 0);
  for (const y of d.motivi) metti(m, C_MOTIVI, [giorno(y.data), y.nome, y.noi ? "sì" : "no", y.quanti]);
  if (d.motivi.length) { m.autoFilter = { from: { row: DA - 1, column: 1 }, to: { row: ultimaM, column: 4 } }; metti(m, C_MOTIVI, ["Totale", null, null, f(`SUM(D${DA}:D${ultimaM})`, totM)], "totale"); }

  // ---- Penali arrivate
  const ultimaX = Math.max(DA, DA + d.penali.length - 1), xg = (c: string) => `${X}!$${c}$${DA}:$${c}$${ultimaX}`, totX = centesimi(d.penali.reduce((a, y) => a + y.euro, 0));
  for (const y of d.penali) {
    const n = x.rowCount + 1, [a, b] = y.mandato.split("-").map(Number);
    const q = metti(x, C_PENALI, [giorno(`${y.mandato}-01`), y.causale, y.famiglia, y.numero, y.euro, giorno(y.giorno), y.dove || null, y.dicono, y.esito, y.chiedo, { formula: `EOMONTH(A${n},0)+30`, result: new Date(Date.UTC(a, b, 30)) }, y.sigle || "cambia caso per caso", y.file || null, y.riga]);
    if (y.esito === DA_CONTESTARE) for (const c of [9, 10, 11]) { q.getCell(c).font = scritta({ bold: true, color: { argb: "FFB42318" } }); }
  }
  if (d.penali.length) { x.autoFilter = { from: { row: DA - 1, column: 1 }, to: { row: ultimaX, column: C_PENALI.length } }; metti(x, C_PENALI, ["Totale", f(`COUNTA(B${DA}:B${ultimaX})`, d.penali.length), null, null, f(`SUM(E${DA}:E${ultimaX})`, totX)], "totale"); }

  // ---- Regole, parola per parola
  reg.columns = [{ width: 24 }, { width: 44 }, { width: 28 }, { width: 90 }, { width: 60 }];
  testata(reg, "Le regole di GLS, copiate parola per parola", "«[…]» = un pezzo saltato. «Vuol dire» è la nostra spiegazione, non il testo della regola."); intesta(reg, ["Regola", "Documento", "Dove", "Cosa dice", "Vuol dire"]);
  for (const q of Object.values(REGOLE_GLS)) reg.addRow([q.sigla, q.documento, q.dove, `«${q.testo}»`, q.vuolDire]).eachCell((c) => { c.alignment = { wrapText: true, vertical: "top" }; });

  // ---- Prova del nove: «confrontato con» è il sito, letto a parte, o un altro foglio di questo file
  prova.columns = [{ width: 58 }, { width: 18 }, { width: 18 }, { width: 14 }, { width: 18 }, { width: 80 }];
  testata(prova, "Prova del nove: i conti di questo file tornano?", "«Nel file» è una formula. «Confrontato con» è il numero del sito, letto a parte, oppure un altro foglio di questo file: lo dice l'ultima colonna."); intesta(prova, ["Cosa", "Nel file", "Confrontato con", "Differenza", "Torna?", "Da sapere"]);
  const t = (c: string) => `${G}!${c}${tg}`, v = (c: string, val: number | null) => (ha ? f(t(c), val) : f(`""`, null));
  type Confronto = { cosa: string; nel: F; con: F | number | null; fmt: string; tolleranza: number; sapere: string; /** se è vero, la differenza l'ha fatta chi ha cambiato una cella gialla */ cambiato?: string };
  const pv: Confronto[] = [
    { cosa: "Pacchi affidati nel mese", nel: v("B", aff), con: d.sito.affidate, fmt: NUM, tolleranza: 0.5, sapere: "Il foglio Giorni contro il totale del mandato, letto a parte dal sito." }, { cosa: "Consegnati nel mese", nel: v("C", cons), con: d.sito.consegnate, fmt: NUM, tolleranza: 0.5, sapere: "Il foglio Giorni contro il totale del mandato, letto a parte dal sito." },
    { cosa: "Resa stimata del contratto", nel: v("G", resaC), con: d.sito.resaContratto, fmt: "0.0000%", tolleranza: 0.000001, sapere: "La formula del foglio Giorni contro il conto della pagina." },
    { cosa: "Righe trovate nelle stampe, senza le ferme", nel: f(`COUNTA(${rg("C")})-COUNTIF(${rg("B")},"${FERMA.voce}")`, righe.filter((y) => y.gruppo !== "ferme").length), con: d.sito.daChiudere, fmt: NUM, tolleranza: 0.5, sapere: "Quante righe ha «Da chiudere» contro quante ne conta il sito nei giorni letti." },
    { cosa: "Righe ancora aperte: Giorni e Da chiudere", nel: f(ha ? `SUM(${G}!L${tg}:P${tg})` : "0", [0, 1, 2, 3, 4].reduce((a, i) => a + (verde(i) ?? 0), 0)), con: f(`COUNTIF(${rg("I")},"sì")+COUNTIF(${rg("I")},"da controllare")`, daFare.length), fmt: NUM, tolleranza: 0.5, sapere: "Due fogli di questo file: contate giorno per giorno e contate nell'elenco." },
    { cosa: "Consegne non riuscite: foglio Motivi", nel: d.motivi.length ? f(`${M}!D${ultimaM + 1}`, totM) : f(`""`, null), con: d.sito.nonRiuscite, fmt: NUM, tolleranza: 0.5, sapere: "La somma dei motivi contro i pacchi con esito meno i consegnati, letti a parte dal sito." }, { cosa: "Consegne non riuscite: foglio Palmari", nel: f(classifica.length ? `${P}!C${tp}-${P}!D${tp}` : "0", sm("esiti") - sm("consegnate")), con: d.sito.nonRiuscite, fmt: NUM, tolleranza: 0.5, sapere: "La somma dei palmari contro lo stesso numero del sito." },
    { cosa: "Consegne in meno dei palmari sotto il loro solito", nel: f(classifica.length ? `${P}!G${tp}` : "0", inMeno), con: d.sito.inMeno, fmt: NUM, tolleranza: 0.5, sapere: "Rifatte qui riga per riga, contro il conto della pagina. Se cambi una soglia dei palmari è giusto che i due numeri siano diversi.", cambiato: `OR(${PAR.minEsiti}<>${MIN_ESITI},${PAR.minStampe}<>${MIN_STAMPE},${PAR.sotto}<>${PUNTI_SOTTO})` },
    { cosa: "Penali arrivate, in euro", nel: f(d.penali.length ? `${X}!E${ultimaX + 1}` : "0", totX), con: d.sito.penali, fmt: EUR, tolleranza: 0.005, sapere: "La somma delle penali contro il totale delle sanzioni nei mandati, letto a parte." },
  ];
  const numero = (q: F | number | null) => (q === null ? null : typeof q === "number" ? q : typeof q.result === "number" ? q.result : null), esiti = pv.map((q) => { const a = numero(q.nel), b = numero(q.con); return a === null || b === null ? "manca un dato" : Math.abs(a - b) < q.tolleranza ? "torna" : "NON TORNA"; });
  pv.forEach((q, i) => {
    const n = prova.rowCount + 1, a = numero(q.nel), b = numero(q.con), no = q.cambiato ? `IF(${q.cambiato},"soglia cambiata","NON TORNA")` : `"NON TORNA"`;
    const y = prova.addRow([q.cosa, q.nel, q.con, f(`IF(OR(B${n}="",C${n}=""),"",B${n}-C${n})`, a === null || b === null ? null : a - b), f(`IF(D${n}="","manca un dato",IF(ABS(D${n})<${q.tolleranza},"torna",${no}))`, esiti[i]), q.sapere]);
    y.eachCell((c) => { c.alignment = { vertical: "top" }; }); for (const c of [2, 3, 4]) y.getCell(c).numFmt = q.fmt; y.getCell(5).font = scritta({ bold: true }); y.getCell(5).alignment = { horizontal: "center", vertical: "top" }; y.getCell(6).alignment = TESTO;
  });
  prova.addConditionalFormatting({ ref: `E4:E${prova.rowCount}`, rules: [{ type: "containsText", operator: "containsText", text: "NON", priority: 1, style: { font: { color: { argb: "FFB42318" } } } }] });

  // ---- Riepilogo. In testa le risposte, poi cosa fare, la resa, i motivi e le penali: tutto a formule
  riep.columns = [{ width: 50 }, { width: 19 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 84 }];
  testata(riep, `GLS Castel Maggiore: il controllo di ${d.nome}`, `Scaricato il ${new Date(d.scaricatoIl).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" })}. Tocca un numero: la formula in alto dice da dove viene.`); riep.addRow([]);
  intesta(riep, ["Domanda", "Risposta", "Numero", "Dove si vede", "", "Cosa vuol dire"]);
  const RI = riep.rowCount + 1, QUANTE = 8; for (let i = 0; i < QUANTE; i++) riep.addRow([]);
  const sez = (s: string) => { riep.addRow([]); riep.addRow([s]).font = scritta({ bold: true, size: 12 }); };
  const formati = (q: ExcelJS.Row, fmt: readonly (string | null)[]) => { fmt.forEach((s, i) => { const c = q.getCell(i + 2); if (s) c.numFmt = s; }); return q; };

  sez("Cosa fare adesso, in ordine"); if (d.scade) { const q = riep.addRow([`Prima di tutto: contesta la penale arrivata. ${d.scade}`]); q.font = scritta({ bold: true, color: { argb: "FFB42318" } }); }
  intesta(riep, ["Cosa", "In tutto", "Ancora da fare", "Come minimo, in euro", "Se va male, in euro", "Cosa fare, e la regola"]);
  // nessuna stampa letta: non sono zero righe, è che non si sa
  const stampe = d.giorni.some(letta), seSiSa = (q: F) => (stampe ? q : null);
  const v0 = riep.rowCount + 1, rTot = v0 + VOCI.length;
  VOCI.forEach((y, i) => {
    const n = v0 + i, sue = righe.filter((z) => z.voce === y.voce), resta = quante("sì", y.voce) + quante("da controllare", y.voce);
    const q = formati(riep.addRow([y.voce, seSiSa(f(`COUNTIFS(${rg("B")},A${n})`, sue.length)), seSiSa(f(`COUNTIFS(${rg("B")},A${n},${rg("I")},"sì")+COUNTIFS(${rg("B")},A${n},${rg("I")},"da controllare")`, resta)), seSiSa(f(`SUMIFS(${rg("J")},${rg("B")},A${n})`, euroDiR(sue))), seSiSa(f(`C${n}*${K}!$C$${VOCE_DA + i}`, centesimi(resta * y.alto))), `${y.fai} Regola: ${REGOLE_GLS[y.regola].sigla}. ${y.nota}`]), [NUM, NUM, EUR_O_NIENTE, EUR_O_NIENTE]);
    q.eachCell((c) => { c.alignment = { vertical: "top" }; }); q.getCell(6).alignment = TESTO;
  });
  const male = centesimi(VOCI.reduce((a, y) => a + centesimi((quante("sì", y.voce) + quante("da controllare", y.voce)) * y.alto), 0));
  const tv = grassetto(formati(riep.addRow(["Totale", seSiSa(f(`SUM(B${v0}:B${rTot - 1})`, righe.length)), seSiSa(f(`SUM(C${v0}:C${rTot - 1})`, daFare.length)), seSiSa(f(`SUM(D${v0}:D${rTot - 1})`, minimo)), seSiSa(f(`SUM(E${v0}:E${rTot - 1})`, male)), `«Se va male»: ogni ritiro da chiarire è stato dimenticato e nessun foglio firmato si trova. I 2,50 € al giorno delle ferme non ci sono.${d.alGiorno === null ? "" : ` Di solito arrivano circa ${Math.round(d.alGiorno)} € di penali per giorno lavorato, senza resa mancata e arretrato del lunedì.`}`]), [NUM, NUM, EUR, EUR])); tv.eachCell((c) => { c.alignment = { vertical: "top" }; }); tv.getCell(6).alignment = TESTO;

  sez("La resa");
  const num = (a: string, val: F, fmt: string, spiega: string | F) => { const q = riep.addRow([a, val, null, null, null, spiega]); q.eachCell((c) => { c.alignment = { vertical: "top" }; }); q.getCell(2).numFmt = fmt; q.getCell(2).font = scritta({ bold: true }); q.getCell(6).alignment = TESTO; q.getCell(6).font = scritta({ color: { argb: MUTO } }); return q.number; };
  num("Pacchi affidati agli autisti", v("B", aff), NUM, "Somma del foglio Giorni."); num("Consegnati", v("C", cons), NUM, "Somma del foglio Giorni, GLS Point compreso."); num("Resa dei soli pacchi usciti", v("F", resaU), PCT, "Consegnati ÷ affidati.");
  const rc = num("Resa come la conta il contratto (stima)", v("G", resaC), PCT, "Consegnati ÷ (affidati + rimasti in deposito), solo nei giorni che hanno mandato e report. Quella ufficiale la calcola GLS.");
  num("Giorni contati in questa stima", f(ha ? `COUNTIFS(${gg("B")},"<>",${gg("E")},"<>")` : "0", conRep.length), NUM, `Su ${d.giorni.length} giorni di lavoro.${d.senzaMandato ? ` Senza mandato: ${d.senzaMandato}.` : ""}${d.senzaReport ? ` Senza report della sede: ${d.senzaReport}.` : ""}`);
  const confrontabili = d.giorni.filter((y) => y.affidate !== null && y.previsti !== null).length, dueNumeri = `SUMPRODUCT((${gg("B")}<>"")*(${gg("I")}<>""))`;
  num("Giorni insoliti", f(ha ? `IF(${dueNumeri}=0,"",SUMPRODUCT((${gg("B")}<>"")*(${gg("I")}<>"")*(${gg("B")}*2<${gg("I")})))` : `""`, confrontabili ? d.giorni.filter(insolito).length : null), NUM, `Con meno della metà dei pacchi previsti da GLS: in «Giorni» sono in arancione. ${confrontabili ? `Guardati ${confrontabili} giorni, quelli con la previsione. ` : "Non si sa: mancano le previsioni di GLS. "}Possono essere uno sciopero o un file a metà, e spostano la resa del mese.`);
  const punti = resaC === null ? null : Math.max(0, RESA_MALUS - resaC) * 100;
  const pu = num("Punti sotto la soglia del malus", f(`IF(B${rc}="","",MAX(0,${PAR.malus}-B${rc})*100)`, punti), "0.0", "La soglia del foglio «Soglie e importi» meno la resa stimata."), malusVale = d.mese >= MESE_MALUS;
  const pc = num("Quanto fatturato può togliere il contratto", f(`IF(B${pu}="","",B${pu}/100*${PAR.peso})`, punti === null ? null : (punti / 100) * PESO), "0.00%", malusVale ? "Punti sotto × il peso scritto in «Soglie e importi». Il contratto lo permette: non vuol dire che GLS lo abbia già applicato." : "ATTENZIONE: il malus vale dal 1/10/2026. Per questo mese il conto è solo un esempio.");
  num("In euro", f(`IF(B${pc}="","",IF(${PAR.fatturato}="","scrivi il fatturato in «Soglie e importi»",B${pc}*${PAR.fatturato}))`, punti === null ? null : "scrivi il fatturato in «Soglie e importi»"), EUR, "Si calcola appena scrivi il fatturato del mese nella cella gialla.");

  sez("Perché le consegne non sono riuscite"); intesta(riep, ["Motivo", "Quante", "Sul totale", "Da spiegare noi"]);
  const nomi = [...new Map(d.motivi.map((y) => [y.nome, y.noi])).entries()].map(([nome, noi]) => ({ nome, noi, q: d.motivi.filter((y) => y.nome === nome).reduce((a, y) => a + y.quanti, 0) })).sort((a, b) => b.q - a.q), m0 = riep.rowCount + 1, mt = m0 + nomi.length;
  for (const y of nomi) { const n = riep.rowCount + 1; formati(riep.addRow([y.nome, f(`SUMIFS(${mg("D")},${mg("B")},A${n})`, y.q), f(`IF(B$${mt}=0,"",B${n}/B$${mt})`, totM ? y.q / totM : null), y.noi ? "sì" : "no"]), [NUM, PCT]).getCell(4).alignment = { horizontal: "center" }; }
  if (nomi.length) grassetto(formati(riep.addRow(["Totale", f(`SUM(B${m0}:B${mt - 1})`, totM), f(`IF(B${mt}=0,"",1)`, totM ? 1 : null), null]), [NUM, PCT])); else riep.addRow(["Di questo mese non ci sono i motivi."]);

  sez(`Le penali arrivate ${d.penaliDi}`); intesta(riep, ["Tipo", "Quante", "Euro", "Sul totale"]);
  const fam = [...new Set(d.penali.map((y) => y.famiglia))].map((nome) => { const q = d.penali.filter((y) => y.famiglia === nome); return { nome, q: q.length, e: centesimi(q.reduce((a, z) => a + z.euro, 0)) }; }).sort((a, b) => b.e - a.e), f0 = riep.rowCount + 1, ft = f0 + fam.length;
  for (const y of fam) { const n = riep.rowCount + 1; formati(riep.addRow([y.nome, f(`COUNTIFS(${xg("C")},A${n})`, y.q), f(`SUMIFS(${xg("E")},${xg("C")},A${n})`, y.e), f(`IF(C$${ft}=0,"",C${n}/C$${ft})`, totX ? y.e / totX : null)]), [NUM, EUR, PCT]); }
  if (fam.length) grassetto(formati(riep.addRow(["Totale", f(`SUM(B${f0}:B${ft - 1})`, d.penali.length), f(`SUM(C${f0}:C${ft - 1})`, totX), f(`IF(C${ft}=0,"",1)`, totX ? 1 : null)]), [NUM, EUR, PCT])); else riep.addRow(["Nessuna penale nei mandati di quest'anno."]);

  // le risposte: a mese aperto si dice «Finora», con dei giorni che mancano «nei giorni contati», e dove un dato manca «Non lo so»
  const parte = conRep.length < d.giorni.length, pochi = !d.inCorso && conRep.length * 2 < d.giorni.length, dico = (s: string) => (pochi ? "Non lo so" : d.inCorso ? `Finora ${s}` : `${s[0].toUpperCase()}${s.slice(1)}${parte ? ", nei giorni contati" : ""}`), si = dico("sì"), no = dico("no"), E = `'Prova del nove'!$E$4:$E$${prova.rowCount}`;
  const buchi = d.giorniSenzaStampe, cieco = !stampe || buchi * 2 > d.giorni.length, primaNap = righe.findIndex((y) => stato(y) === "da controllare"), mancano = !buchi ? "" : ` Senza stampe, o non lette: ${buchi > 8 ? `${buchi} giorni` : `${buchi === 1 ? "giorno" : "giorni"} ${d.senzaStampe}`}. Lì non si sa.`;
  const daContestare = d.penali.filter((y) => y.esito === DA_CONTESTARE).length, nonCercate = d.penali.filter((y) => y.esito === NON_CERCATA).length, aperte = quante("sì"), daControllare = quante("da controllare"), quanteEsito = (s: string) => esiti.filter((y) => y === s).length;
  const perc = (cella: string) => `ROUND(${cella}*100,1)&"%"`, vai = (nome: string, cella = "A1") => f(`HYPERLINK("#'${nome}'!${cella}","Apri «${nome}»")`, `Apri «${nome}»`), contati = `Contati ${conRep.length === 1 ? "un giorno" : `${conRep.length} giorni`} su ${d.giorni.length}. `;
  const numeroDi = (formula: string, q: number): F | string => (cieco ? "" : f(formula, q)), rispostaDi = (cella: string, seSi: string, q: number, seNo = buchi ? "Non risulta" : "No"): F | string => { return cieco ? "Non lo so" : f(`IF(${cella}>0,"${seSi}","${seNo}")`, q > 0 ? seSi : seNo); };
  const niente = buchi ? "Per ora niente" : "Niente";
  const risposte: { domanda: string; risposta: F | string; numero: F | string; fmt: string; dove: F; spiega: F | string }[] = [
    { domanda: "Abbiamo rispettato la resa del contratto?", risposta: f(`IF(B${rc}="","Non lo so",IF(B${rc}>=${PAR.contratto},"${si}","${no}"))`, resaC === null ? "Non lo so" : resaC >= RESA_CONTRATTO ? si : no), numero: f(`B${rc}`, resaC), fmt: PCT, dove: vai("Giorni"), spiega: f(`"Il minimo è il "&${perc(PAR.contratto)}&". ${contati}È una stima nostra: quella ufficiale la calcola GLS."`, `Il minimo è il ${RESA_CONTRATTO * 100}%. ${contati}È una stima nostra: quella ufficiale la calcola GLS.`) },
    { domanda: "Il contratto permette di toglierci fatturato (malus)?", risposta: malusVale ? f(`IF(B${pu}="","Non lo so",IF(B${pu}>0,"${si}","${no}"))`, punti === null ? "Non lo so" : punti > 0 ? si : no) : "No", numero: malusVale ? f(`B${pc}`, punti === null ? null : (punti / 100) * PESO) : "", fmt: "0.00%", dove: vai("Soglie e importi"),
      spiega: malusVale ? f(`"È la parte di fatturato del mese che può togliere, se la resa è sotto il "&${perc(PAR.malus)}&". ${contati}Non vuol dire che l'abbia fatto. La penale «Resa mancata» è un'altra cosa."`, `È la parte di fatturato del mese che può togliere, se la resa è sotto il ${RESA_MALUS * 100}%. ${contati}Non vuol dire che l'abbia fatto. La penale «Resa mancata» è un'altra cosa.`) : "Il malus vale dal 1/10/2026. La penale «Resa mancata» è un'altra cosa: può arrivare lo stesso." },
    { domanda: "Resta qualcosa da chiudere?", risposta: rispostaDi(`C${RI + 2}`, "Sì", aperte), numero: numeroDi(`COUNTIF(${rg("I")},"sì")`, aperte), fmt: NUM, dove: vai("Da chiudere"), spiega: `${cieco ? "Le stampe di questo mese mancano o non sono state lette." : `In testa all'elenco ci sono le più recenti.${mancano}`}` },
    { domanda: "Ci sono fogli firmati (NAP) da controllare?", risposta: rispostaDi(`C${RI + 3}`, "Sì", daControllare), numero: numeroDi(`COUNTIF(${rg("I")},"da controllare")`, daControllare), fmt: NUM, dove: vai("Da chiudere", `A${DA + Math.max(0, primaNap)}`), spiega: `Sono i ritiri a vuoto. Nella colonna gialla scrivi «sì» se il foglio c'è, «no» se manca.${buchi ? " Mancano gli stessi giorni." : ""}` },
    { domanda: "Quanto costerebbero, come minimo, se GLS le contestasse tutte?", risposta: rispostaDi(`C${RI + 4}`, "Almeno", minimo, niente), numero: numeroDi(`D${rTot}`, minimo), fmt: EUR, dove: vai("Da chiudere"), spiega: "Con l'importo più basso di ogni regola, e senza i fogli firmati. Di solito però ne contestano una piccola parte." },
    { domanda: "E se andasse male?", risposta: rispostaDi(`C${RI + 5}`, "Circa", male, niente), numero: numeroDi(`E${rTot}`, male), fmt: EUR, dove: vai("Soglie e importi"), spiega: "Tutto compreso: ogni ritiro da chiarire dimenticato e nessun foglio firmato trovato. Scende ogni volta che scrivi «sì»." },
    { domanda: "Ci sono penali arrivate da contestare?", risposta: f(`IF(C${RI + 6}>0,"Sì",IF(COUNTIF(${xg("I")},"${NON_CERCATA}")>0,"Non lo so ancora","No"))`, daContestare ? "Sì" : nonCercate ? "Non lo so ancora" : "No"), numero: f(`COUNTIF(${xg("I")},"${DA_CONTESTARE}")`, daContestare), fmt: NUM, dove: vai("Penali arrivate", `A${DA}`), spiega: d.scade ?? `Quelle che i nostri file smentiscono, ancora entro i 30 giorni.${nonCercate ? ` Di altre ${nonCercate} non abbiamo ancora cercato le prove.` : ""}` },
    { domanda: "I conti di questo file tornano?", risposta: f(`IF(COUNTIF(${E},"NON TORNA")>0,"No",IF(COUNTIF(${E},"manca un dato")>0,"In parte","Sì"))`, quanteEsito("NON TORNA") ? "No" : quanteEsito("manca un dato") ? "In parte" : "Sì"), numero: f(`COUNTIF(${E},"torna")`, quanteEsito("torna")), fmt: `0" su ${pv.length}"`, dove: vai("Prova del nove"),
      spiega: f(`IF(COUNTIF(${E},"NON TORNA")>0,"Guarda le righe «NON TORNA» nella Prova del nove: gli altri conti tornano.",IF(COUNTIF(${E},"soglia cambiata")>0,"Uno non si può confrontare: hai cambiato una soglia dei palmari.","I totali rifatti qui dalle formule, contro quelli del sito."))`, quanteEsito("NON TORNA") ? "Guarda le righe «NON TORNA» nella Prova del nove: gli altri conti tornano." : "I totali rifatti qui dalle formule, contro quelli del sito.") },
  ];
  risposte.forEach((y, i) => {
    const q = riep.getRow(RI + i); q.values = [y.domanda, y.risposta, y.numero, y.dove, null, y.spiega]; q.height = 34;
    for (const c of [1, 4]) q.getCell(c).alignment = { vertical: "middle", wrapText: c === 1 }; q.getCell(1).font = scritta();
    for (const c of [2, 3]) { q.getCell(c).font = scritta({ bold: true, size: 13 }); q.getCell(c).alignment = { vertical: "middle", horizontal: "center", wrapText: true }; }
    q.getCell(3).numFmt = y.fmt; q.getCell(4).font = scritta({ color: { argb: LINK }, underline: true }); q.getCell(6).font = scritta({ color: { argb: MUTO } }); q.getCell(6).alignment = { ...TESTO, vertical: "middle" };
  });

  // ---- Come si legge: ogni foglio e ogni colonna, in parole
  come.columns = [{ width: 24 }, { width: 38 }, { width: 110 }];
  testata(come, "Come si legge questo file", "Ogni colonna: cosa dice, da dove viene, come si calcola. Le stesse parole sono nella nota sul titolo di ogni colonna."); intesta(come, ["Foglio", "Colonna", "Spiegazione"]);
  const dire = (a: string, b: string, c: string) => come.addRow([a, b, c]).eachCell((z) => { z.alignment = { wrapText: true, vertical: "top" }; });
  dire("Per cominciare", "Riepilogo", "Le risposte. Il collegamento accanto porta al foglio. Tocca un numero e guarda la formula nella barra in alto: dice da dove viene.");
  dire("Per cominciare", "Dove si scrive", "Solo nelle celle gialle. In «Da chiudere» scrivi «sì» quando una riga è a posto. In «Soglie e importi» puoi cambiare un importo o una soglia: il resto si rifà.");
  dire("Per cominciare", "Risalire alla prova", "In «Da chiudere» ogni riga dice il file di GLS e il numero di riga. Scarica quel file da «Carica i file GLS», aprilo e vai a quella riga.");
  dire("Per cominciare", "Filtrare", "Le frecce sui titoli mostrano solo le righe che ti servono. In «Da chiudere» il totale segue il filtro; negli altri fogli è sempre di tutte le righe.");
  dire("Quello che non c'è", "Servizi con un orario o un documento", "Exchange, Express 12, entro le 12 e documenti di ritorno nei file di GLS non si riconoscono. C'è solo il numero che ha detto la sede."); dire("Quello che non c'è", "Merce mai uscita", "Le spedizioni rimaste in deposito senza mai uscire non sono nelle stampe: sono nel Report FIFO della sede, con FIFO ALERT = SI."); dire("Quello che non c'è", "Resa mancata (SA10)", "Il suo importo dipende dall'obiettivo che GLS dà alla sede e da quante spedizioni sono in ritardo di uno, due o tre giorni: con questi file non si calcola.");
  for (const [nome, col] of [["Giorni", C_GIORNI], ["Da chiudere", C_RIGHE], ["Palmari", C_PALMARI], ["Motivi", C_MOTIVI], ["Penali arrivate", C_PENALI], ["Palmari per giorno", C_PP]] as const) for (const c of col) dire(nome, c.t, c.nota);
  return wb;
}
export const fileMattina = async (d: DatiExcelMattina): Promise<Uint8Array> => allargaNote(await xlsxPerExcel(excelMattina(d)));
