/**
 * Censimento delle SIM con le station (titolare 10/12/2026; lo segue Sara, dal 14/12/2026 al 15/01/2027).
 * Un file Excel unico, condiviso su SharePoint: una scheda per station con i numeri che il sito le attribuisce, una scheda
 * "Numeri in più" per quelli che una station ha in mano e non trova nella sua scheda. Il dispatcher dice per ogni numero
 * l'uso (assegnato, rotazione, ufficio, ferma, non trovata, non è nostra): vanno dichiarate tutte le SIM che funzionano,
 * anche quelle dentro un telefono rotto, a chi è assegnato e il ruolo. Niente ICCID da cercare:
 * la chiave è il numero.
 *
 * Regola di sicurezza: una station sola non fa mai chiudere un numero. "Non trovata" e "Non è nostra" lo lasciano in
 * sospeso; se un'altra station lo rivendica, il numero passa a lei. Un numero che paghiamo (Wind) e che nessuno rivendica
 * diventa candidato alla chiusura e passa per le fasi: elenco mandato a tutti → prova (chiamata o SMS) → sospensione,
 * solo quando tutte le schede sono compilate → cessazione, solo dopo 30 giorni di sospensione senza reclami. Sospendere e
 * cessare li decide il titolare. Puro: lavora su righe e matrici, nel browser e nei test.
 */
import { normNumero } from "./censimento";

export const INIZIO_CENSIMENTO = "2026-12-14";
export const SCADENZA_CENSIMENTO = "2027-01-15";
export const GIORNI_SOSPENSIONE = 30;

/**
 * Il censimento si rifà ogni 6 mesi, per sempre (titolare 10/12/2026): un giro parte il 14 dicembre e il 14 giugno e
 * scade il 15 del mese dopo. Prima del primo giro vale il primo. `soglia` = da quando le risposte caricate valgono per
 * questo giro (due settimane prima dell'inizio, per chi prepara il file in anticipo); null = primo giro, valgono tutte.
 */
export function giroCensimento(oggi: string): { inizio: string; scadenza: string; soglia: string | null; prossimo: string } {
  const a = Number(oggi.slice(0, 4)), md = oggi.slice(5, 10);
  const inizio = oggi < INIZIO_CENSIMENTO ? INIZIO_CENSIMENTO : md >= "12-14" ? `${a}-12-14` : md >= "06-14" ? `${a}-06-14` : `${a - 1}-12-14`;
  const ai = Number(inizio.slice(0, 4)), dic = inizio.endsWith("12-14");
  const scadenza = dic ? `${ai + 1}-01-15` : `${ai}-07-15`;
  const prossimo = dic ? `${ai + 1}-06-14` : `${ai}-12-14`;
  const soglia = inizio === INIZIO_CENSIMENTO ? null : new Date(Date.parse(inizio + "T00:00:00Z") - 14 * 864e5).toISOString().slice(0, 10);
  return { inizio, scadenza, soglia, prossimo };
}

export const USI = { ASSEGNATO: "Assegnato", ROTAZIONE: "Rotazione", UFFICIO: "Ufficio", FERMA: "Ferma (telefono rotto o nel cassetto)", NON_TROVATA: "Non trovata", NON_NOSTRA: "Non è nostra" } as const;
export type Uso = keyof typeof USI;
/**
 * Gli usi che dicono "questa SIM ce l'abbiamo noi". Ferma = funziona ma non si usa (dentro un telefono rotto, nel
 * cassetto): va dichiarata lo stesso (titolare 10/12/2026) e finisce tra quelle da decidere: chiudere lo decide il titolare.
 */
export const RIVENDICA: Uso[] = ["ASSEGNATO", "ROTAZIONE", "UFFICIO", "FERMA"];
export const RUOLI = ["Driver", "Dispatcher", "Resp. mezzi", "Operation", "Supervisor", "Altro"] as const;
export const SCHEDE_STATION = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1", "GLS"] as const;
export const SENZA_STATION = "Senza station";
export const IN_PIU = "Numeri in più";

export const FASI = {
  ELENCO_A_TUTTI: "Elenco mandato a tutti",
  RISPONDE: "Prova fatta: qualcuno ce l'ha",
  NON_RISPONDE: "Prova fatta: nessuno risponde",
  SOSPESA: "Sospesa (chiesta a Wind)",
  RIATTIVATA: "Riattivata: qualcuno la usava",
  CESSATA: "Cessata",
} as const;
export type Fase = keyof typeof FASI;
/** Le fasi che solo il titolare può segnare. */
export const FASI_TITOLARE: Fase[] = ["SOSPESA", "CESSATA"];

type Cella = string | number | boolean | Date | null | undefined;
const t = (v: Cella) => (v === null || v === undefined ? "" : String(v).trim());
const semplice = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** "non e nostra", "NON TROVATA", "assegnata" → codice dell'uso; null se vuoto o non riconosciuto. */
export function usoDa(v: Cella): Uso | null {
  const s = semplice(t(v));
  if (!s) return null;
  if (s.startsWith("assegnat")) return "ASSEGNATO";
  if (s.startsWith("rotazion")) return "ROTAZIONE";
  if (s.startsWith("ufficio")) return "UFFICIO";
  if (s.startsWith("ferm") || s.includes("rott") || s.includes("cassett")) return "FERMA";
  if (s.includes("non trovat")) return "NON_TROVATA";
  if (s.includes("non e nostr") || s.includes("non nostr") || s.includes("non la conosc")) return "NON_NOSTRA";
  return null;
}

export type SimDelSito = { numero: string; iccid: string | null; station: string | null; assegnatario: string | null; inWind: boolean };
export type RigaScheda = { numero: string; iccid: string | null; assegnatario: string | null; wind: boolean };

/** In quale scheda del file va una SIM del sito. */
export const schedaDi = (station: string | null) => ((SCHEDE_STATION as readonly string[]).includes(station ?? "") ? station! : SENZA_STATION);

/** Le schede del file da mandare: per ogni station i suoi numeri, già scritti (assegnatario del sito come proposta). */
export function schedeFile(sim: SimDelSito[]): { scheda: string; righe: RigaScheda[] }[] {
  const per = new Map<string, RigaScheda[]>([...SCHEDE_STATION, SENZA_STATION].map((s) => [s, []]));
  for (const x of [...sim].sort((a, b) => a.numero.localeCompare(b.numero))) per.get(schedaDi(x.station))!.push({ numero: x.numero, iccid: x.iccid, assegnatario: x.assegnatario, wind: x.inWind });
  return [...per].map(([scheda, righe]) => ({ scheda, righe }));
}

export type RispostaFile = { numero: string; station: string; uso: Uso | null; usoScritto: string; assegnatoA: string | null; ruolo: string | null; note: string | null; compilatoDa: string | null; scheda: string };

/**
 * Legge il file compilato: le schede delle station (e "Senza station", dove la station è quella scritta nella colonna
 * Station, se c'è) e "Numeri in più". Le colonne si trovano per nome nella riga d'intestazione.
 */
export function leggiFileCensimento(fogli: { nome: string; righe: Cella[][] }[]): { risposte: RispostaFile[]; problemi: string[] } {
  const risposte: RispostaFile[] = [], problemi: string[] = [];
  for (const f of fogli) {
    const nome = f.nome.trim();
    const station = (SCHEDE_STATION as readonly string[]).find((s) => s === nome.toUpperCase());
    if (!station && nome !== SENZA_STATION && nome !== IN_PIU) continue;
    const ih = f.righe.findIndex((r) => r.some((c) => semplice(t(c)) === "numero") && r.some((c) => semplice(t(c)) === "uso"));
    if (ih < 0) { problemi.push(`Scheda «${nome}»: manca la riga con «Numero» e «Uso»`); continue; }
    const col = (...nomi: string[]) => f.righe[ih].findIndex((c) => nomi.includes(semplice(t(c))));
    const c = { numero: col("numero"), station: col("station"), uso: col("uso"), assegnato: col("assegnato a", "assegnata a"), ruolo: col("ruolo"), note: col("note"), chi: col("compilato da") };
    for (const [i, r] of f.righe.slice(ih + 1).entries()) {
      const grezzo = t(r[c.numero]);
      if (!grezzo) continue;
      const numero = normNumero(grezzo);
      if (!numero) { problemi.push(`Scheda «${nome}», riga ${ih + i + 2}: «${grezzo}» non è un numero di cellulare`); continue; }
      const scritta = c.station >= 0 ? t(r[c.station]).toUpperCase() : "";
      const st = station ?? ((SCHEDE_STATION as readonly string[]).includes(scritta) ? scritta : "");
      const usoScritto = t(r[c.uso]), uso = usoDa(usoScritto);
      if (usoScritto && !uso) problemi.push(`Scheda «${nome}», ${numero}: uso «${usoScritto}» non riconosciuto`);
      if (nome === IN_PIU && !st) problemi.push(`Scheda «${IN_PIU}», ${numero}: manca la station`);
      const v = (k: number) => (k >= 0 && t(r[k]) ? t(r[k]).slice(0, 200) : null);
      risposte.push({ numero, station: st, uso, usoScritto, assegnatoA: v(c.assegnato), ruolo: v(c.ruolo), note: v(c.note), compilatoDa: v(c.chi), scheda: nome });
    }
  }
  return { risposte, problemi };
}

/**
 * Quando è stato caricato l'ultimo file. Contano solo le righe con una risposta (l'uso): segnare un passo su una SIM che non
 * aveva ancora una riga ne crea una con la data di adesso, ma nessuno ha caricato niente.
 */
export const ultimoCaricamento = (rec: { uso: string | null; caricatoIl: Date }[]): Date | null =>
  rec.reduce<Date | null>((m, r) => (r.uso && (!m || r.caricatoIl > m) ? r.caricatoIl : m), null);

export type RecordCensimento = { numero: string; station: string | null; uso: Uso | null; assegnatoA: string | null; ruolo: string | null; note: string | null; compilatoDa: string | null; altre: string | null };

/**
 * Una riga per numero da salvare. Vince chi rivendica il numero (assegnato, rotazione, ufficio); se lo rivendicano più
 * station, le altre finiscono in `altre` (conflitto da chiarire). Senza rivendicazioni vale la prima risposta data.
 * Le righe senza uso non si salvano: il numero resta "da compilare".
 */
export function recordDaRisposte(risposte: RispostaFile[]): RecordCensimento[] {
  const per = new Map<string, RispostaFile[]>();
  for (const r of risposte) if (r.uso) (per.get(r.numero) ?? per.set(r.numero, []).get(r.numero)!).push(r);
  return [...per.values()].map((rr) => {
    const riv = rr.filter((r) => RIVENDICA.includes(r.uso!)), x = riv[0] ?? rr[0];
    const altre = [...new Set(riv.slice(1).map((r) => r.station).filter((s) => s && s !== x.station))];
    return { numero: x.numero, station: x.station || null, uso: x.uso, assegnatoA: x.assegnatoA, ruolo: x.ruolo, note: x.note, compilatoDa: x.compilatoDa, altre: altre.length ? altre.join(", ") : null };
  });
}

export type StatoNumero = "RIVENDICATA" | "NESSUNO" | "DA_COMPILARE" | "CESSATA";
export type NumeroValutato = SimDelSito & {
  scheda: string; stato: StatoNumero; nuovaStation: string | null; spostata: boolean; conflitto: string | null;
  uso: Uso | null; assegnatoA: string | null; ruolo: string | null; fase: Fase | null; faseIl: string | null; faseNota: string | null; candidata: boolean; ferma: boolean;
};

/** Il quadro del censimento: per numero, per scheda, e cosa resta da fare. */
export function valutaCensimento(sim: SimDelSito[], record: (RecordCensimento & { fase: string | null; faseIl: string | null; faseNota: string | null })[]) {
  const rec = new Map(record.map((r) => [r.numero, r]));
  const numeri: NumeroValutato[] = sim.map((s) => {
    const r = rec.get(s.numero), fase = (r?.fase ?? null) as Fase | null;
    const rivendicata = (r?.uso && RIVENDICA.includes(r.uso)) || fase === "RISPONDE" || fase === "RIATTIVATA";
    const stato: StatoNumero = fase === "CESSATA" ? "CESSATA" : rivendicata ? "RIVENDICATA" : r?.uso ? "NESSUNO" : "DA_COMPILARE";
    const nuova = rivendicata && r?.station ? r.station : null;
    return {
      ...s, scheda: schedaDi(s.station), stato, nuovaStation: nuova, spostata: !!nuova && nuova !== s.station, conflitto: r?.altre ?? null,
      uso: r?.uso ?? null, assegnatoA: r?.assegnatoA ?? null, ruolo: r?.ruolo ?? null, fase, faseIl: r?.faseIl ?? null, faseNota: r?.faseNota ?? null,
      candidata: s.inWind && (stato === "NESSUNO" || stato === "DA_COMPILARE"),
      ferma: stato !== "CESSATA" && r?.uso === "FERMA" && fase !== "RISPONDE" && fase !== "RIATTIVATA",
    };
  });
  const schede = [...SCHEDE_STATION, SENZA_STATION].map((scheda) => {
    const xs = numeri.filter((n) => n.scheda === scheda);
    return { scheda, numeri: xs.length, compilati: xs.filter((n) => n.stato !== "DA_COMPILARE").length };
  }).filter((x) => x.numeri > 0);
  const tutteComplete = schede.every((x) => x.compilati === x.numeri);
  const noti = new Set(sim.map((s) => s.numero));
  const fuoriElenco = record.filter((r) => !noti.has(r.numero) && r.uso && RIVENDICA.includes(r.uso));
  const perPersona = new Map<string, NumeroValutato[]>();
  for (const n of numeri) if (n.stato === "RIVENDICATA" && n.uso === "ASSEGNATO" && n.assegnatoA) { const k = n.assegnatoA.toLowerCase().replace(/\s+/g, " ").trim(); (perPersona.get(k) ?? perPersona.set(k, []).get(k)!).push(n); }
  const doppioni = [...perPersona.values()].filter((x) => x.length > 1);
  return { numeri, schede, tutteComplete, fuoriElenco, doppioni, conflitti: numeri.filter((n) => n.conflitto), spostate: numeri.filter((n) => n.spostata), candidate: numeri.filter((n) => n.candidata), ferme: numeri.filter((n) => n.ferma) };
}

/**
 * Le fasi che si possono segnare su un numero candidato alla chiusura, in ordine. Sospendere solo quando tutte le schede
 * sono compilate e la prova non ha trovato nessuno; cessare solo dopo 30 giorni di sospensione. Sospendere e cessare
 * solo il titolare.
 */
export function fasiPossibili(n: { candidata: boolean; ferma?: boolean; fase: Fase | null; faseIl: string | null }, c: { tutteComplete: boolean; oggi: string; titolare: boolean }): Fase[] {
  const giorni = n.faseIl ? Math.floor((Date.parse(c.oggi + "T00:00:00Z") - Date.parse(n.faseIl.slice(0, 10) + "T00:00:00Z")) / 864e5) : 0;
  if (n.fase === "SOSPESA") return ["RIATTIVATA", ...(c.titolare && giorni >= GIORNI_SOSPENSIONE ? (["CESSATA"] as Fase[]) : [])];
  // SIM ferma: la station ce l'ha in mano, non serve cercarla: decide il titolare se sospenderla
  if (n.ferma && !n.fase) return c.titolare ? ["SOSPESA"] : [];
  if (!n.candidata || n.fase === "CESSATA") return [];
  if (n.fase === null) return ["ELENCO_A_TUTTI"];
  if (n.fase === "ELENCO_A_TUTTI") return ["RISPONDE", "NON_RISPONDE"];
  if (n.fase === "NON_RISPONDE") return ["RISPONDE", ...(c.titolare && c.tutteComplete ? (["SOSPESA"] as Fase[]) : [])];
  return [];
}

/** Giorni di sospensione che mancano prima di poter cessare (0 = si può). */
export const giorniAllaCessazione = (faseIl: string | null, oggi: string) =>
  faseIl ? Math.max(0, GIORNI_SOSPENSIONE - Math.floor((Date.parse(oggi + "T00:00:00Z") - Date.parse(faseIl.slice(0, 10) + "T00:00:00Z")) / 864e5)) : GIORNI_SOSPENSIONE;
