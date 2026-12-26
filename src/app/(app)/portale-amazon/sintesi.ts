/**
 * Le frasi in testa a Dati Amazon (ordine del sito, P64): il giro di oggi è fatto? cosa resta da fare? Regole pure, niente
 * database: provate in tests/portale-sync/sintesiPagina.test.ts.
 */
import { FONTI_GIRO } from "@/lib/portale-sync/giro";
import { periodiDisponibili } from "@/lib/portale-sync/pianificatore";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { settimaneDaLeggere, type ModoHarmony, type SettimanaNelSito } from "@/domain/harmonyGiro";

type GiroOggi = { fattoAlle: string | null; nonFinitoAlle: string | null; orario: string };
/**
 * La risposta sotto «Il giro del portale di oggi è fatto?». `fattoAlle` = ora dell'ultimo giro finito bene oggi (`giroDiOggi`);
 * `nonFinitoAlle` = ora di un giro cominciato oggi che non risulta finito (fermato, o ancora in corso).
 */
export function rispostaGiro(g: GiroOggi): string {
  if (g.fattoAlle) return `Sì, è fatto: alle ${g.fattoAlle}.`;
  if (g.nonFinitoAlle) return `No, non è finito: quello delle ${g.nonFinitoAlle} si è fermato, o è ancora in corso. Se si è fermato rifallo: riparte da dove era arrivato.`;
  return `No, è ancora da fare: dalle ${g.orario}, pochi minuti.`;
}

/** La stessa cosa in una riga, sotto il titolo della pagina: lì la domanda non c'è. */
export function rigaGiro(g: GiroOggi): string {
  if (g.fattoAlle) return `Giro del portale di oggi: fatto alle ${g.fattoAlle}.`;
  if (g.nonFinitoAlle) return `Il giro del portale di oggi non è finito: quello delle ${g.nonFinitoAlle} si è fermato, o è ancora in corso.`;
  return `I numeri li porta il giro del portale, che legge i dati di Amazon. Quello di oggi è ancora da fare, dalle ${g.orario}.`;
}

/** Il numero grande delle rotte, in parole: «2,3% in meno del previsto». null = niente di previsto con cui confrontare. */
export function quantoDalPrevisto(pct: number | null): string {
  if (pct === null) return "—";
  const x = Math.round(Math.abs(pct) * 10) / 10;
  return x === 0 ? "Come previsto" : `${x.toLocaleString("it-IT", { useGrouping: "always" })}% in ${pct > 0 ? "più" : "meno"} del previsto`;
}

/** I passi stanno chiusi solo per chi li conosce già: oggi il giro è fatto e il suo ultimo giro era con il preferito aggiornato. */
export const passiChiusi = (fatto: boolean, versioneMia: number | null, versioneCompleta: number): boolean =>
  fatto && versioneMia !== null && versioneMia >= versioneCompleta;

/**
 * La versione del preferito di chi guarda, dai suoi ultimi giri (il più recente prima): si sa solo a giro chiuso, quindi un giro
 * interrotto chiudendo la scheda (o ancora in corso) non dice niente e si guarda quello prima. I giri chiusi che non la dicono sono
 * di prima del 16/12: versione 2. null = nessun giro chiuso, non si sa.
 */
export function versionePreferito(avvisi: unknown[]): number | null {
  const chiusi = avvisi.filter((a): a is { versionePreferito?: number | null } => !!a && typeof a === "object" && "errori" in a);
  const detta = chiusi.find((a) => typeof a.versionePreferito === "number")?.versionePreferito;
  return detta ?? (chiusi.length ? 2 : null);
}

/**
 * Gli ultimi giri (il più recente prima). `giro` = l'ultimo giro di ogni giorno; il recupero su file non si chiude finché il file
 * non viene caricato, quindi un recupero aperto non è un giro «non finito» e non si mostra: `daMostrare` lo conta solo da chiuso.
 */
export function ultimiGiri<T extends { nomeFile: string; completato: boolean }>(giri: T[]): { giro: T | null; daMostrare: T | null } {
  const diOgniGiorno = (g: T) => g.nomeFile.startsWith("Giro portale");
  return { giro: giri.find(diOgniGiorno) ?? null, daMostrare: giri.find((g) => diOgniGiorno(g) || g.completato) ?? null };
}

/** `esito`: «errore» = mai letta bene; «ok» o «vuoto» con un errore annotato = letta bene prima, ma la rilettura è fallita. */
export type LetturaFallita = { fonte: string; stazione: string; periodo: string; esito: string };

/** Cosa serve per sapere quali settimane di Harmony chiede il prossimo giro: gli stessi dati del suo piano (`pianoHarmony`). */
export type StatoHarmony = { modo: ModoHarmony; nelSito: SettimanaNelSito[]; fatturatoFinoAl: Record<string, string> };

/**
 * Delle letture non riuscite, quelle che il prossimo giro riprova davvero. Le altre restano nel registro ma non sono più da fare:
 * le rotte di «oggi» di un giorno passato, un dato che il portale non tiene più o che il giro non scarica più, un giorno già letto
 * bene che il giro non rilegge più, i PDF di un giro prima dell'ultimo (il giro dopo li ha già richiesti). Per Harmony decide la
 * stessa regola del giro (`settimaneDaLeggere`), con l'ultimo giorno fatturato di ogni station.
 */
export function daRiprovare<T extends LetturaFallita>(letture: T[], x: { oggi: string; ultimoGiro: string | null; harmony: StatoHarmony }): T[] {
  const periodi = new Map(FONTI_GIRO.map((f) => { const p = periodiDisponibili(f, x.oggi); return [f.id, { tutti: new Set(p), riletti: new Set(f.rilettura > 0 ? p.slice(-f.rilettura) : []) }]; }));
  const fonteHarmony = x.harmony.modo === "attivo" ? "harmony" : x.harmony.modo === "prova" ? "harmony_prova" : null;
  const station = [...new Set(letture.filter((e) => e.fonte === fonteHarmony).map((e) => e.stazione))];
  const fatturato = Object.fromEntries(station.map((s) => [s, x.harmony.fatturatoFinoAl[s] ?? x.harmony.fatturatoFinoAl[dsAmazon(s)] ?? null]));
  const settimane = new Set(settimaneDaLeggere(x.oggi, station, x.harmony.nelSito, x.harmony.modo, fatturato, Infinity).letture.map((l) => `${l.stazione}|${l.domenica}`));
  return letture.filter((e) => {
    if (e.fonte === "rotte_oggi") return e.periodo === x.oggi;
    if (e.fonte === "fatture") return !x.ultimoGiro || e.periodo >= x.ultimoGiro;
    if (e.fonte === "harmony" || e.fonte === "harmony_prova") return e.fonte === fonteHarmony && settimane.has(`${e.stazione}|${e.periodo}`);
    const p = periodi.get(e.fonte);
    return (e.esito === "errore" ? p?.tutti : p?.riletti)?.has(e.periodo) ?? false;
  });
}

const quante = (n: number, una: string, tante: string) => `${n.toLocaleString("it-IT", { useGrouping: "always" })} ${n === 1 ? una : tante}`;

/** Cosa resta dopo il giro. `fatture` null = non si è riusciti a leggerle; assente = chi guarda non è chi le prende. */
export type Resta = { fatture?: number | null; letture: number; inScadenza: number };
export type VoceResta = { chiave: "fatture" | "ignoto" | "letture" | "scadenze"; testo: string };

/** Una voce per cosa ancora da fare; elenco vuoto = non resta niente. Un numero che non si è riusciti a leggere non è uno zero. */
export function vociResta(r: Resta): VoceResta[] {
  return [
    ...(r.fatture ? [{ chiave: "fatture" as const, testo: `${quante(r.fatture, "fattura nuova da prendere", "fatture nuove da prendere")} in Fatture → Importa` }] : []),
    ...(r.fatture === null ? [{ chiave: "ignoto" as const, testo: "non riesco a leggere se ci sono fatture nuove, ricarica la pagina" }] : []),
    ...(r.letture ? [{ chiave: "letture" as const, testo: `${quante(r.letture, "lettura non riuscita: la rifà", "letture non riuscite: le rifà")} il prossimo giro` }] : []),
    ...(r.inScadenza ? [{ chiave: "scadenze" as const, testo: `${quante(r.inScadenza, "dato che Amazon sta per cancellare e che il sito non ha", "dati che Amazon sta per cancellare e che il sito non ha")}: serve un altro giro` }] : []),
  ];
}

/**
 * Il riassunto di «Cosa c'è nel sito»: fino a che giorno arrivano i dati che contano. Per le fatture il giorno è quello delle rotte
 * fatturate (`fatturatoFinoAl`), non il periodo dell'ultima fattura: quella può essere un incentivo o un parcheggio del mese prima.
 */
export function riassuntoDati(d: { pacchi: string; rotte: string; fatturate: string }): string {
  return `Pacchi fino al ${d.pacchi}, rotte fino al ${d.rotte}, rotte in fattura fino al ${d.fatturate}`;
}

/** L'ultimo giorno con le rotte in fattura in almeno una station; null = nessuna fattura letta. */
export const ultimoFatturato = (finoAl: Record<string, string>): string | null => Object.values(finoAl).sort().at(-1) ?? null;

/** Il riassunto di «Dati che Amazon sta per cancellare». `errori` = tutte quelle nell'elenco, `riprova` = quelle ancora da fare. */
export function riassuntoScadenze(inScadenza: number, errori: number, riprova: number): string {
  const a = inScadenza ? quante(inScadenza, "dato in scadenza", "dati in scadenza") : "Nessun dato in scadenza";
  const b = !errori ? "letture tutte riuscite" : `${quante(errori, "lettura non riuscita", "letture non riuscite")}, ${riprova ? `${riprova.toLocaleString("it-IT", { useGrouping: "always" })} da rifare` : "nessuna da rifare"}`;
  return `${a} · ${b}`;
}
