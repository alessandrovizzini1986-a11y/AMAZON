import { STATIONS_COSTI } from "@/domain/costi/festivi";
import { etichettaMese, meseSpostato } from "@/lib/mesi";

/** Le frasi in testa a «Costo del personale Amazon» e a «Costi a fine mese»: solo numeri che le pagine hanno già, nessun conto nuovo. */
export type GruppoCosto = "STD" | "SIC";
/** Un mese della tabella: stima salvata e costo vero di ogni gruppo (null = non c'è), fatturato Amazon dello stesso mese. */
export type RigaStima = { mese: string; STD: DatiGruppo; SIC: DatiGruppo; fatturato: number | null };
/** `mancano`: le station Amazon che nella stima salvata non ci sono (il costo vero le comprende tutte); vuoto se la pagina è di una station sola. */
type DatiGruppo = { stima: number | null; vero: number | null; mancano?: string[] };
/** Letture non riuscite di un gruppo: un dato non letto non è un dato che non c'è. */
export type NonLetto = { stima?: boolean; vero?: boolean };

const RIPROVA = "Ricarica la pagina tra poco.";
/** Il documento del costo vero, come si chiama nella frase. */
const VERO: Record<GruppoCosto, string> = { STD: "le fatture dell'agenzia", SIC: "la paga dei dipendenti" };
/** Cosa la pagina non è riuscita a leggere, in una frase; null se ha letto tutto. */
export function fraseNonLetti(x: Record<GruppoCosto, NonLetto>): string | null {
  const l = [x.STD.stima ? "le stime dei somministrati" : "", x.STD.vero ? VERO.STD : "", x.SIC.stima ? "le stime dei dipendenti" : "", x.SIC.vero ? VERO.SIC : ""].filter(Boolean);
  return l.length ? `Non riesco a leggere ${l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0]}, per questo qui quei numeri mancano. ${RIPROVA}` : null;
}

const eur = (v: number) => `${Math.round(v).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
export const nomeMese = (m: string) => etichettaMese(m).toLowerCase();
/** Il nome del mese dopo: «novembre», con l'anno solo se cambia. */
const nomeDopo = (m: string) => { const d = meseSpostato(m, 1); return d.slice(0, 4) === m.slice(0, 4) ? nomeMese(d).split(" ")[0] : nomeMese(d); };

/** Scarto della stima in % del costo vero, scritto con il segno: «+1,2 %». «—» se manca uno dei due. */
export function scartoScritto(stima: number | null, vero: number | null): string {
  return stima && vero ? `${(((stima - vero) / vero) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "exceptZero", useGrouping: "always" })} %` : "—";
}

/** Stima e costo vero così lontani (oltre il 100%) che la percentuale non dice più di quanto si è sbagliato: uno dei due dati è da controllare. */
export const troppoLontani = (stima: number | null, vero: number | null) => !!stima && !!vero && Math.abs((stima - vero) / vero) > 1;

/** L'ultimo mese di cui si conosce il costo vero del gruppo (i due gruppi possono averlo diverso). */
export const ultimoVero = (righe: RigaStima[], g: GruppoCosto): RigaStima | null =>
  righe.filter((r) => r[g].vero).reduce<RigaStima | null>((a, r) => (!a || r.mese > a.mese ? r : a), null);

/** Di quanto abbiamo sbagliato la stima, detto a parole, con il mese e (se è scelta) la station. */
export function fraseStima(righe: RigaStima[], g: GruppoCosto, ds = "", nonLetto: NonLetto = {}): string {
  const chi = `${g === "STD" ? "Somministrati" : "Dipendenti"}${ds ? ` di ${ds}` : ""}`, r = ultimoVero(righe, g);
  if (nonLetto.vero) return `${chi}: non riesco a leggere ${VERO[g]}, quindi non so di quanto avevamo sbagliato. ${RIPROVA}`;
  if (!r) return `${chi}: non trovo ancora un costo vero da confrontare con la stima.`;
  const { stima, vero, mancano = [] } = r[g];
  const testa = `${chi}, ${nomeMese(r.mese)}: `, paga = `il costo vero è la paga del 27 ${nomeDopo(r.mese)}`;
  if (!stima) return `${testa}${g === "STD" ? `la fattura dell'agenzia è ${eur(vero!)}` : `${paga}, ${eur(vero!)}`}. ${nonLetto.stima ? `Non riesco a leggere la stima di quel mese. ${RIPROVA}` : "Non trovo la stima di quel mese, quindi non so di quanto avevamo sbagliato."}`;
  const pct = ((stima - vero!) / vero!) * 100, tondo = Math.round(pct * 10) / 10;
  const esito = troppoLontani(stima, vero) ? "sono molto lontani, uno dei due è da controllare" : tondo === 0 ? "la stima era giusta" : `la stima era troppo ${tondo > 0 ? "alta" : "bassa"} (${scartoScritto(stima, vero)})`, fine = `${esito}${mancano.length ? `, ma in quella stima ${mancano.length === 1 ? "mancava" : "mancavano"} ${mancano.join(", ")}` : ""}.`;
  return g === "STD" ? `${testa}avevamo stimato ${eur(stima)}, la fattura dell'agenzia è ${eur(vero!)}: ${fine}` : `${testa}${paga}. Avevamo stimato ${eur(stima)}, è stata ${eur(vero!)}: ${fine}`;
}

/** Totale di un gruppo sui soli mesi che hanno stima e costo vero; il fatturato solo se c'è per tutti quei mesi. */
export function totaleConfrontabile(righe: RigaStima[], g: GruppoCosto): { mesi: number; stima: number; vero: number; fatturato: number | null } | null {
  const l = righe.filter((r) => r[g].stima && r[g].vero);
  if (!l.length) return null;
  const s = (f: (r: RigaStima) => number) => l.reduce((a, r) => a + f(r), 0);
  return { mesi: l.length, stima: s((r) => r[g].stima!), vero: s((r) => r[g].vero!), fatturato: l.every((r) => r.fatturato) ? s((r) => r.fatturato!) : null };
}

/** Totale di una colonna della stima salvata e le station che mancano. Null = quel gruppo non è salvato; undefined = lettura non riuscita, non si sa. */
export type ColonnaSalvata = { totale: number; mancano: string[] };
export function colonnaSalvata(perStation: Map<string, number>): ColonnaSalvata | null {
  return perStation.size ? { totale: [...perStation.values()].reduce((a, v) => a + v, 0), mancano: STATIONS_COSTI.filter((s) => !perStation.has(s)) } : null;
}
export const senzaStation = (mancano: string[]) => (mancano.length ? `senza ${mancano.join(", ")}` : "");

/**
 * Quanto fa la stima già salvata del mese. Mai un totale unico: i somministrati sono il lavoro del mese, i dipendenti la busta
 * del 27 (con le stime salvate prima della regola nuova, la busta del mese dopo).
 */
export function fraseSalvata(mese: string, std: ColonnaSalvata | null | undefined, sic: ColonnaSalvata | null | undefined, sicNuova: boolean): string {
  const nome = nomeMese(mese), importo = (c: ColonnaSalvata) => `${eur(c.totale)}${c.mancano.length ? ` (${senzaStation(c.mancano)})` : ""}`;
  if (std === undefined && sic === undefined) return `Non riesco a leggere le stime salvate di ${nome}. ${RIPROVA}`;
  if (std === null && sic === null) return `Per ${nome} non trovo una stima salvata.`;
  const senza = (x: null | undefined) => (x === null ? `per ${nome} non trovo una stima salvata.` : `non riesco a leggere la stima di ${nome}. ${RIPROVA}`);
  const a = std ? `Somministrati di ${nome}: ${importo(std)}.` : `Somministrati: ${senza(std)}`;
  const b = sic ? `Busta dei dipendenti pagata il 27 ${sicNuova ? nome.split(" ")[0] : nomeDopo(mese)}: ${importo(sic)}${sicNuova ? "" : " (stima salvata con la regola vecchia)"}.` : `Dipendenti: ${senza(sic)}`;
  return `${a} ${b}`;
}
