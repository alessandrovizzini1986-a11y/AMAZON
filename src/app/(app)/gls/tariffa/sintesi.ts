import type { GiornoFile, Casella } from "@/domain/gls/fileGls";
import { fraseManca, lunga } from "@/domain/gls/fileGls";
import type { Conto, Ritmo } from "@/domain/gls/offerta";
import type { EsitoSim, Gruppo, Mosse } from "@/domain/gls/simulatorePersone";
import { aMese } from "@/lib/mesi";

/** Le frasi in testa alla pagina «Tariffa GLS». Pure, provate in tests/gls/offerta.test.ts. */
export const n = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as unknown as Intl.NumberFormatOptions));
export const pc = (x: number | null | undefined, d = 1) => (x == null ? "—" : `${n(x * 100, d)}%`);
export const euro = (x: number | null | undefined, d = 0) => (x == null ? "—" : `${n(x, d)} €`);

/** Le spedizioni per rotta di un periodo contro quelle messe nella tariffa. */
export function fraseProduttivita(vera: number | null, tariffa: number | null, periodo: string): string {
  if (vera === null) return `Non lo so ancora: ${periodo} non c'è nessuna rotta nei mandati.`;
  if (tariffa === null) return `${periodo[0].toUpperCase()}${periodo.slice(1)} ogni rotta porta ${n(vera, 1)} spedizioni.`;
  const d = Math.round((vera - tariffa) * 10) / 10;
  if (!d) return `Sì, giusto pari: ${periodo} ogni rotta porta ${n(vera, 1)} spedizioni, come nella tariffa.`;
  return d > 0 ? `Sì: ${periodo} ogni rotta porta ${n(vera, 1)} spedizioni, ${n(d, 1)} in più di quelle della tariffa.` : `No: ${periodo} ogni rotta porta ${n(vera, 1)} spedizioni, ${n(-d, 1)} in meno di quelle della tariffa.`;
}

/** Il mese messo sotto la tariffa nuova: quanto resterebbe. `chiuso` = ci sono tutti i mandati. */
export function fraseMese(mese: string, r: Ritmo, c: Conto | null, chiuso: boolean): string {
  if (!c || r.stima === null) return `Non lo so ancora: ${aMese(mese)} mancano i mandati.`;
  const volumi = chiuso ? `${n(r.affidate)} spedizioni affidate` : `circa ${n(r.stima)} spedizioni a fine mese${r.conPrevisione === r.mancano ? ", con la previsione di GLS" : ""}`;
  const soldi = c.resta >= 0 ? `resterebbero circa ${euro(Math.round(c.resta / 100) * 100)}` : `mancherebbero circa ${euro(Math.round(-c.resta / 100) * 100)}`;
  return `${c.resta >= 0 ? "Sì" : "No"}: con ${volumi}, ${soldi}${c.sottoMinimo ? ", contando il minimo garantito" : ""}.`;
}

export type Passo = { id: "MANDATO" | "LOG_GIORNALIERO" | "REPORT_GIORNALIERO" | "STAMPE" | "FORECAST" | "TARGHE" | "OFFERTA"; titolo: string; serve: string; fatto: boolean; stato: string; mancano: { giorno: string; tipo: Casella; nome: string; cosa: string }[] };
const STAMPE: Casella[] = ["CONSEGNE", "RITIRI_ORARIO", "RITIRI_PANNELLO"];
/**
 * I file che tengono viva la pagina, in ordine di importanza. Un passo è fatto solo se non manca nessun giorno; l'ordine dice
 * che cosa caricare per primo, e `mancano` il nome del file già scritto con la data giusta.
 */
export function passiFile(x: { giorni: readonly GiornoFile[]; oggi: string; forecastFinoAl: string | null; targhe: number; offerta: { nome: string } | null; nonLetta: string | null; al: Partial<Record<Casella, string | null>> }): Passo[] {
  const buchi = (tipi: readonly Casella[]) => x.giorni.flatMap((g) => tipi.filter((t) => g.manca.includes(t)).map((tipo) => ({ giorno: g.giorno, tipo, ...fraseManca(tipo, g.giorno) }))).reverse();
  const perGiorno = (id: "MANDATO" | "LOG_GIORNALIERO" | "REPORT_GIORNALIERO", titolo: string, serve: string): Passo => {
    const m = buchi([id]);
    return { id, titolo, serve, fatto: !m.length, mancano: m, stato: m.length ? `Manca ${m.length === 1 ? "un giorno" : `in ${m.length} giorni`}` : x.al[id] ? `C'è fino al ${lunga(x.al[id]!)}` : "Non manca niente" };
  };
  const stampe = buchi(STAMPE), coperto = !!x.forecastFinoAl && x.forecastFinoAl >= x.oggi;
  return [
    perGiorno("MANDATO", "Mandato di GLS", "Dà affidati, consegnati, ritiri e rotte: senza, la pagina è ferma."),
    perGiorno("LOG_GIORNALIERO", "Log giornaliero", "Dice quale mezzo è uscito: serve alla divisione per tipo di mezzo."),
    perGiorno("REPORT_GIORNALIERO", "Report giornaliero", "Dice quanti mezzi sono usciti: serve a controllare la divisione."),
    { id: "FORECAST", titolo: "Previsione di GLS", serve: "Dice quante spedizioni arrivano nelle prossime settimane.", fatto: coperto, mancano: [], stato: x.forecastFinoAl ? (coperto ? `C'è fino al ${lunga(x.forecastFinoAl)}` : `Si ferma al ${lunga(x.forecastFinoAl)}: serve il file nuovo`) : "Manca il file" },
    { id: "TARGHE", titolo: "Tipo di mezzo delle targhe", serve: "Una targa senza tipo finisce in «Non abbinato».", fatto: !x.targhe, mancano: [], stato: x.targhe ? `${x.targhe === 1 ? "Una targa è" : `${n(x.targhe)} targhe sono`} senza tipo` : "Tutte le targhe uscite hanno il tipo" },
    { id: "OFFERTA", titolo: "Excel dell'offerta", serve: "Dà il prezzo, il pareggio e il piano.", fatto: !!x.offerta && !x.nonLetta, mancano: [], stato: x.nonLetta ? `«${x.nonLetta}» non si legge: uso «${x.offerta?.nome ?? ""}»` : x.offerta ? `Letto da «${x.offerta.nome}»` : "Manca il file" },
    { id: "STAMPE", titolo: "Stampe di consegne e ritiri", serve: "Non cambiano questa pagina: servono a penali e giornata tipo.", fatto: !stampe.length, mancano: stampe, stato: stampe.length ? (stampe.length === 1 ? "Manca un file" : `Mancano ${n(stampe.length)} file`) : "Non manca niente" },
  ];
}
/** I passi che fermano questa pagina (le stampe no). */
export const daFareQui = (p: readonly Passo[]) => p.filter((x) => !x.fatto && x.id !== "STAMPE");
/** Il titolo di un passo dentro una frase: «mandato di GLS», non «mandato di gls». */
export const inFrase = (titolo: string) => titolo[0].toLowerCase() + titolo.slice(1);

/** Le persone scelte bastano? E quanto costano rispetto al piano. */
export function fraseSimulatore(e: Pick<EsitoSim, "senza" | "giorniScoperti" | "peggiore" | "costo" | "piano">, anno: number): string {
  const d = Math.round(e.costo) - Math.round(e.piano), costo = `Le persone costano ${euro(e.costo)} nell'anno, ${!d ? "come nel piano" : `${euro(Math.abs(d))} in ${d > 0 ? "più" : "meno"} del piano`}.`;
  if (!e.senza) return `Sì, bastano: ogni giorno del ${anno} c'è chi guida. ${costo}`;
  return `No, non bastano: ${e.giorniScoperti === 1 ? "in un giorno" : `in ${n(e.giorniScoperti)} giorni`} manca qualcuno e ${e.senza === 1 ? "resta senza autista una rotta" : `restano senza autista ${n(e.senza)} rotte`}. Nel giorno peggiore ${e.peggiore === 1 ? "manca un autista" : `mancano ${n(e.peggiore)} autisti`}. ${costo}`;
}

const NOMI_GRUPPO: Record<Gruppo, string> = { fissi: "fissi", partTime: "part-time", mog: "MOG" };
/** Cosa si è mosso: «−10 fissi, MOG scritti a mano in 3 mesi». */
export function mosseInParole(m: Mosse): string {
  const pezzi = (Object.keys(NOMI_GRUPPO) as Gruppo[]).flatMap((g) => {
    const mesi = Object.keys(m[g].mesi).length, nome = NOMI_GRUPPO[g];
    return [...(m[g].piu && mesi < 12 ? [`${m[g].piu > 0 ? "+" : "−"}${Math.abs(m[g].piu)} ${nome}`] : []), ...(mesi ? [`${nome} scritti a mano in ${mesi === 1 ? "un mese" : mesi === 12 ? "tutti i mesi" : `${mesi} mesi`}`] : [])];
  });
  return pezzi.length ? pezzi.join(", ") : "come nel piano";
}
