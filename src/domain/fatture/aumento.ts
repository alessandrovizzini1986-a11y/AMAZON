import { isRotta, normalizzaVoce } from "./classifica";
import { dsAmazon, DS_FATTURATO } from "./fatturato";
import { inizioSettimana } from "@/domain/forecast/settimane";
import { rottaCorretta, type RigaTariffa } from "./tariffeSotto";

/**
 * L'aumento annunciato da Amazon (mail girata dal titolare il 29/12/2026): dal 1° gennaio 2027 la rotta completa Standard Parcel vale
 * 284,47 €. In fattura si vede dalla settimana 3; nella fattura della settimana 6 arriva l'arretrato delle settimane 1 e 2.
 * Il controllo delle tariffe confronta le station tra loro: se Amazon si dimentica dell'aumento per tutte non se ne accorge. Qui si
 * confronta quello che ha pagato con quello che ha promesso, giorno per giorno e non per numero di settimana: la settimana 1 di
 * Amazon comincia domenica 3 gennaio, quindi l'1 e il 2 gennaio nella mail non sono nominati.
 *
 * Di ogni voce si dice quanto si è sicuri del prezzo nuovo:
 *  - SCRITTA: il prezzo è nella mail (Configurazione, `fatture.aumento.2027`);
 *  - UGUALE: a dicembre valeva quanto una voce scritta. Ad aprile 2026 queste voci sono salite tutte insieme;
 *  - VISTA: Amazon non l'ha nominata, ma dalla settimana 3 la paga di più: l'arretrato spetta anche a lei. Nel 2026 l'arretrato di
 *    maggio copriva dal 1° gennaio tutte le voci, same day comprese (rifatto il conto: 3% di scarto sul totale).
 */
export const AUMENTO = { dal: "2027-01-01", settimana1: "2027-01-03", nuovoPrezzo: "2027-01-17", settimana6: "2027-02-07", fineSettimana6: "2027-02-13" } as const;
/** Sotto questa cifra per station è un arrotondamento. */
export const TOLLERANZA_AUMENTO = 5;
const BASE_DA = "2026-11-01";

export type Sicurezza = "SCRITTA" | "UGUALE" | "VISTA";
export type VoceAumento = { voce: string; vecchio: number; nuovo: number; sicurezza: Sicurezza };
export type RigaArretrato = { ds: string; data: string; avere: number; numero: string };
export type PagataSotto = { ds: string; numero: string; voce: string; dal: string; al: string; rotte: number; pagato: number; giusto: number; manca: number; sicurezza: Sicurezza };
export type StatoAumento = "PRIMA" | "ASPETTA" | "GIUSTO" | "CHIEDI" | "MANCA";
export type StationAumento = {
  ds: string; stato: StatoAumento; fattureFinoAl: string | null; rotte: number;
  /** arretrato che ci spetta dal 1° al 16 gennaio: quello scritto nella mail e quello delle altre voci */
  scritto: number; altre: number; dovuto: number;
  /** la parte del dovuto che cade l'1 e il 2 gennaio, fuori dalle settimane 1 e 2 */
  primiDue: number;
  ricevuto: number; fatture: string[];
  /** dovuto meno ricevuto; finché l'arretrato non è atteso resta scritto qui ma non è un errore */
  manca: number;
  /** dalla settimana 3 in poi, rotte ancora al prezzo vecchio */
  sotto: PagataSotto[]; mancaSotto: number;
};
export type EsitoAumento = { voci: VoceAumento[]; station: StationAumento[]; iniziato: boolean };

const c2 = (x: number) => Math.round(x * 100) / 100;
const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const gg = (d: string) => d.split("-").reverse().join("/");

/** «Voce=284,47» → voce e prezzo. Una riga scritta male si salta. */
export function leggiAnnunciate(righe: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of righe) {
    const i = r.lastIndexOf("="), voce = normalizzaVoce(r.slice(0, i)), p = r.slice(i + 1).trim();
    const v = Number(p.includes(",") ? p.replace(/\./g, "").replace(",", ".") : p);
    if (i > 0 && voce && v > 0) m.set(voce, v);
  }
  return m;
}

function prezzoPiuPagato(righe: { prezzo: number; quantita: number }[]): number | null {
  const m = new Map<number, number>();
  for (const r of righe) m.set(r.prezzo, (m.get(r.prezzo) ?? 0) + r.quantita);
  return [...m].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
}

type R = RigaTariffa & { voce: string; prezzo: number };
const rotteVere = (righe: RigaTariffa[]): R[] => righe.filter((r) => isRotta(r.classe) && r.quantita > 0 && r.avere > 0)
  .map((r) => ({ ...r, ds: dsAmazon(r.ds), data: r.data.slice(0, 10), voce: normalizzaVoce(r.descrizione), prezzo: c2(r.avere / r.quantita) }));

/** Le voci che aumentano, con il prezzo di dicembre e quello nuovo. */
export function vociAumento(righe: RigaTariffa[], annunciate: Map<string, number>): VoceAumento[] {
  const per = new Map<string, R[]>();
  for (const r of rotteVere(righe)) if (r.data >= BASE_DA) (per.get(r.voce) ?? per.set(r.voce, []).get(r.voce)!).push(r);
  const vecchi = new Map<string, number>();
  for (const [v, l] of per) { const p = prezzoPiuPagato(l.filter((r) => r.data < AUMENTO.dal)); if (p !== null) vecchi.set(v, p); }
  const nuovoDi = new Map<number, number>(); // prezzo di dicembre di una voce scritta → prezzo nuovo
  for (const [v, p] of annunciate) if (vecchi.has(v)) nuovoDi.set(vecchi.get(v)!, p);
  const out: VoceAumento[] = [];
  for (const [voce, vecchio] of vecchi) {
    const visto = prezzoPiuPagato(per.get(voce)!.filter((r) => r.data >= AUMENTO.nuovoPrezzo));
    if (annunciate.has(voce)) out.push({ voce, vecchio, nuovo: annunciate.get(voce)!, sicurezza: "SCRITTA" });
    else if (visto !== null && visto > vecchio && visto !== nuovoDi.get(vecchio)) out.push({ voce, vecchio, nuovo: visto, sicurezza: "VISTA" });
    else if (nuovoDi.has(vecchio)) out.push({ voce, vecchio, nuovo: nuovoDi.get(vecchio)!, sicurezza: "UGUALE" });
  }
  const ordine: Sicurezza[] = ["SCRITTA", "UGUALE", "VISTA"];
  return out.sort((a, b) => ordine.indexOf(a.sicurezza) - ordine.indexOf(b.sicurezza) || a.voce.localeCompare(b.voce));
}

export function controllaAumento(righe: RigaTariffa[], arretrati: RigaArretrato[], annunciate: Map<string, number>): EsitoAumento {
  const voci = vociAumento(righe, annunciate), di = new Map(voci.map((v) => [v.voce, v]));
  const dopo = rotteVere(righe).filter((r) => r.data >= AUMENTO.dal);
  const station = DS_FATTURATO.map((ds): StationAumento => {
    const mie = dopo.filter((r) => r.ds === ds);
    let scritto = 0, altre = 0, primiDue = 0, rotte = 0;
    const sotto = new Map<string, PagataSotto>();
    for (const r of mie) {
      const v = di.get(r.voce);
      if (!v) continue;
      rotte += r.quantita;
      if (r.prezzo > v.nuovo - 0.005) continue;
      if (r.data < AUMENTO.nuovoPrezzo) {
        // un prezzo più basso anche di quello di dicembre è un altro errore, e lo segna già il controllo delle tariffe
        const e = (v.nuovo - Math.max(r.prezzo, v.vecchio)) * r.quantita;
        if (v.sicurezza === "SCRITTA") scritto += e; else altre += e;
        if (r.data < AUMENTO.settimana1) primiDue += e;
      } else if (v.sicurezza !== "VISTA" && r.prezzo >= v.vecchio * 0.99) {
        const k = `${r.numero}|${r.voce}|${r.prezzo}`;
        const x = sotto.get(k) ?? { ds, numero: r.numero, voce: r.voce, dal: r.data, al: r.data, rotte: 0, pagato: r.prezzo, giusto: v.nuovo, manca: 0, sicurezza: v.sicurezza };
        if (r.data < x.dal) x.dal = r.data; if (r.data > x.al) x.al = r.data;
        x.rotte += r.quantita; x.manca = c2(x.manca + (v.nuovo - r.prezzo) * r.quantita);
        sotto.set(k, x);
      }
    }
    // l'arretrato può arrivare in una riga sola («Adeguamento retroattivo…», come nel 2026) o come correzioni voce per voce
    const arrivi = [
      ...arretrati.filter((a) => dsAmazon(a.ds) === ds && a.data >= AUMENTO.dal),
      ...righe.filter((r) => dsAmazon(r.ds) === ds && r.data.slice(0, 10) >= AUMENTO.dal && r.quantita <= 0 && r.avere > 0 && di.has(rottaCorretta(r.descrizione) ?? "")),
    ];
    const ricevuto = c2(arrivi.reduce((s, a) => s + a.avere, 0));
    scritto = c2(scritto); altre = c2(altre);
    const dovuto = c2(scritto + altre), lista = [...sotto.values()].sort((a, b) => a.dal.localeCompare(b.dal));
    // quello che avanza dall'arretrato copre le rotte pagate meno dopo
    const mancaSotto = Math.max(0, c2(lista.reduce((s, x) => s + x.manca, 0) - Math.max(0, ricevuto - dovuto)));
    const fattureFinoAl = mie.reduce<string | null>((m, r) => (m === null || r.data > m ? r.data : m), null);
    const manca = Math.max(0, c2(dovuto - ricevuto));
    const atteso = ricevuto > 0 || (fattureFinoAl !== null && fattureFinoAl >= AUMENTO.fineSettimana6);
    const scritteSotto = lista.some((x) => x.sicurezza === "SCRITTA");
    const sottoVero = mancaSotto > TOLLERANZA_AUMENTO, arretratoManca = atteso && manca > TOLLERANZA_AUMENTO;
    const stato: StatoAumento = fattureFinoAl === null ? "PRIMA"
      : (sottoVero && scritteSotto) || (arretratoManca && scritto - ricevuto > TOLLERANZA_AUMENTO) ? "MANCA"
      : sottoVero || arretratoManca ? "CHIEDI" : atteso ? "GIUSTO" : "ASPETTA";
    return { ds, stato, fattureFinoAl, rotte, scritto, altre, dovuto, primiDue: c2(primiDue), ricevuto, fatture: [...new Set(arrivi.map((a) => a.numero))].sort(), manca, sotto: lista, mancaSotto };
  });
  return { voci, station, iniziato: station.some((s) => s.stato !== "PRIMA") };
}

/** Quanto chiedere ad Amazon oggi: l'arretrato conta solo da quando doveva essere arrivato. */
export const daChiedere = (s: StationAumento) => (s.stato === "MANCA" || s.stato === "CHIEDI" ? c2((s.ricevuto > 0 || (s.fattureFinoAl ?? "") >= AUMENTO.fineSettimana6 ? s.manca : 0) + s.mancaSotto) : 0);
export const daGuardare = (e: EsitoAumento) => e.station.filter((s) => s.stato === "MANCA" || s.stato === "CHIEDI");
/** I casi da guardare: arretrato e prezzo sono due cose, così segnarne una come gestita non nasconde l'altra. */
export type CasoAumento = { chiave: string; ds: string; cosa: string; euro: number };
export function casiAumento(e: EsitoAumento): CasoAumento[] {
  return daGuardare(e).flatMap((s) => {
    const arretrato = c2(daChiedere(s) - s.mancaSotto);
    return [
      ...(arretrato > TOLLERANZA_AUMENTO ? [{ chiave: `2027|${s.ds}|ARRETRATO`, ds: s.ds, cosa: "arretrato dal 1° al 16 gennaio", euro: arretrato }] : []),
      ...(s.mancaSotto > TOLLERANZA_AUMENTO ? [{ chiave: `2027|${s.ds}|PREZZO`, ds: s.ds, cosa: "rotte ancora al prezzo vecchio", euro: s.mancaSotto }] : []),
    ];
  });
}
/** Le righe che guarda già questo controllo: quello delle tariffe le salta, altrimenti gli stessi euro si chiederebbero due volte. */
export function dellAumento(righe: RigaTariffa[], annunciate: Map<string, number>): (r: { voce: string; data: string; prezzo: number }) => boolean {
  const di = new Map(vociAumento(righe, annunciate).map((v) => [v.voce, v]));
  return (r) => {
    const v = r.data >= AUMENTO.dal ? di.get(r.voce) : undefined;
    return !!v && r.prezzo >= v.vecchio * 0.99 && (r.data < AUMENTO.nuovoPrezzo || v.sicurezza !== "VISTA");
  };
}
/** Manca proprio la cifra dei primi due giorni di gennaio: si sono fermati alle settimane 1 e 2. */
export const mancanoIPrimiDue = (s: StationAumento) => s.primiDue > TOLLERANZA_AUMENTO && s.manca > 0 && Math.abs(s.manca - s.primiDue) <= TOLLERANZA_AUMENTO;

/** La risposta in testa. */
export function fraseAumento(e: EsitoAumento): string {
  if (!e.iniziato) return "Non lo so ancora: le fatture di gennaio 2027 non sono arrivate.";
  const male = daGuardare(e), certe = male.filter((s) => s.stato === "MANCA");
  if (certe.length) return `No. ${certe.length === 1 ? `A ${certe[0].ds}` : `In ${certe.length} station`} Amazon ha pagato meno di quello che ha scritto. Da chiedere: ${eur(male.reduce((t, s) => t + daChiedere(s), 0))} €.`;
  if (male.length) return `Quasi. La rotta standard torna; su altre rotte ${male.length === 1 ? `di ${male[0].ds}` : `di ${male.length} station`} mancano ${eur(male.reduce((t, s) => t + daChiedere(s), 0))} €, da chiarire con Amazon.`;
  const fatte = e.station.filter((s) => s.stato === "GIUSTO").length;
  if (fatte === e.station.length) return "Sì. Amazon ha pagato l'aumento giusto in tutte le station, arretrato compreso.";
  const arretrato = e.station.reduce((t, s) => t + s.manca, 0);
  return `Per ora sì. ${fatte ? `Tutto pagato in ${fatte} station su ${e.station.length}. ` : ""}Arretrato che Amazon ci deve ancora: ${eur(arretrato)} €, atteso con la fattura della settimana 6 (7–13 febbraio).`;
}

/** Il testo da mandare ad Amazon per una station. */
export function testoAumento(s: StationAumento, voci: VoceAumento[]): string {
  const std = voci.find((v) => v.sicurezza === "SCRITTA");
  const righe = [`Buongiorno, abbiamo controllato l'aumento della tariffa dal 1° gennaio 2027${std ? ` (rotta completa Standard Parcel a ${eur(std.nuovo)} €)` : ""} per la station ${s.ds}.`];
  const ds = daChiedere(s) - s.mancaSotto;
  if (ds > TOLLERANZA_AUMENTO) {
    righe.push(`Arretrato dal 1° al 16 gennaio: ci risultano dovuti ${eur(s.dovuto)} €, ne abbiamo ricevuti ${eur(s.ricevuto)}${s.fatture.length ? ` (${s.fatture.join(", ")})` : ""}. Mancano ${eur(s.manca)} € più IVA.`);
    if (mancanoIPrimiDue(s)) righe.push("La differenza è quella dell'1 e del 2 gennaio, che cadono prima della settimana 1 ma dopo la decorrenza dell'aumento.");
  }
  for (const x of s.sotto) righe.push(`Fattura ${x.numero}, ${x.dal === x.al ? gg(x.dal) : `dal ${gg(x.dal)} al ${gg(x.al)}`}: ${x.rotte} × «${x.voce}» pagate ${eur(x.pagato)} € invece di ${eur(x.giusto)} €. Mancano ${eur(x.manca)} € più IVA.`);
  righe.push("Potete verificare e riconoscere la differenza? Grazie.");
  return righe.join("\n");
}

export const DOMANDA_AMAZON = `Buongiorno, sull'aumento della tariffa dal 1° gennaio 2027 vi chiediamo tre conferme.
1. L'1 e il 2 gennaio cadono prima della vostra settimana 1 (3–9 gennaio): l'arretrato nella fattura della settimana 6 comprende anche quei due giorni?
2. Il prezzo di 284,47 € vale anche per le altre rotte da 7 ore e 48 minuti (Nursery, ORDT, Rescue, Large Van, Small Van, Special Access)?
3. Quali sono i prezzi nuovi di tutte le altre rotte (9 ore, blocchi più corti, Same day, ritiri, Micro) e delle rotte annullate?
Grazie.`;

/**
 * Quanto vale in più una rotta di ogni station e classe con i prezzi nuovi, dalle rotte della finestra di calibrazione della stima:
 * (prezzo nuovo − prezzo pagato) sulle rotte che lo riceveranno ÷ tutte le rotte della classe. Con le fatture al prezzo nuovo va a zero da solo.
 */
export type SalitaRotte = { dal: string; perRotta: Record<string, number> };
export function salitaPerRotta(righe: RigaTariffa[], settimane: Record<string, string[]>, annunciate: Map<string, number>): SalitaRotte {
  const di = new Map(vociAumento(righe, annunciate).map((v) => [v.voce, v]));
  const m = new Map<string, { q: number; e: number }>();
  for (const r of rotteVere(righe)) {
    if (!settimane[r.ds]?.includes(inizioSettimana(r.data))) continue;
    const k = `${r.ds}|${r.classe}`, x = m.get(k) ?? { q: 0, e: 0 }, v = di.get(r.voce);
    x.q += r.quantita; if (v && r.prezzo < v.nuovo) x.e += (v.nuovo - Math.max(r.prezzo, v.vecchio)) * r.quantita;
    m.set(k, x);
  }
  return { dal: AUMENTO.dal, perRotta: Object.fromEntries([...m].filter(([, x]) => x.e > 0).map(([k, x]) => [k, x.e / x.q])) };
}
