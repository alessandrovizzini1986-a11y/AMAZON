/**
 * «In breve»: la prima pagina del sito, per una persona qualsiasi (titolare 20/12/2026: «9 persone su 10 si spaventano…
 * alla fine interessa sempre: questa settimana stanno tagliando le rotte? come stiamo andando? e rispetto alla settimana
 * prima? e alla stessa settimana dell'anno prima? quanti furgoni abbiamo oggi per station? quante persone? bastano? e
 * l'anno prima?»). Qui non si rifà nessun conto: si mettono in fila numeri che il sito ha già (rotte effettive dello
 * storico, furgoni e persone del Cruscotto, persone che servono di «Persone per le rotte») e li si confronta con allora.
 *
 * Regole dei confronti, tutte «mele con mele»:
 *  - rotte: gli stessi giorni della settimana, station per station (un giorno entra solo se c'è sia adesso sia allora);
 *  - furgoni e persone: la foto che il sito scatta ogni giorno per station (`Foto`); dove la foto non c'è il dato manca,
 *    non è zero, e la pagina dice da quando il sito tiene il conto.
 */
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { LETTURE } from "@/domain/cruscotto";
import type { GiornoStorico } from "@/domain/forecast/previsioneRotte";

/** Una settimana e un anno prima, negli stessi giorni della settimana (52 settimane = 364 giorni). */
export const GIORNI_SETTIMANA_PRIMA = 7, GIORNI_ANNO_PRIMA = 364;

/** Un giorno con le rotte vere e chiuso: quelle di oggi sono provvisorie e non si confrontano. */
const chiuso = (g: GiornoStorico | undefined, oggi: string): g is GiornoStorico & { rotte: number } => !!g && g.rotte !== null && g.fonte !== "oggi" && g.data < oggi;

/** La settimana da mostrare: quella in corso se ha già un giorno chiuso con le rotte (la settimana Amazon comincia la domenica), altrimenti quella appena finita. */
export function settimanaInVista(storico: GiornoStorico[], oggi: string): { domenica: string; inCorso: boolean } {
  const domenica = inizioSettimana(oggi);
  const haGiorni = storico.some((g) => g.data >= domenica && chiuso(g, oggi));
  return haGiorni ? { domenica, inCorso: true } : { domenica: addGiorni(domenica, -7), inCorso: false };
}

/** Adesso contro allora, sulle sole coppie di giorni che hanno tutti e due i dati. `pct` = adesso ÷ allora − 1. */
export type Confronto = { adesso: number | null; allora: number | null; differenza: number | null; pct: number | null; /** giorni-station confrontati su quelli della settimana */ coppie: number; attese: number };
const vuoto = (attese = 0): Confronto => ({ adesso: null, allora: null, differenza: null, pct: null, coppie: 0, attese });
const chiudi = (adesso: number, allora: number, coppie: number, attese: number): Confronto =>
  coppie === 0 ? vuoto(attese) : { adesso, allora, differenza: adesso - allora, pct: allora > 0 ? ((adesso - allora) / allora) * 100 : null, coppie, attese };
export const sommaConfronti = (xs: Confronto[]): Confronto => chiudi(xs.reduce((a, x) => a + (x.adesso ?? 0), 0), xs.reduce((a, x) => a + (x.allora ?? 0), 0), xs.reduce((a, x) => a + x.coppie, 0), xs.reduce((a, x) => a + x.attese, 0));

export type RotteDs = {
  ds: string; /** i giorni chiusi della settimana con le rotte */ giorni: string[]; rotte: number;
  /** rotte contro il forecast di Amazon in uso, sugli stessi giorni (un giorno senza forecast resta fuori) */ forecast: Confronto;
  settimanaPrima: Confronto; annoPrima: Confronto;
};

/** Le rotte della settimana, station per station e in totale, con i tre confronti: forecast, settimana prima, un anno prima. */
export function rotteSettimana(storico: GiornoStorico[], domenica: string, oggi: string, stations: readonly string[]): { perDs: RotteDs[]; totale: RotteDs; finoAl: string | null } {
  const per = new Map<string, GiornoStorico>();
  for (const g of storico) per.set(`${g.ds}|${g.data}`, g);
  const giorniSettimana = Array.from({ length: 7 }, (_, i) => addGiorni(domenica, i));
  let finoAl: string | null = null;
  const perDs = stations.map((ds): RotteDs => {
    const giorni = giorniSettimana.filter((d) => chiuso(per.get(`${ds}|${d}`), oggi));
    for (const d of giorni) if (!finoAl || d > finoAl) finoAl = d;
    const rotte = giorni.reduce((a, d) => a + per.get(`${ds}|${d}`)!.rotte!, 0);
    let fa = 0, fb = 0, fn = 0;
    for (const d of giorni) { const g = per.get(`${ds}|${d}`)!; if (g.uso !== null) { fa += g.rotte!; fb += g.uso; fn++; } }
    const allora = (spostamento: number): Confronto => {
      let a = 0, b = 0, n = 0;
      for (const d of giorni) { const p = per.get(`${ds}|${addGiorni(d, -spostamento)}`); if (chiuso(p, oggi)) { a += per.get(`${ds}|${d}`)!.rotte!; b += p.rotte; n++; } }
      return chiudi(a, b, n, giorni.length);
    };
    return { ds, giorni, rotte, forecast: chiudi(fa, fb, fn, giorni.length), settimanaPrima: allora(GIORNI_SETTIMANA_PRIMA), annoPrima: allora(GIORNI_ANNO_PRIMA) };
  });
  const totale: RotteDs = {
    ds: "*", giorni: giorniSettimana.filter((d) => perDs.some((r) => r.giorni.includes(d))), rotte: perDs.reduce((a, r) => a + r.rotte, 0),
    forecast: sommaConfronti(perDs.map((r) => r.forecast)), settimanaPrima: sommaConfronti(perDs.map((r) => r.settimanaPrima)), annoPrima: sommaConfronti(perDs.map((r) => r.annoPrima)),
  };
  return { perDs, totale, finoAl };
}

/** Rotte tagliate la mattina (annullate in ritardo da Amazon) in una settimana: somma dei giorni che hanno il dato; nessun giorno con il dato = manca, non zero. */
export function tagliateSettimana(tagli: Map<string, number | null>, domenica: string, ds: string, fino: string): { tagliate: number | null; giorni: number } {
  let s = 0, n = 0;
  for (let i = 0; i < 7; i++) { const d = addGiorni(domenica, i); if (d > fino) break; const v = tagli.get(`${ds}|${d}`); if (v !== null && v !== undefined) { s += v; n++; } }
  return { tagliate: n ? s : null, giorni: n };
}

/** La foto di un giorno per station: quanti furgoni e quante persone c'erano. La scatta il sito, una al giorno. */
export type Foto = { giorno: string; ds: string; attivi: number; officina: number; sostitutivi: number; disponibili: number; sic: number; std: number };
/** Quanti giorni prima si accetta una foto, se quella del giorno esatto manca (il sito potrebbe non aver girato quel giorno). */
export const TOLLERANZA_FOTO = 3;
/** La foto di quel giorno, o la più vicina nei giorni subito prima; null = il sito non teneva ancora il conto. */
export function fotoDel(foto: Foto[], ds: string, giorno: string, tolleranza = TOLLERANZA_FOTO): Foto | null {
  const da = addGiorni(giorno, -tolleranza);
  let scelta: Foto | null = null;
  for (const f of foto) if (f.ds === ds && f.giorno <= giorno && f.giorno >= da && (!scelta || f.giorno > scelta.giorno)) scelta = f;
  return scelta;
}

/** Le letture che servono solo alla scheda «persone», che vede solo il titolare: agli altri non si nominano. */
const PEZZI_DELLE_PERSONE: string[] = ["persone che servono per le rotte", LETTURE.std, LETTURE.organico];
/** I pezzi della panoramica che «In breve» mostra davvero: furgoni e persone di oggi, la rotta massima del forecast e quante persone mancano per le rotte. */
export const PEZZI_PANORAMICA: string[] = [...PEZZI_DELLE_PERSONE, LETTURE.furgoni, LETTURE.forecast];
/** Tra le letture non riuscite della panoramica, solo quelle che servono a «In breve»: della scorecard o del Conto economico qui non c'è niente. */
export const pezziCheServono = (falliti: string[]): string[] => falliti.filter((x) => PEZZI_PANORAMICA.includes(x));
export const PEZZI_PERSONE = [...PEZZI_DELLE_PERSONE, "persone di un anno fa"];
/**
 * Perché non si risponde a «bastano?»: non si sa quanti ce ne sono, non si riesce a leggere quanti ne servono, oppure le
 * rotte previste non ci sono davvero. La causa si dice solo se è quella.
 */
export function nonSo(cosa: "i furgoni" | "le persone", quanti: number | null, falliti: string[]): string {
  if (quanti === null) return `Non so dirlo: adesso non riesco a contare ${cosa}.`;
  const furgoni = cosa === "i furgoni", letture: string[] = furgoni ? [LETTURE.forecast] : [LETTURE.forecast, ...PEZZI_DELLE_PERSONE];
  if (falliti.some((x) => letture.includes(x))) return `Non so dirlo: adesso non riesco a leggere ${furgoni ? "quanti" : "quante"} ne servono.`;
  return "Non so dirlo: mi mancano le rotte previste per le prossime settimane.";
}

/**
 * La foto di oggi si scatta solo se è completa: ogni station deve avere furgoni e persone (una lettura non riuscita dà null
 * e la riga non c'è), i file di organico e somministrati devono esserci, e un gruppo a zero in tutte le station vuol dire
 * che qualcosa non va: una foto sbagliata è peggio di una foto che manca.
 */
export function fotoCompleta(righe: Foto[], stations: readonly string[], file: { organico: string | null; std: string | null }): boolean {
  if (!stations.length || file.organico === null || file.std === null) return false;
  const perStation = stations.every((ds) => { const r = righe.find((x) => x.ds === ds); return !!r && r.attivi > 0 && r.sic + r.std > 0; });
  return perStation && righe.some((r) => r.sic > 0) && righe.some((r) => r.std > 0);
}

/** «Bastano?»: quello che ho contro quello che serve. Se uno dei due manca non si risponde. */
export type Bastano = { stato: "bastano" | "mancano" | "non-so"; /** quanti in più (positivo) o in meno (negativo) */ differenza: number | null };
export function bastano(ho: number | null, servono: number | null): Bastano {
  if (ho === null || servono === null) return { stato: "non-so", differenza: null };
  return { stato: ho >= servono ? "bastano" : "mancano", differenza: ho - servono };
}

/** Somma che non inventa: se manca anche un solo pezzo il totale manca. */
export const sommaIntera = (xs: (number | null)[]): number | null => (xs.length && xs.every((x) => x !== null) ? (xs as number[]).reduce((a, x) => a + x, 0) : null);

/** Differenza in parole, per chi non legge le percentuali: «12 in più», «3 in meno», «uguale». */
export function inParole(differenza: number | null): string | null {
  if (differenza === null) return null;
  const n = Math.abs(Math.round(differenza)).toLocaleString("it-IT", { useGrouping: "always" });
  return differenza === 0 ? "uguale" : differenza > 0 ? `${n} in più` : `${n} in meno`;
}
