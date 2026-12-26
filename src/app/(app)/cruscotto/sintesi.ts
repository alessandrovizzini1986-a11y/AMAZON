import { aMese, etichettaMese } from "@/lib/mesi";
import { ASPETTA_FATTURE } from "@/domain/conto/perRotta";
import type { MeseFuori, NonAttribuitoMese, RigaCruscotto, SettimanaRottaMax } from "@/domain/cruscotto";
import { nonLettiInParole, type IdDominio, type StatoCella } from "@/domain/completezza";
import type { Novita } from "@/lib/novita";

/**
 * «Cosa è cambiato» senza le notti che il riquadro «Furgoni a casa di un lavoratore», subito sopra, elenca già (stesso giorno
 * e stessa targa). Restano le notti degli altri giorni e quelle giustificate o confermate. Se il riquadro non si è letto,
 * `mostrate` è vuoto e non si toglie niente. Si filtra prima di tagliare l'elenco e di contare le altre.
 */
export function senzaNottiGiaMostrate(novita: Novita[], mostrate: { giorno: string; targa: string }[]): Novita[] {
  const gia = new Set(mostrate.map((n) => `${n.giorno}|${n.targa}`));
  return novita.filter((n) => !n.targa || !gia.has(`${n.giorno}|${n.targa}`));
}

/**
 * Le sezioni che ripetono i numeri in testa e la riga «Totale» delle station stanno chiuse (titolare 24/12/2026): la riga
 * chiusa dice i loro numeri. Quello che era giallo o rosso dentro la sezione si legge da fuori, in `avviso`. Nessun conto
 * nuovo: un numero che manca è «—», mai zero.
 */
export type Riassunto = { testo: string; avviso?: string; tono?: "warn" | "danger" };

const cifre = (x: number, d = 0) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as Intl.NumberFormatOptions);
const n = (x: number | null | undefined) => (x == null ? "—" : cifre(x));
const euro = (x: number | null | undefined, d = 0) => (x == null ? "—" : `${cifre(x, d)} €`);
const perc = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${cifre(Math.abs(x), 1)}%`;
const elenco = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}` : xs[0] ?? "");
const mese = (m: string) => etichettaMese(m).toLowerCase();
const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Da qui in giù le rotte della settimana contro le previste sono in giallo. */
export const SOTTO_FORECAST_PCT = -5;
export const sottoForecast = (pct: number | null | undefined) => pct != null && pct <= SOTTO_FORECAST_PCT;

/** `senza` = le station di cui non c'è ancora nessuna rotta: finché ce ne sono la percentuale non si dice e la riga non si colora. */
export function riassuntoRotte(x: { rotte: number; forecast: number; differenzaPct: number | null }, senza: readonly string[] = []): Riassunto {
  if (senza.length) return { testo: `Per ora ${n(x.rotte)} fatte, ${n(x.forecast)} previste negli stessi giorni. Mancano le rotte di ${elenco([...senza])}.` };
  const testo = `${n(x.rotte)} rotte fatte, ${n(x.forecast)} previste negli stessi giorni, tutti i tipi insieme`;
  return sottoForecast(x.differenzaPct)
    ? { avviso: `${cifre(Math.abs(x.differenzaPct!), 1)}% in meno del previsto.`, tono: "warn", testo: `${testo}.` }
    : { testo: `${testo}${x.differenzaPct === null ? "" : `: ${perc(x.differenzaPct)}`}.` };
}

/** Quando cade la rotta massima: le station insieme possono avere il giorno più pieno in settimane diverse. */
export const quandoMassima = (m: { week: number | null; parziale: boolean }): string => `${m.week === null ? "ogni station nel suo giorno più pieno" : `sett. ${m.week}`}${m.parziale ? " (mancano le Next)" : ""}`;

export function riassuntoCapacita(t: Pick<RigaCruscotto, "flotta" | "rottaMax" | "sic" | "std">): Riassunto {
  const max = t.rottaMax ? `nel giorno più pieno ne servono ${n(t.rottaMax.valore)} (${quandoMassima({ ...t.rottaMax, parziale: false })}${t.rottaMax.parziale ? ", ma mancano le Next" : ""})` : "quanti ne servono non lo so";
  return { testo: `${n(t.flotta.totale)} furgoni, ${max}, ${n(t.sic)} dipendenti e ${n(t.std)} somministrati.` };
}

/**
 * `righe` sono le station, senza la riga Totale. Si giudica station per station e settimana per settimana: «bastano» si dice
 * solo dove ci sono i furgoni e il forecast con le next. Una settimana parziale ha solo le same day: la sua rotta massima è
 * più bassa di quella vera, quindi un «bastano» lì non vale; se invece supera già i furgoni, è vero lo stesso.
 */
export function riassuntoRottaMassima(righe: Pick<RigaCruscotto, "ds" | "flotta">[], settimane: Pick<SettimanaRottaMax, "week" | "perDs">[], forecastNonLetto = false): Riassunto {
  if (!settimane.length) return { testo: forecastNonLetto ? "Non riesco a leggere le rotte previste adesso." : "Mancano le rotte previste di queste settimane." };
  const senzaFurgoni = righe.filter((r) => r.flotta.totale === null).map((r) => r.ds);
  const station = righe.filter((r) => r.flotta.totale !== null).map((r) => ({
    ds: r.ds,
    esiti: settimane.map((w) => { const v = w.perDs[r.ds]; return v && v.valore > r.flotta.totale! ? "corta" : !v || v.parziale ? "nonSo" : "basta"; }),
  }));
  const week = (i: number) => String(settimane[i].week), indici = settimane.map((_, i) => i);
  const inSettimane = (xs: number[]) => `${xs.length === 1 ? "settimana" : "settimane"} ${elenco(xs.map(week))}`;
  const quali = (e: string, dove: number[]) => station.map((s) => ({ ds: s.ds, xs: dove.filter((i) => s.esiti[i] === e) })).filter((s) => s.xs.length);

  // settimane che non si possono giudicare per nessuna station: si dicono una volta sola, non station per station
  const buie = indici.filter((i) => station.every((s) => s.esiti[i] === "nonSo")), chiare = indici.filter((i) => !buie.includes(i));
  if (!station.length) return { testo: "Non so dire se i furgoni bastano: manca il numero dei furgoni." };
  if (!chiare.length) return { testo: "Non so dire se i furgoni bastano: mancano le Next previste." };
  const corte = quali("corta", chiare), dubbie = quali("nonSo", chiare);
  const nonSo = [
    ...(buie.length ? [`${buie.length === 1 ? "Della" : "Delle"} ${inSettimane(buie)} non so dirlo: mancano le Next previste.`] : []),
    ...(dubbie.length ? [`Di ${elenco(dubbie.map((s) => (s.xs.length === chiare.length ? s.ds : `${s.ds} (${inSettimane(s.xs)})`)))} non so dirlo: mancano le Next previste.`] : []),
    ...(senzaFurgoni.length ? [`Di ${elenco(senzaFurgoni)} non so dirlo: manca il numero dei furgoni.`] : []),
  ].join(" ");
  if (corte.length) return { avviso: `I furgoni non bastano a ${elenco(corte.map((s) => `${s.ds} (${inSettimane(s.xs)})`))}.`, tono: "danger", testo: nonSo };
  const quando = chiare.length === 1 ? `nella ${inSettimane(chiare)}` : `nelle ${inSettimane(chiare)}`;
  return { testo: `${dubbie.length || senzaFurgoni.length ? "Dove posso dirlo" : "In ogni station"} i furgoni bastano ${quando}.${nonSo ? ` ${nonSo}` : ""}` };
}

/** `variazione` = mese in corso sugli stessi giorni del mese prima; `controForecast` = rotte del mese contro il forecast. */
export function riassuntoFatturato(x: { mesePrec: string | null; meseCorr: string | null; fattPrec: number | null; fattCorr: number | null; variazione: number | null; controForecast: number | null; nonLette?: boolean }): Riassunto {
  if (x.nonLette) return { testo: "Non riesco a leggere le fatture adesso." };
  if (!x.mesePrec && !x.meseCorr) return { testo: "Nessuna fattura caricata." };
  const pezzi = [
    ...(x.meseCorr ? [`${mese(x.meseCorr)}: ${euro(x.fattCorr)} finora${x.variazione !== null && x.mesePrec ? ` (${perc(x.variazione)} su ${mese(x.mesePrec)}, stessi giorni)` : ""}`] : []),
    ...(x.mesePrec ? [`${mese(x.mesePrec)}: ${euro(x.fattPrec)}`] : []),
  ];
  return { testo: `${maiuscola(pezzi.join(", "))}.${x.meseCorr && x.controForecast !== null ? ` Rotte di ${mese(x.meseCorr)} contro le previste: ${perc(x.controForecast)}.` : ""}` };
}

/** Un mese a cui non manca niente: è fatturato tutto e aspetta solo la prima fattura del mese dopo. */
const aspettaSolo = (m: MeseFuori) => m.mancanti.length > 0 && m.mancanti.every((x) => x === ASPETTA_FATTURE);
/** I mesi fuori dalla media a cui manca davvero un dato: solo questi accendono l'avviso. */
export const mesiCheMancano = (fuori: MeseFuori[]) => fuori.filter((m) => !aspettaSolo(m));

/**
 * I mesi con le fatture complete che restano fuori dalla media del personale e dei furgoni, e cosa manca (senza ripetere la
 * station: «DER1: pedaggi», «DVN1: pedaggi» → pedaggi). null = nessuno.
 */
export function fraseMesiFuori(tutti: MeseFuori[]): string | null {
  const fuori = mesiCheMancano(tutti);
  if (!fuori.length) return null;
  const cosa = (m: MeseFuori) => { const v = [...new Set(m.mancanti.filter((x) => x !== ASPETTA_FATTURE).map((x) => x.replace(/^[^:]+: /, "")))]; return `${mese(m.mese).split(" ")[0]}${v.length ? ` (manca: ${v.join(", ")})` : ""}`; };
  return `${fuori.length === 1 ? "Un mese resta" : `${fuori.length} mesi restano`} fuori dalla media di personale e furgoni, perché manca qualcosa: ${elenco(fuori.map(cosa))}.`;
}

/** Il mese fatturato fino all'ultimo giorno che entra nella media con la prima fattura del mese dopo: non manca niente. null = nessuno. */
export function fraseMesiInAttesa(tutti: MeseFuori[]): string | null {
  const mm = tutti.filter(aspettaSolo).map((m) => maiuscola(mese(m.mese).split(" ")[0]));
  return mm.length ? `${elenco(mm)}: le fatture ci sono tutte, ma nella media di personale e furgoni ${mm.length === 1 ? "entra" : "entrano"} con la prima fattura del mese dopo, come in «Quanto costa una rotta».` : null;
}

/**
 * I costi che la contabilità scrive senza una station, nei mesi della media: restano scritti, con il loro segno, e non entrano
 * nel costo per rotta (titolare 15/12/2026: visibili, mai assegnati). null = non ce ne sono.
 */
export function fraseNonAttribuito(righe: NonAttribuitoMese[]): string | null {
  const di = (voce: NonAttribuitoMese["voce"]) => {
    const xs = righe.filter((r) => r.voce === voce);
    if (!xs.length) return [];
    const quali = xs.length === 1 ? mese(xs[0].mese).split(" ")[0] : xs.map((x) => `${mese(x.mese).split(" ")[0]} ${euro(x.importo)}`).join(", ");
    return [`${voce} ${euro(xs.reduce((t, x) => t + x.importo, 0))} (${quali})`];
  };
  const pezzi = [...di("personale"), ...di("furgoni")];
  return pezzi.length ? `Costi senza una station, fuori dal costo per rotta: ${pezzi.join("; ")}. Con il segno meno abbassano la spesa.` : null;
}

export function riassuntoCosti(t: Pick<RigaCruscotto, "mezziRotta" | "carbLordo" | "carbNetto" | "persTotRotta">, mesiFuori = 0): Riassunto {
  const netto = t.carbNetto === null ? "" : t.carbNetto > 0 ? `, di cui ${euro(t.carbNetto, 2)} a tuo carico` : ", coperto dal rimborso di Amazon";
  return {
    ...(mesiFuori ? { avviso: `${mesiFuori === 1 ? "Un mese è" : `${mesiFuori} mesi sono`} fuori dalla media: manca un dato.`, tono: "warn" as const } : {}),
    testo: `Per rotta: personale ${euro(t.persTotRotta, 2)}; furgoni ${euro(t.mezziRotta, 2)}; carburante ${euro(t.carbLordo, 2)}${netto}.`,
  };
}

/** `fermiAl` = i dati del portale sono vecchi e arrivano solo a quel giorno (AAAA-MM-GG). */
export function riassuntoPacco(x: { mese: string; costo: number | null | undefined; ricavo: number | null | undefined; margine: number | null | undefined; fermiAl?: string | null }): Riassunto {
  const m = x.margine, perde = m != null && m < 0;
  const avvisi = [...(perde ? [`Ci rimettiamo ${euro(Math.abs(m), 3)} a pacco.`] : []), ...(x.fermiAl ? [`Dati del portale fermi al ${x.fermiAl.split("-").reverse().join("/")}.`] : [])];
  return {
    ...(avvisi.length ? { avviso: avvisi.join(" "), tono: perde ? "danger" as const : "warn" as const } : {}),
    testo: `${maiuscola(aMese(x.mese))} un pacco affidato costa ${euro(x.costo, 3)} e rende ${euro(x.ricavo, 3)}${perde ? "" : `: restano ${euro(m, 3)}`}.`,
  };
}

/**
 * La riga chiusa «Dati» sotto i numeri del Cruscotto. Quello che manca si dice per primo; «in regola» solo se si è letto tutto:
 * `nonLetti` null = il registro non si legge per niente, un elenco = i dati che adesso non si leggono. `frasi` = cosa non è
 * completo nei due mesi (`fraseMese`), solo dati di Amazon; `mesi` = quali sono, in parole («novembre e dicembre»).
 */
export function rigaDati(frasi: readonly { stato: StatoCella }[], nonLetti: readonly IdDominio[] | null, mesi: string): { testo: string; tono: "danger" | "warn" | "ok" } {
  if (!nonLetti) return { testo: "Dati: non riesco a leggere se manca qualcosa, ricarica la pagina", tono: "warn" };
  const boh = nonLettiInParole(nonLetti), coda = boh ? `; adesso non riesco a leggere ${boh}` : "";
  const mancano = frasi.filter((f) => f.stato === "mancante").length;
  if (mancano) return { testo: `${mancano === 1 ? "Manca un dato" : `Mancano ${mancano} dati`} di ${mesi} che ${mancano === 1 ? "doveva" : "dovevano"} già esserci${coda}`, tono: "danger" };
  if (frasi.length) return { testo: `Alcuni numeri di ${mesi} sono parziali o stimati${coda}`, tono: "warn" };
  return boh ? { testo: `Dati: non so dire se manca qualcosa, adesso non riesco a leggere ${boh}`, tono: "warn" } : { testo: `Dati di Amazon di ${mesi}: a posto`, tono: "ok" };
}
