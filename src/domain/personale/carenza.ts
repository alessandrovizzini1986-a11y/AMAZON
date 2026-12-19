/**
 * Carenza di malattia ridotta: CCNL Logistica, Trasporto Merci e Spedizione, Testo Unico del 6/12/2024, art. 54 bis
 * (misure contro l'assenteismo del personale viaggiante e operativo).
 *
 * La regola: per le malattie che iniziano il giorno prima o il giorno dopo una giornata non lavorativa, il trattamento
 * dei primi tre giorni è: 4° evento 75%, 5° 50%, 6° 25%, dal 7° niente. Gli eventi si contano nell'anno di calendario.
 * Non vale per ricoveri, day hospital, patologie gravi né per gli eventi con prognosi iniziale di almeno 7 giorni.
 *
 * **Non scatta da sola** (verificato sul testo il 19/12/2026): comma 3 «La verifica del fenomeno deve essere effettuata
 * a livello aziendale con le OO.SS. territoriali», comma 4 «A seguito della verifica si adotterà la misura…», e in fondo
 * «Gli importi trattenuti… saranno redistribuiti nell'ambito degli accordi di cui all'art. 38». Quindi:
 * - nelle station dove la misura è applicata (`attive`, da Configurazione: oggi DER1) un evento dal quarto in poi pagato
 *   più della regola è un **caso da verificare** con l'ufficio paghe;
 * - nelle altre il pagamento pieno è corretto: il sito dice solo **quanto varrebbe** attivarla, e non è un risparmio
 *   dell'azienda (i soldi trattenuti vanno redistribuiti).
 *
 * Gli eventi si contano dalle **voci di carenza delle buste**, che portano le date del certificato nella nota
 * («Dal 12/12/2025 Al 14/12/2025»): voci con date attaccate = un evento. Non dal calendario del LUL, che nei giorni di
 * riposo non segna la malattia (accorcia e fonde gli eventi). Il calendario serve solo a sapere se il giorno prima o
 * dopo l'inizio era un riposo. Dove c'è il certificato (registro dei certificati, src/domain/personale/certificati.ts)
 * valgono il suo tipo e la sua prognosi: una continuazione o una ricaduta non è un evento nuovo, e la prognosi iniziale
 * è quella scritta sul certificato. Dove non c'è, si usa la durata ricostruita dalle buste (carenza più le integrazioni
 * attaccate): nelle prove di ottobre 2026 dava la stessa risposta del certificato in 143 casi su 147.
 */
import { eMalattia, type GiornoLul } from "./eventiMalattia";

/** Percentuale dovuta sui primi tre giorni, per numero d'ordine dell'evento a ridosso di un giorno non lavorativo. */
export const percentualeDovuta = (n: number) => (n <= 3 ? 100 : n === 4 ? 75 : n === 5 ? 50 : n === 6 ? 25 : 0);
/** Prognosi da cui la regola non si applica (giorni). */
export const PROGNOSI_ESCLUSA = 7;

export type TipoGiorno = "M" | "R" | "L";
/** Un giorno del calendario del LUL: malattia, lavorato (o un'altra assenza), riposo (senza ore e senza giustificativi). */
export const tipoGiorno = (d: GiornoLul): TipoGiorno => (d.giust.some(([c]) => eMalattia(c)) ? "M" : d.ore > 0 || (d.str ?? 0) > 0 || d.giust.length > 0 ? "L" : "R");

/** Percentuale pagata da una voce di carenza di malattia; null = non è una voce di carenza di malattia. */
export function percentualePagata(descrizione: string): number | null {
  if (!/CARENZA/i.test(descrizione) || /INFORTUN/i.test(descrizione)) return null;
  if (/non\s*retr/i.test(descrizione)) return 0;
  const m = /(\d{1,3}(?:[.,]\d+)?)\s*%/.exec(descrizione);
  return m ? Number(m[1].replace(",", ".")) : 100;
}

const dataDa = (s: string) => { const [g, m, a] = s.split("/"); return `${a.length === 2 ? "20" + a : a}-${m}-${g}`; };
/** Le date scritte nella nota di una voce di malattia: «Dal 12/12/2025 Al 14/12/2025» (anche con l'anno a due cifre). */
export function dateNota(nota: string | null | undefined): { da: string; a: string } | null {
  const m = /Dal\s*(\d{2}\/\d{2}\/\d{2,4})\s*Al\s*(\d{2}\/\d{2}\/\d{2,4})/i.exec(nota ?? "");
  return m ? { da: dataDa(m[1]), a: dataDa(m[2]) } : null;
}

const piu = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const gg = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const r2 = (x: number) => Math.round(x * 100) / 100;

/** Una voce di malattia di un cedolino: carenza (con la sua percentuale) o integrazione. */
export type VoceMalattia = { mese: string; station: string; descrizione: string; giorni: number; importo: number; nota: string | null };
export type PersonaCarenza = {
  codice: string; cf: string; nome: string; station: string;
  /** i giorni dei calendari del LUL, per data */
  calendario: Map<string, TipoGiorno>;
  voci: VoceMalattia[];
};
/** Un certificato del registro, per quello che serve qui. */
export type CertificatoEvento = { inizio: string; fine: string | null; tipo: string };

export type EventoCarenza = {
  inizio: string; fineCarenza: string;
  /** fine della malattia: dalla busta (carenza più integrazioni attaccate) */
  fine: string; durata: number;
  station: string; giorni: number; importo: number;
  /** percentuale pagata in busta (la più bassa, se l'evento ha più voci) */
  pagata: number;
  aRidosso: boolean; breve: boolean;
  /** da dove vengono tipo e prognosi */
  fonte: "certificato" | "busta";
  /** tipo del certificato, se c'è: una continuazione o una ricaduta non è un evento nuovo */
  tipo: string | null; prognosi: number | null;
  /** lo conta la regola: a ridosso di un riposo, breve, e non una continuazione o una ricaduta */
  contato: boolean; n: number | null;
  /** percentuale dovuta secondo la regola */
  attesa: number;
  /** quanto è stato pagato oltre la regola */
  inPiu: number;
  /** la station dell'evento è tra quelle dove la riduzione è applicata */
  attiva: boolean;
};

/** Gli eventi di carenza di una persona dalle voci delle buste: voci con date attaccate = un evento. */
export function eventiDaVoci(p: PersonaCarenza, certificati: CertificatoEvento[], attive: string[]): { eventi: EventoCarenza[]; senzaDate: number } {
  const car = p.voci.flatMap((v) => { const pct = percentualePagata(v.descrizione), d = dateNota(v.nota); return pct !== null && d ? [{ ...v, pct, ...d }] : []; }).sort((a, b) => a.da.localeCompare(b.da) || a.a.localeCompare(b.a));
  const senzaDate = p.voci.filter((v) => percentualePagata(v.descrizione) !== null && !dateNota(v.nota)).length;
  const integr = p.voci.flatMap((v) => { const d = /integr/i.test(v.descrizione) ? dateNota(v.nota) : null; return d ? [d] : []; });
  const eventi: EventoCarenza[] = [];
  for (const v of car) {
    const u = eventi[eventi.length - 1];
    if (u && gg(u.fineCarenza, v.da) <= 1) { if (v.a > u.fineCarenza) u.fineCarenza = v.a; u.giorni += v.giorni; u.importo += v.importo; u.pagata = Math.min(u.pagata, v.pct); continue; }
    eventi.push({ inizio: v.da, fineCarenza: v.a, fine: v.a, durata: 0, station: v.station, giorni: v.giorni, importo: v.importo, pagata: v.pct, aRidosso: false, breve: true, fonte: "busta", tipo: null, prognosi: null, contato: false, n: null, attesa: 100, inPiu: 0, attiva: false });
  }
  let n = 0;
  for (const e of eventi) {
    e.fine = e.fineCarenza;
    for (let mosso = true; mosso;) { mosso = false; for (const i of integr) { const d = gg(e.fine, i.da); if (d <= 1 && d >= -2 && i.a > e.fine) { e.fine = i.a; mosso = true; } } }
    e.durata = gg(e.inizio, e.fine) + 1;
    e.aRidosso = p.calendario.get(piu(e.inizio, -1)) === "R" || p.calendario.get(piu(e.inizio, 1)) === "R";
    const cs = certificati.filter((c) => c.inizio === e.inizio), c = cs.find((x) => x.tipo === "INIZIO") ?? cs[0];
    if (c) { e.fonte = "certificato"; e.tipo = c.tipo; e.prognosi = c.fine ? gg(c.inizio, c.fine) + 1 : null; }
    // con il certificato vale la sua prognosi; senza, la durata ricostruita dalle buste
    e.breve = (e.prognosi ?? e.durata) < PROGNOSI_ESCLUSA;
    const nuovo = e.tipo !== "CONT" && e.tipo !== "RICAD" && e.tipo !== "RICOVERO";
    e.contato = e.aRidosso && e.breve && nuovo;
    if (e.contato) { e.n = ++n; e.attesa = percentualeDovuta(n); }
    e.giorni = r2(e.giorni); e.importo = r2(e.importo);
    e.inPiu = e.pagata > 0 && e.attesa < e.pagata ? r2(e.importo * (1 - e.attesa / e.pagata)) : 0;
    e.attiva = attive.includes(e.station);
  }
  return { eventi, senzaDate };
}

export type EventoRidotto = { inizio: string; n: number; percentuale: number; giorni: number; pagata: number; station: string; attiva: boolean; inPiu: number; fonte: "certificato" | "busta" };
export type RigaCarenza = {
  codice: string; cf: string; nome: string; station: string;
  /** tutti gli eventi di carenza dell'anno */
  eventi: number;
  /** eventi brevi che iniziano a ridosso di un giorno non lavorativo: sono quelli che la regola conta */
  aRidosso: number;
  /** quelli dal quarto in poi, con la percentuale dovuta e quella pagata */
  daRidurre: EventoRidotto[];
  giorniDaRidurre: number;
  giorniPieni: number; giorniRidotti: number; pagatoPieno: number; pagatoRidotto: number;
  /** pagato oltre la regola nelle station dove la riduzione è applicata: da verificare */
  inPiu: number;
  /** pagato oltre la regola nelle station dove la riduzione non è applicata: quanto varrebbe attivarla (non è un errore) */
  potenziale: number;
  /** almeno un evento da ridurre pagato di più, in una station dove la riduzione è applicata */
  segnale: boolean;
  /** voci di carenza senza date nella nota: non si riescono a mettere in fila */
  senzaDate: number;
};

/**
 * Per persona: gli eventi dell'anno, quelli che la regola conta, quelli dal quarto in poi e cosa è stato pagato.
 * `segnale` solo dove la riduzione è applicata; altrove l'importo va in `potenziale`.
 */
export function controlloCarenza(persone: PersonaCarenza[], certificati: Map<string, CertificatoEvento[]>, attive: string[], anno: number): { righe: RigaCarenza[]; eventi: (EventoCarenza & { codice: string })[] } {
  const righe: RigaCarenza[] = [], tutti: (EventoCarenza & { codice: string })[] = [];
  for (const p of persone) {
    // la regola conta gli eventi dell'anno di calendario: quelli dell'anno prima non entrano nel numero d'ordine
    const soloAnno: PersonaCarenza = { ...p, voci: p.voci.filter((v) => { const d = dateNota(v.nota); return !d || d.da.startsWith(`${anno}-`); }) };
    const { eventi, senzaDate } = eventiDaVoci(soloAnno, certificati.get(p.cf.toUpperCase()) ?? [], attive);
    if (!eventi.length && !senzaDate) continue;
    const daRidurre = eventi.filter((e) => e.contato && e.attesa < 100).map((e): EventoRidotto => ({ inizio: e.inizio, n: e.n!, percentuale: e.attesa, giorni: e.giorni, pagata: e.pagata, station: e.station, attiva: e.attiva, inPiu: e.inPiu, fonte: e.fonte }));
    const somma = (xs: EventoCarenza[], k: "giorni" | "importo" | "inPiu") => r2(xs.reduce((a, e) => a + e[k], 0));
    const pieni = eventi.filter((e) => e.pagata >= 100), ridotti = eventi.filter((e) => e.pagata < 100);
    const inPiu = somma(eventi.filter((e) => e.attiva), "inPiu"), potenziale = somma(eventi.filter((e) => !e.attiva), "inPiu");
    righe.push({
      codice: p.codice, cf: p.cf, nome: p.nome, station: p.station, eventi: eventi.length, aRidosso: eventi.filter((e) => e.contato).length, daRidurre,
      giorniDaRidurre: r2(daRidurre.reduce((a, e) => a + e.giorni, 0)), giorniPieni: somma(pieni, "giorni"), giorniRidotti: somma(ridotti, "giorni"), pagatoPieno: somma(pieni, "importo"), pagatoRidotto: somma(ridotti, "importo"),
      inPiu, potenziale, segnale: daRidurre.some((e) => e.attiva && e.inPiu > 0.5), senzaDate,
    });
    for (const e of eventi) tutti.push({ ...e, codice: p.codice });
  }
  righe.sort((a, b) => Number(b.segnale) - Number(a.segnale) || b.inPiu - a.inPiu || b.potenziale - a.potenziale || b.aRidosso - a.aRidosso || b.eventi - a.eventi);
  return { righe, eventi: tutti };
}

export type StationCarenza = {
  station: string; attiva: boolean;
  /** persone con almeno 4 eventi contati dalla regola */
  persone4: number;
  /** eventi dal quarto in poi */
  eventiDal4: number;
  /** ridotti dall'ufficio paghe per questa regola (75%, 25%, 37,5%, non retribuita; il 50% da solo è quasi sempre la metà paga) */
  ridotti: number;
  /** eventi dal quarto in poi pagati al 100% */
  pieni: number; personePieni: number;
  /** pagato oltre la regola: da verificare se la station è attiva, altrimenti quanto varrebbe attivarla */
  importo: number;
};
/** Il riepilogo per station (quella del mese dell'evento): dove la riduzione si vede in busta e dove no. */
export function carenzaPerStation(eventi: (EventoCarenza & { codice: string })[], attive: string[]): StationCarenza[] {
  const st = [...new Set(eventi.map((e) => e.station))].sort((a, b) => Number(a === "GLS") - Number(b === "GLS") || a.localeCompare(b));
  return st.map((station) => {
    const xs = eventi.filter((e) => e.station === station), per = new Map<string, number>();
    for (const e of xs) if (e.contato) per.set(e.codice, (per.get(e.codice) ?? 0) + 1);
    const dal4 = xs.filter((e) => e.contato && e.attesa < 100), pieni = dal4.filter((e) => e.pagata >= 100);
    return { station, attiva: attive.includes(station), persone4: [...per.values()].filter((n) => n >= 4).length, eventiDal4: dal4.length, ridotti: xs.filter((e) => e.pagata < 100 && e.pagata !== 50).length, pieni: pieni.length, personePieni: new Set(pieni.map((e) => e.codice)).size, importo: r2(xs.reduce((a, e) => a + e.inPiu, 0)) };
  });
}
