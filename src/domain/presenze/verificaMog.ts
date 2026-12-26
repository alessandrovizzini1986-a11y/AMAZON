/**
 * MOG dentro la Verifica tracking, per ufficio e operations (titolare 22/12/2026: «nel controllo tracking STD ci segnali
 * se non è stata raggiunta la quota MOG e quante ore mancherebbero? … Sì, portale nella Verifica tracking»).
 * Il conto è quello di sempre (`controlloMog` in src/domain/mog/mog.ts, regole di Adecco): qui si trasforma in righe
 * della Verifica, una per persona e mese, con stato e nota come le altre. Tre casi:
 *  - mese chiuso e computo sotto il monte ore → «mancano N ore», con i giorni vuoti dove scriverle;
 *  - mese aperto e proiezione sotto il monte ore di oltre 4 ore → «a fine mese mancherebbero N ore»;
 *  - contratto attivo nel file di Adecco e nessuna riga nel tracking → va inserito o va detto se è cessato.
 * Dal 22/12/2026 (risposte del titolare): le ore di «Accordo» non entrano nel conto (Adecco non le vede; la riga lo dice
 * quando ce ne sono) e la malattia si conta evento per evento.
 * Chi non è nel file MOG di Adecco non ha una riga: il conto non si può fare (si dice quanti sono).
 * Niente euro nelle righe: il costo dell'integrazione resta nel blocco MOG dell'ufficio.
 */
import type { EsitoMog } from "@/domain/mog/mog";
import type { Richiesta } from "./verifica";
import type { Station } from "./regole";

export const TIPO_MOG = "MOG";
const h = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" });
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const giornoMese = (d: string) => String(Number(d.slice(8)));
const elenco = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const ultimoDelMese = (mese: string) => { const [a, m] = mese.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
/** La persona nella chiave: il codice fiscale, o il nome se manca (maiuscolo, senza spazi doppi). */
/** Le ore di «Accordo» le paga l'azienda e Adecco non le vede: chi corregge il file deve sapere che nel conto non ci sono. */
const accordo = (e: EsitoMog) => (e.oreAccordo > 0 ? ` Le ${h(e.oreAccordo)} ore di «Accordo» non sono nel conto: Adecco non le vede.` : "");
const chi = (e: EsitoMog) => e.cf || e.nome.toUpperCase().replace(/\s+/g, " ").trim();

/** Le righe della Verifica dagli esiti MOG di una station. `finoA` = fino a che giorno è stata fatta la verifica. */
export function richiesteMog(esiti: readonly EsitoMog[], x: { mese: string; finoA: string }): Richiesta[] {
  const chiuso = x.finoA >= ultimoDelMese(x.mese);
  const periodo = x.mese.split("-").reverse().join("/");
  const out: Richiesta[] = [];
  for (const e of esiti) {
    if (e.oreMog === null) continue;
    const base = { chiave: `${x.mese}|${e.station}|STD|${chi(e)}|${TIPO_MOG}|${x.mese}`, mese: x.mese, station: e.station as Station, pop: "STD", driver: e.nome, tipo: TIPO_MOG as Richiesta["tipo"], rif: `${x.mese}-01`, periodo };
    if (e.stato === "ZERO ORE") {
      out.push({ ...base,
        testo: `ha un contratto attivo nel file di Adecco${e.dataFine ? ` (fino al ${ddmm(e.dataFine)})` : ""}, con un monte ore (MOG) del mese di ${h(e.oreMog)} ore, ma nel tracking non c'è nessuna riga. Va inserito con le sue ore o le sue assenze, oppure va detto se è cessato: così com'è Adecco addebita tutto il monte ore.`,
        breve: `contratto attivo (MOG ${h(e.oreMog)} h) ma non è nel tracking` });
    } else if (e.stato === "SOTTO MOG" && e.oreMancanti > 0) {
      const vuoti = e.giorniVuoti.map(giornoMese);
      out.push({ ...base,
        testo: `nel mese ha ${h(e.computo)} ore contro un monte ore (MOG) di ${h(e.oreMog)}: mancano ${h(e.oreMancanti)} ore. ${vuoti.length ? `Giorni senza niente scritto: ${elenco(vuoti)}.` : "Non ci sono giorni vuoti da lunedì a sabato: controlla le ore scritte."} Prima di mandare il tracking vanno scritte come ferie o assenza non giustificata.${accordo(e)}`,
        breve: `sotto il monte ore: mancano ${h(e.oreMancanti)} h (${h(e.computo)} su ${h(e.oreMog)})` });
    } else if (e.stato === "A RISCHIO" && e.oreMancanti > 0) {
      out.push({ ...base,
        testo: `al ${ddmm(x.finoA)} ha ${h(e.computo)} ore; con il ritmo di adesso a fine mese arriverebbe a ${h(e.proiezione ?? e.computo)}, contro un monte ore (MOG) di ${h(e.oreMog)}: mancherebbero ${h(e.oreMancanti)} ore. Servono rotte finché il mese è aperto, oppure ferie o assenze da scrivere entro fine mese.${accordo(e)}`,
        breve: `a rischio: a fine mese mancherebbero ${h(e.oreMancanti)} h al monte ore (${h(e.oreMog)})` });
    }
  }
  return out;
}

export type SintesiMog = {
  /** le station per cui il conto è stato fatto (c'è il tracking dei somministrati e il file MOG) */
  stations: string[];
  /** data del file MOG di Adecco usato, o null se non ce n'è uno */
  versione: string | null;
  chiuso: boolean;
  sotto: number; aRischio: number; zeroOre: number; ore: number;
  /** somministrati del tracking che non sono nel file MOG: per loro il conto non si può fare */
  nonInFile: number;
};
export function sintesiMog(esiti: readonly EsitoMog[], x: { mese: string; finoA: string; stations: string[]; versione: string | null }): SintesiMog {
  const n = (s: EsitoMog["stato"]) => esiti.filter((e) => e.stato === s).length;
  return { stations: x.stations, versione: x.versione, chiuso: x.finoA >= ultimoDelMese(x.mese), sotto: n("SOTTO MOG"), aRischio: n("A RISCHIO"), zeroOre: n("ZERO ORE"),
    ore: Math.round(esiti.filter((e) => e.stato === "SOTTO MOG" || e.stato === "A RISCHIO").reduce((t, e) => t + e.oreMancanti, 0) * 10) / 10, nonInFile: n("NON IN FILE MOG") };
}

/** La frase sotto l'esito della verifica. Senza il file MOG, o senza tracking dei somministrati, lo dice. */
export function fraseMog(s: SintesiMog | null): string {
  if (!s) return "";
  if (!s.versione) return "Monte ore (MOG): il file MOG di Adecco non è caricato, quindi il conto non si può fare.";
  if (!s.stations.length) return "Monte ore (MOG): manca il tracking dei somministrati, quindi il conto non si può fare.";
  const sotto = s.chiuso ? s.sotto : s.aRischio;
  const pezzi = [
    sotto ? (s.chiuso ? `${sotto === 1 ? "un somministrato è" : `${sotto} somministrati sono`} sotto il monte ore: ${s.ore === 1 ? "manca un'ora" : `mancano ${h(s.ore)} ore`} in tutto` : `${sotto === 1 ? "un somministrato rischia" : `${sotto} somministrati rischiano`} di chiudere il mese sotto il monte ore: mancherebbero ${h(s.ore)} ore in tutto`) : (s.chiuso ? "nessuno è sotto il monte ore" : "per ora nessuno rischia di chiudere sotto il monte ore"),
    s.zeroOre ? `${s.zeroOre === 1 ? "uno ha" : `${s.zeroOre} hanno`} un contratto attivo ma non ${s.zeroOre === 1 ? "è" : "sono"} nel tracking` : "",
  ].filter(Boolean);
  const fuori = s.nonInFile ? ` Per ${s.nonInFile === 1 ? "una persona" : `${s.nonInFile} persone`} il conto non si può fare: non ${s.nonInFile === 1 ? "è" : "sono"} nel file MOG di Adecco.` : "";
  return `Monte ore (MOG): ${pezzi.join("; ")}.${fuori}`;
}

/**
 * Una riga MOG già salvata non deve «sparire da sola» se in quella station il conto non è stato fatto (file MOG non
 * leggibile, tracking dei somministrati mancante): le righe MOG delle station non contate restano fuori dalla fusione.
 */
export function salvateSenzaMog<T extends { chiave: string }>(salvate: readonly T[], stationsContate: ReadonlySet<string>): T[] {
  return salvate.filter((x) => (x.chiave.split("|")[4] ?? "") !== TIPO_MOG || stationsContate.has(x.chiave.split("|")[1] ?? ""));
}
