/**
 * Riconoscimento dei file da caricare (prompt «sito intelligente», fase 5): dal contenuto (fogli, intestazioni, testo del
 * PDF) e, dove serve, dal nome, il sito dice che file è, dove va caricato, il periodo e la station che legge dal nome.
 * Usa le stesse funzioni con cui ogni pagina riconosce il suo file: nessuna regola nuova. Regole pure; la lettura del
 * file (Excel, CSV, PDF) sta in src/lib/riconosciFile.ts, nel browser.
 */
import { percorsoMenu } from "@/components/navModel";
import { text, type SheetGrid } from "@/domain/presenze/grid";
import { isAdit } from "@/domain/costi/adit";
import { isPayroll } from "@/domain/costi/payroll";
import { isAnagraficaCDL } from "@/domain/costi/anagrafica";
import { isReportOreAdecco } from "@/domain/personale/oreAdecco";
import { leggiQueryStd } from "@/domain/personale/std";
import { isRegistroMalattie } from "@/domain/personale/certificati";
import { isIntestazioneMog } from "@/domain/mog/mog";
import { FOGLI_CONSUNTIVO } from "@/domain/consuntivo/completo";
import { isCensimento, isMappaTelepass } from "@/domain/telepass/anagrafiche";
import { isQ8 } from "@/domain/telepass/q8";
import { isTelepassCsv } from "@/domain/telepass/telepass";
import { isAreaC } from "@/domain/telepass/areaC";
import { leggiFatturaEuropcar } from "@/domain/flotta/fattureNoleggio";
import { isPresenzeGls } from "@/domain/gls/presenze";
import { isBadgebox, NOME_BADGEBOX } from "@/domain/gls/badgebox";
import { isGiornalieroGls, isTimbrature, isZucchetti, leggiZucchetti } from "@/domain/gls/verifica";
import { classificaTesto } from "@/domain/gls/lettoriTxt";
import { classificaXlsx, type Cella } from "@/domain/gls/lettoriXlsx";
import { COSA_E, FRASE_STAMPA_SBAGLIATA, FRASE_STATO_PARCO, NOME_TIPO, dataDelNome, type TipoFile } from "@/domain/gls/fileGls";
import { leggiForm } from "@/domain/dpi/dpi";
import { leggiFileCensimento } from "@/domain/telefoni/censimentoSim";
import { leggiRmpp, meseRmpp } from "@/domain/telepass/rmpp";
import { isFlexHeader } from "@/domain/presenze/flex";
import { isZucchettiName } from "@/domain/presenze/controlloFineMese";
import { stationFromName } from "@/domain/presenze/regole";
import { tipoFromName } from "@/domain/presenze/tracking";

/** Dove va un file: indirizzo, zona di caricamento (il titolo della Dropzone, per caricarlo da solo all'arrivo) e il posto nel menu, preso dal menu vero. */
export type Destinazione = { id: string; nome: string; href: string; zona: string | null; pagina: string };
/** Un'altra pagina che usa lo stesso file: si dice quando serve portarlo anche lì. */
export type AncheQui = Destinazione & { quando: string };
export type Riconosciuto = Destinazione & { periodo: string | null; station: string | null; perche: string; anche?: AncheQui };
/** File che non si caricano nel sito: si dice cosa farne. */
export type DaNonCaricare = { nonServe: true; nome: string; cosa: string };
export type Lettura = { nome: string; csv?: string; fogli?: SheetGrid[]; pdf?: string; json?: unknown };

/** Zona di Presenze Amazon → Archivio file (non è una Dropzone: ha il suo archivio, ma prende il file all'arrivo allo stesso modo). */
export const ZONA_PRESENZE = "Presenze";
export const ZONA_HARMONY = "Trascina qui lo ZIP settimanale di Harmony";

export const DESTINAZIONI: Record<string, Destinazione> = {
  adit: { id: "adit", nome: "Fattura dell'agenzia (ADIT di Adecco)", href: "/costi/consuntivo", zona: "Trascina qui la fattura ADIT o i Costi del personale PS", pagina: percorsoMenu("/costi/consuntivo", "Consuntivo") },
  "ore-adecco": { id: "ore-adecco", nome: "Report ore lavorate di Adecco", href: "/costi/consuntivo", zona: "Trascina qui la fattura ADIT o i Costi del personale PS", pagina: percorsoMenu("/costi/consuntivo", "Consuntivo") },
  payroll: { id: "payroll", nome: "Paghe («Costi del personale PS», il payroll)", href: "/costi/consuntivo", zona: "Trascina qui la fattura ADIT o i Costi del personale PS", pagina: percorsoMenu("/costi/consuntivo", "Consuntivo") },
  cdl: { id: "cdl", nome: "File dei costi delle persone (CDL)", href: "/costi/parametri#anagrafica", zona: "Trascina qui l'anagrafica CDL", pagina: percorsoMenu("/costi/parametri", "Parametri e anagrafica") },
  mog: { id: "mog", nome: "File MOG di Adecco", href: "/costi/parametri#mog", zona: "Trascina qui il file MOG di Adecco", pagina: percorsoMenu("/costi/parametri", "Parametri e anagrafica") },
  "mog-aumenti": { id: "mog-aumenti", nome: "Aumenti MOG", href: "/costi/parametri#mog", zona: "Trascina qui gli aumenti MOG (PDF e/o Excel)", pagina: percorsoMenu("/costi/parametri", "Parametri e anagrafica") },
  std: { id: "std", nome: "Query STD-SL dell'agenzia", href: "/personale-buste?scheda=organico#std-carica", zona: "Trascina qui la Query STD-SL dell'agenzia", pagina: percorsoMenu("/personale-buste", "Organico e somministrati") },
  "certificati-malattia": { id: "certificati-malattia", nome: "Registro dei certificati di malattia", href: "/personale-assenze/certificati#carica", zona: null, pagina: percorsoMenu("/personale-assenze/certificati", "Certificati di malattia") },
  leogruppo: { id: "leogruppo", nome: "Anagrafica HR completa (LeogruppoCompleto)", href: "/personale-buste/anagrafica#carica", zona: null, pagina: percorsoMenu("/personale-buste/anagrafica") },
  consuntivo: { id: "consuntivo", nome: "Dati della contabilità (FO PER VALERIO)", href: "/fatture-amazon/rimborsi/consuntivo", zona: "Consuntivo contabile", pagina: percorsoMenu("/fatture-amazon/rimborsi", "Dati della contabilità") },
  forecast: { id: "forecast", nome: "Rotte previste da Amazon (forecast)", href: "/fatture-amazon/forecast", zona: "Trascina qui i forecast Amazon", pagina: percorsoMenu("/fatture-amazon/forecast") },
  fatture: { id: "fatture", nome: "Fatture Amazon (PDF)", href: "/fatture-amazon/importa", zona: "Trascina qui i PDF delle fatture", pagina: percorsoMenu("/fatture-amazon/importa", "Importa PDF") },
  q8: { id: "q8", nome: "File di Q8 (gasolio)", href: "/carburante-telepass/q8", zona: "Trascina qui l'export Q8", pagina: percorsoMenu("/carburante-telepass/q8") },
  telepass: { id: "telepass", nome: "File di Telepass del mese", href: "/carburante-telepass/telepass", zona: "Trascina qui il CSV Telepass", pagina: percorsoMenu("/carburante-telepass/telepass") },
  areac: { id: "areac", nome: "Scarico Area C di Telepass", href: "/carburante-telepass/area-c", zona: "Trascina qui lo scarico Area C di Telepass", pagina: percorsoMenu("/carburante-telepass/area-c") },
  anagrafiche: { id: "anagrafiche", nome: "Elenco dei Telepass o delle fuel card", href: "/carburante-telepass/anagrafiche", zona: "Trascina qui i file delle anagrafiche", pagina: percorsoMenu("/carburante-telepass/anagrafiche") },
  "lista-targhe": { id: "lista-targhe", nome: "Lista Targhe", href: "/vehicles/aggiorna", zona: "File della flotta", pagina: percorsoMenu("/vehicles/aggiorna") },
  "fattura-europcar": { id: "fattura-europcar", nome: "Fattura del mese di Europcar", href: "/vehicles/aggiorna", zona: "Trascina qui la fattura Europcar del mese", pagina: percorsoMenu("/vehicles/aggiorna") },
  wind: { id: "wind", nome: "File Wind delle SIM", href: "/telefoni", zona: "File Wind e file delle station", pagina: percorsoMenu("/telefoni") },
  "gls-mese": { id: "gls-mese", nome: "File presenze GLS del mese", href: "/costi/gls", zona: "File GLS del mese", pagina: percorsoMenu("/costi/gls") },
  "mandato-gls": { id: "mandato-gls", nome: "Mandato GLS E3 (E3_AL_ggmmaa.txt)", href: "/gls/file#carica", zona: "Trascina qui i file di GLS", pagina: percorsoMenu("/gls/file") },
  // zona nulla: consegne e ritiri hanno i nomi dei destinatari, non devono passare dall'archivio del PC. Si trascinano lì.
  "file-gls": { id: "file-gls", nome: "File di GLS del giorno (consegne, ritiri, pannello, log, report, forecast)", href: "/gls/file#carica", zona: null, pagina: percorsoMenu("/gls/file") },
  "gls-verifica": { id: "gls-verifica", nome: "File GLS da verificare (Zucchetti, timbrature, log)", href: "/presenze/gls", zona: "File GLS del mese", pagina: percorsoMenu("/presenze/gls") },
  // chi timbra si controlla in un posto solo, la Verifica GLS (titolare 24/12/2026); un id suo, così Costi GLS lo tiene solo per chi quella pagina non la apre
  "badgebox-gls": { id: "badgebox-gls", nome: `${NOME_BADGEBOX} di GLS`, href: "/presenze/gls", zona: "File GLS del mese", pagina: percorsoMenu("/presenze/gls") },
  "zucchetti-gls": { id: "zucchetti-gls", nome: "Zucchetti di GLS vuoto, da compilare", href: "/presenze/gls/zucchetti", zona: null, pagina: percorsoMenu("/presenze/gls", "Compila lo Zucchetti") },
  rmpp: { id: "rmpp", nome: "File RMPP del mese (mancati pagamenti di pedaggio)", href: "/carburante-telepass/telepass", zona: "File RMPP del mese (facoltativo)", pagina: percorsoMenu("/carburante-telepass/telepass") },
  "dpi-form": { id: "dpi-form", nome: "Inventario di divise e DPI", href: "/divise-dpi#carica", zona: "Trascina qui l'export del form di inventario", pagina: percorsoMenu("/divise-dpi") },
  "censimento-sim": { id: "censimento-sim", nome: "File del censimento SIM compilato", href: "/telefoni/censimento", zona: "File del censimento compilato", pagina: percorsoMenu("/telefoni", "Censimento SIM") },
  presenze: { id: "presenze", nome: "Presenze (tracking, CSV Amazon, Zucchetti)", href: "/presenze/archivio", zona: ZONA_PRESENZE, pagina: percorsoMenu("/presenze/archivio", "Archivio file") },
  harmony: { id: "harmony", nome: "Report settimanale di Harmony (rotte e km pagati)", href: "/portale-amazon#harmony", zona: ZONA_HARMONY, pagina: percorsoMenu("/portale-amazon") },
  "portale-json": { id: "portale-json", nome: "File dell'estrattore del portale Amazon", href: "/portale-amazon#file", zona: null, pagina: percorsoMenu("/portale-amazon") },
};

/**
 * Zone di riserva: chi non apre la pagina di un file, ma lo usa, lo carica qui. Il mandato in «Penali e mandati GLS» (senza «Carica i file GLS»), le
 * timbrature in Costo del personale GLS (senza Presenze GLS), e sempre lì il payroll e l'anagrafica CDL (senza «Costo del
 * personale Amazon»): servono alla parte di GLS. Il file presenze di GLS in Presenze GLS (senza Costo del personale GLS). Una pagina che prende un file destinato altrove va aggiunta qui.
 */
const COSTI_GLS = { href: "/costi/gls", zona: "File GLS del mese", pagina: percorsoMenu("/costi/gls") };
const RISERVA: Record<string, Pick<Destinazione, "href" | "zona" | "pagina">> = {
  "mandato-gls": { href: "/costi/gls/mandati#carica", zona: "Trascina qui il mandato GLS del mese", pagina: percorsoMenu("/costi/gls/mandati") },
  "badgebox-gls": COSTI_GLS,
  payroll: COSTI_GLS,
  cdl: COSTI_GLS,
  "gls-mese": { href: "/presenze/gls", zona: "File GLS del mese", pagina: percorsoMenu("/presenze/gls") },
};
/** Una destinazione vista da una persona: `chiusa` = quella pagina non la può aprire, e non si propone di portarci il file. */
export type PerLei<D extends Destinazione> = Omit<D, "anche"> & { chiusa: boolean; anche?: AncheQui & { chiusa: boolean } };
/**
 * Dove va un file per la persona che lo ha in mano: la pagina di sempre se la apre, se no la zona di riserva, se no nessuna.
 * `apribili` = gli indirizzi delle pagine che apre (`pagineApribili`), null = non si sa: allora valgono tutte.
 */
export function perChi<D extends Destinazione & { anche?: AncheQui }>(d: D, apribili: readonly string[] | null): PerLei<D> {
  const apre = (x: { href: string }) => !apribili || apribili.includes(x.href.split(/[?#]/)[0]);
  const { anche, ...sola } = d, riserva = RISERVA[d.id];
  const posto = apre(d) ? { chiusa: false } : riserva && apre(riserva) ? { ...riserva, chiusa: false } : { chiusa: true };
  return { ...sola, ...posto, ...(anche ? { anche: { ...anche, chiusa: !apre(anche) } } : {}) };
}

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const pad = (n: number) => String(n).padStart(2, "0");
const DS = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1", "GLS"];

/** Il periodo che si legge nel nome del file, nelle forme che usano i fornitori. Solo un aiuto: decide la pagina, dal contenuto. */
export function periodoDaNome(nome: string): string | null {
  const n = nome.toLowerCase();
  let m = /al\s*(\d{1,2})[._-](\d{1,2})[._-](\d{2,4})/.exec(n);
  if (m) { const a = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${a}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`; }
  m = /(20\d{2})[_ -](0[1-9]|1[0-2])(?!\d)/.exec(n);
  if (m) return `${m[1]}-${m[2]}`;
  m = /(?<!\d)(0[1-9]|1[0-2])[_ ](20\d{2})(?!\d)/.exec(n);
  if (m) return `${m[2]}-${m[1]}`;
  m = /(?<!\d)(0[1-9]|1[0-2])(20\d{2})(?!\d)/.exec(n);
  if (m) return `${m[2]}-${m[1]}`;
  const i = MESI.findIndex((x) => n.includes(x));
  const anno = /(?<!\d)(20\d{2})(?!\d)/.exec(n)?.[1];
  if (i >= 0 && anno) return `${anno}-${pad(i + 1)}`;
  m = /(?<!\d)(0[1-9]|1[0-2])(\d{2})_/.exec(n);
  if (m) return `20${m[2]}-${m[1]}`;
  return null;
}
export const stationDaNome = (nome: string) => DS.find((d) => nome.toUpperCase().includes(d)) ?? null;

/** Una prova che non deve fermare le altre: un lettore che non riconosce il file può anche dare errore. */
const si = (f: () => boolean) => { try { return f(); } catch { return false; } };
const haFoglio = (f: SheetGrid[], ...nomi: string[]) => nomi.every((n) => f.some((s) => s.name.trim().toLowerCase().startsWith(n)));
const righe = (s: SheetGrid) => s.rows as unknown[][];
const conIntestazione = (f: SheetGrid[], ok: (celle: string[]) => boolean) => f.some((s) => s.rows.slice(0, 15).some((r) => ok((r ?? []).map((v) => text(v).trim().toLowerCase()))));

/** File che arrivano ma non si caricano nel sito. */
export function daNonCaricare(nome: string): DaNonCaricare | null {
  if (/ripartizion[ei]\s*temps/i.test(nome)) return { nonServe: true, nome, cosa: "«Ripartizioni Temps» di Adecco non ha righe nostre: non serve caricarlo." };
  if (/^(SIC|STD)_[A-Z0-9]{3,4}_[A-Za-z]+\.pdf$/i.test(nome)) return { nonServe: true, nome, cosa: "È un PDF delle buste paga (LUL): non si carica qui. Le buste le legge e le carica la sessione di lavoro del mese." };
  // «Report FER PERM» di payroll: maturato a fine mese meno goduto al mese prima, cioè gli stessi saldi della busta del mese (verificato il 17/12/2026: tutti uguali)
  if (/report[\s_.-]*fer[\s_.-]*perm/i.test(nome)) return { nonServe: true, nome, cosa: "Il «Report FER PERM» di payroll ha gli stessi saldi di ferie, ROL ed ex festività delle buste del mese, che il sito ha già: non si carica. Serve da controllo, e lo confronta la sessione di lavoro." };
  if (/dash/i.test(nome) && /\.xls/i.test(nome)) return { nonServe: true, nome, cosa: "Il file HR «DASH» serve solo al controllo dello straordinario a forfait della sessione: non si carica nel sito." };
  return null;
}

/**
 * File da non caricare che si riconoscono solo da quello che c'è dentro: lo «Stato parco» di GLS (ha i PIN delle carte) e la
 * stampa dei ritiri di un solo autista o di una sola zona. Stesse frasi di «Carica i file GLS».
 */
export function daNonCaricareDentro(l: Lettura): DaNonCaricare | null {
  if (l.csv !== undefined && classificaTesto(l.csv) === "RITIRI_ALTRA_STAMPA") return { nonServe: true, nome: l.nome, cosa: FRASE_STAMPA_SBAGLIATA };
  if (l.fogli?.length && classificaXlsx(l.fogli.map((f) => f.name), []) === "STATO_PARCO") return { nonServe: true, nome: l.nome, cosa: FRASE_STATO_PARCO };
  return null;
}

/** Come si riconosce, in parole, un file di GLS del giorno. */
const PERCHE_GLS: Partial<Record<TipoFile, string>> = {
  CONSEGNE: COSA_E.CONSEGNE, RITIRI_ORARIO: COSA_E.RITIRI_ORARIO, RITIRI_PANNELLO: COSA_E.RITIRI_PANNELLO,
  LOG_GIORNALIERO: "c'è il foglio LOG_GIORNALIERO", REPORT_GIORNALIERO: "ha le colonne degli autisti e dei mezzi usciti del report del deposito", FORECAST_GLS: "è la «Previsione Volumi» che manda GLS",
};

/** Che file è e dove va. Null = non riconosciuto (si dice, senza indovinare). */
export function riconosciLettura(l: Lettura): Riconosciuto | null {
  const r = (id: string, perche: string, periodo = periodoDaNome(l.nome)): Riconosciuto => ({ ...DESTINAZIONI[id], periodo, station: stationDaNome(l.nome), perche });
  const anche = (id: string, quando: string): AncheQui => ({ ...DESTINAZIONI[id], quando });
  // la data nel nome vale solo per le stampe di un giorno: log e report crescono, il forecast copre più giorni
  const gls = (t: TipoFile): Riconosciuto => ({ ...r("file-gls", PERCHE_GLS[t]!, l.csv !== undefined ? dataDelNome(l.nome) : null), nome: t === "FORECAST_GLS" ? NOME_TIPO[t] : `${NOME_TIPO[t]} di GLS`, station: "GLS" });
  if (l.csv !== undefined) {
    if (/MANDATO DI PAGAMENTO \S+ \*\*/.test(l.csv.slice(0, 600))) return r("mandato-gls", "comincia con «MANDATO DI PAGAMENTO»: è il mandato di GLS", null);
    const stampa = classificaTesto(l.csv);
    if (stampa === "CONSEGNE" || stampa === "RITIRI_ORARIO" || stampa === "RITIRI_PANNELLO") return gls(stampa);
    if (isTelepassCsv(l.csv)) return r("telepass", "la prima riga è quella dell'export Telepass (ID Transazione; ID Codificato…)");
    if (isAreaC(l.csv)) return r("areac", "le colonne sono quelle dello scarico Area C (Targa; Area C; Stato dispositivo…)");
    const prima = (l.csv.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "").split(/[;,\t]/).map((x) => x.replace(/"/g, "").trim());
    if (isFlexHeader(prima)) return r("presenze", "è il CSV Amazon «Addetti alla consegna»");
    return null;
  }
  if (l.json !== undefined) {
    const j = l.json as { formato?: string };
    if (j && typeof j === "object" && typeof j.formato === "string" && /portale|fleetdsp/i.test(j.formato)) return r("portale-json", `è un file dell'estrattore del portale Amazon (formato ${j.formato})`);
    return null;
  }
  if (l.pdf !== undefined) {
    if (/INV-[A-Z0-9]+-\d+/.test(l.pdf)) return r("fatture", "nel PDF c'è un numero di fattura Amazon (INV-…)");
    if (/%\s*MOG/i.test(l.pdf) || /^mog/i.test(l.nome)) return r("mog-aumenti", "è una lettera di aumento MOG");
    return null;
  }
  const f = l.fogli ?? [];
  if (!f.length) return null;
  if (si(() => isAdit(f))) return r("adit", "c'è il foglio «Estrazione» con la colonna MeseCompetenza");
  if (si(() => isReportOreAdecco(f))) return r("ore-adecco", "ha le colonne Codice Fiscale, InvoiceDescription e Quantità del Report ore");
  if (si(() => isPayroll(f))) return r("payroll", "c'è il foglio «Det» con la colonna IMPORTO");
  if (si(() => isAnagraficaCDL(f))) return r("cdl", "c'è il foglio «SIC Amazon TR»");
  if (si(() => f.some((s) => s.name.trim().toUpperCase() === "PS" && s.rows.slice(0, 15).some((x) => isIntestazioneMog((x ?? []) as never))))) return r("mog", "c'è il foglio PS con Codice fiscale e % MOG");
  if (f.some((s) => FOGLI_CONSUNTIVO.includes(s.name.trim().toUpperCase()))) return r("consuntivo", "c'è il foglio Outsourcing o SOLITO della contabilità");
  if (f.some((s) => s.name.trim().toUpperCase() === "PROF")) return r("forecast", "c'è il foglio PROF del forecast Amazon");
  if (si(() => isMappaTelepass(f) || isCensimento(f))) return r("anagrafiche", isMappaTelepass(f) ? "c'è il foglio TELEPASS FINALE" : "c'è il foglio Carte Q8 Flotte del censimento");
  // il «GLS Log Giornaliero» ha anche un foglio con l'export Q8 incollato: è il log, non il file Q8 del mese
  if (haFoglio(f, "log_giornaliero")) return { ...gls("LOG_GIORNALIERO"), anche: anche("gls-verifica", "se devi anche controllare le presenze di GLS") };
  const deposito = classificaXlsx(f.map((s) => s.name), f[0].rows.slice(0, 8) as Cella[][]);
  if (deposito === "REPORT_GIORNALIERO" || deposito === "FORECAST_GLS") return gls(deposito);
  if (si(() => isQ8(f))) return r("q8", "ha le colonne PAN Carta e N. ticket dell'export Q8");
  if (haFoglio(f, "attivi", "cessati")) return r("lista-targhe", "ha i fogli Attivi e Cessati della Lista Targhe");
  if (si(() => f.some((s) => leggiFatturaEuropcar(righe(s) as never).length > 0))) return r("fattura-europcar", "ha le colonne Fattura, TARGA, Imponibile e CDC della fattura Europcar");
  if (haFoglio(f, "mobile ricaricabile") || haFoglio(f, "terminali")) return r("wind", "ha i fogli del file Wind (mobile ricaricabile, terminali)");
  if (si(() => isPresenzeGls(f))) {
    const x = r("gls-mese", "ha il foglio anagrafica e i fogli dei mesi delle presenze GLS");
    return si(() => isGiornalieroGls(f)) ? { ...x, anche: anche("gls-verifica", "se devi controllare le presenze di GLS: per i costi e per il controllo il file è lo stesso") } : x;
  }
  if (si(() => isBadgebox(f) || isTimbrature(f))) return r("badgebox-gls", "ha i fogli delle timbrature dell'app Badgebox");
  if (si(() => isGiornalieroGls(f))) return r("gls-verifica", "è un file presenze GLS con le righe giorno per giorno");
  if (si(() => f.some((s) => isRegistroMalattie(righe(s))))) return r("certificati-malattia", "ha le colonne Num. Cert., APPALTO e Iniz./Cont./Ricad./Ricovero del registro dei certificati");
  if (si(() => f.some((s) => leggiQueryStd(righe(s)).mancano[0] !== "intestazione con CDC e Matricola"))) return r("std", "ha le colonne CDC e Matricola della Query STD-SL");
  if (si(() => !!leggiRmpp(f)?.righe.length)) return r("rmpp", "ha le colonne N. RAPPORTO e TARGA dei mancati pagamenti di pedaggio", meseRmpp(l.nome, leggiRmpp(f)!.foglio));
  if (si(() => leggiForm(f as never) !== null)) return r("dpi-form", "ha le colonne Id, DS, Data e Gilet del form di inventario");
  if (si(() => leggiFileCensimento(f.map((s) => ({ nome: s.name, righe: s.rows as never }))).risposte.length > 0)) return r("censimento-sim", "ha le schede delle station con le colonne Numero e Uso");
  if (isZucchettiName(l.nome)) return r("presenze", "il nome è quello del file Zucchetti (Amazon_AAAA_MM_città)");
  if (si(() => isZucchetti(f))) {
    const x = { ...r("gls-verifica", "ha le colonne MATR e VERSO dello Zucchetti di GLS"), nome: "Zucchetti di GLS" };
    return si(() => leggiZucchetti(f).persone.every((p) => !Object.keys(p.giorni).length)) ? { ...x, anche: anche("zucchetti-gls", "perché è ancora vuoto: lì lo compili con gli orari del mese prima, e se l'hai già portato in Presenze GLS la pagina lo prende da sola") } : x;
  }
  if (stationFromName(l.nome) && tipoFromName(l.nome) && conIntestazione(f, (c) => c.includes("tipo"))) return { ...r("presenze", `il nome dice ${stationFromName(l.nome)} ${tipoFromName(l.nome)} e c'è la colonna «Tipo» del tracking`), station: stationFromName(l.nome) };
  // il più generico per ultimo: tante tabelle HR hanno Codice Fiscale e Cognome
  if (conIntestazione(f, (c) => c.includes("codice fiscale") && c.includes("cognome")) && /leogruppo/i.test(l.nome)) return r("leogruppo", "è il file LeogruppoCompleto (Codice Fiscale e Cognome, nome del file)");
  return null;
}

/** Il file è nella pagina giusta? `qui` = indirizzo della pagina dove è stato trascinato. */
export const stessaPagina = (d: Destinazione, qui: string) => d.href.split(/[?#]/)[0] === qui.split(/[?#]/)[0];
/**
 * Un file di un altro tipo va fermato? Sì se si carica in un'altra pagina, e anche nella stessa quando ha un punto tutto suo
 * (un'ancora e nessuna zona): il file del vecchio estrattore sulla zona dello ZIP di Harmony, in Rotte fatte.
 */
export const daPortareAltrove = (d: Destinazione, qui: string) => !stessaPagina(d, qui) || (!d.zona && d.href.includes("#"));
/**
 * Un file trascinato in una zona che prende i `tipi` va fermato? Un file che serve in due pagine (`anche`) passa in tutte e
 * due: il log di GLS ha la sua casa in File GLS, ma la Verifica GLS e il log dei furgoni nei Mandati lo prendono ancora.
 */
export const daFermare = (r: Riconosciuto, tipi: readonly string[], qui: string) => !tipi.includes(r.id) && !(r.anche && tipi.includes(r.anche.id)) && daPortareAltrove(r, qui);
