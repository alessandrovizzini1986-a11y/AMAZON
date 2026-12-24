/**
 * Le frasi in testa a Dati Amazon (ordine del sito, P64): il giro di oggi è fatto? cosa resta da fare? Regole pure, niente
 * database: provate in tests/portale-sync/sintesiPagina.test.ts.
 */
import { FONTI_GIRO } from "@/lib/portale-sync/giro";
import { periodiDisponibili } from "@/lib/portale-sync/pianificatore";
import { domenicaDi } from "@/domain/harmony";
import { SETTIMANE_INDIETRO, type ModoHarmony } from "@/domain/harmonyGiro";

/**
 * «Sì, il giro di oggi è fatto: alle 14:32.» `fattoAlle` = ora dell'ultimo giro finito bene oggi (`giroDiOggi`);
 * `nonFinitoAlle` = ora di un giro cominciato oggi che non risulta finito (fermato, o ancora in corso).
 */
export function rispostaGiro(g: { fattoAlle: string | null; nonFinitoAlle: string | null; orario: string }): string {
  if (g.fattoAlle) return `Sì, il giro di oggi è fatto: alle ${g.fattoAlle}.`;
  if (g.nonFinitoAlle) return `No, il giro di oggi non è finito: quello delle ${g.nonFinitoAlle} si è fermato, o è ancora in corso. Se si è fermato rifallo: riparte da dove era arrivato.`;
  return `No, il giro di oggi è ancora da fare: si fa alle ${g.orario}, pochi minuti.`;
}

/** I passi stanno chiusi solo per chi li conosce già: oggi il giro è fatto e il suo ultimo giro era con il preferito aggiornato. */
export const passiChiusi = (fatto: boolean, versioneMia: number | null, versioneCompleta: number): boolean =>
  fatto && versioneMia !== null && versioneMia >= versioneCompleta;

export type LetturaFallita = { fonte: string; stazione: string; periodo: string };

/**
 * Delle letture in errore, quelle che il prossimo giro riprova davvero. Le altre restano nel registro ma non sono più da fare:
 * le rotte di «oggi» di un giorno passato, un dato che il portale non tiene più o che il giro non scarica più, una settimana di
 * Harmony già in fattura, i PDF di un giro prima dell'ultimo (il giro dopo li ha già richiesti).
 */
export function daRiprovare<T extends LetturaFallita>(errori: T[], x: { oggi: string; ultimoGiro: string | null; harmony: ModoHarmony; fatturatoFinoAl: string | null }): T[] {
  const primaDomenica = new Date(Date.parse(`${domenicaDi(x.oggi)}T12:00:00Z`) - 7 * SETTIMANE_INDIETRO * 864e5).toISOString().slice(0, 10);
  const sabato = (domenica: string) => new Date(Date.parse(`${domenica}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
  const disponibili = new Map(FONTI_GIRO.map((f) => [f.id, new Set(periodiDisponibili(f, x.oggi))]));
  return errori.filter((e) => {
    if (e.fonte === "rotte_oggi") return e.periodo === x.oggi;
    if (e.fonte === "fatture") return !x.ultimoGiro || e.periodo >= x.ultimoGiro;
    if (e.fonte === "harmony" || e.fonte === "harmony_prova") {
      if (x.harmony === "spento" || (e.fonte === "harmony_prova") !== (x.harmony === "prova")) return false;
      return e.periodo >= primaDomenica && !(x.fatturatoFinoAl && sabato(e.periodo) <= x.fatturatoFinoAl);
    }
    return disponibili.get(e.fonte)?.has(e.periodo) ?? false;
  });
}

const quante = (n: number, una: string, tante: string) => `${n.toLocaleString("it-IT")} ${n === 1 ? una : tante}`;

/** Cosa resta dopo il giro. `fatture` null = non si è riusciti a leggerle; assente = chi guarda non è chi le prende. */
export type Resta = { fatture?: number | null; letture: number; inScadenza: number };
export type VoceResta = { chiave: "fatture" | "ignoto" | "letture" | "scadenze"; testo: string };

/** Una voce per cosa ancora da fare; elenco vuoto = non resta niente. Un numero che non si è riusciti a leggere non è uno zero. */
export function vociResta(r: Resta): VoceResta[] {
  return [
    ...(r.fatture ? [{ chiave: "fatture" as const, testo: `${quante(r.fatture, "fattura nuova da prendere", "fatture nuove da prendere")} in Fatture → Importa` }] : []),
    ...(r.fatture === null ? [{ chiave: "ignoto" as const, testo: "le fatture: adesso non riesco a leggere se ce ne sono di nuove, riprova tra poco" }] : []),
    ...(r.letture ? [{ chiave: "letture" as const, testo: `${quante(r.letture, "lettura non riuscita: la riprova", "letture non riuscite: le riprova")} da solo il prossimo giro` }] : []),
    ...(r.inScadenza ? [{ chiave: "scadenze" as const, testo: `${quante(r.inScadenza, "dato che il portale sta per cancellare e che il sito non ha", "dati che il portale sta per cancellare e che il sito non ha")}: serve un altro giro` }] : []),
  ];
}

/** Il riassunto di «Cosa c'è nel sito»: fino a che giorno arrivano i dati che contano. */
export function riassuntoDati(d: { pacchi: string; rotte: string; fatture: string }): string {
  return `Pacchi fino al ${d.pacchi}, rotte fino al ${d.rotte}, fatture fino al ${d.fatture}`;
}

/** Il riassunto di «Dati in scadenza e letture non riuscite». `errori` = tutte quelle nel registro, `riprova` = quelle ancora da fare. */
export function riassuntoScadenze(inScadenza: number, errori: number, riprova: number): string {
  const a = inScadenza ? quante(inScadenza, "dato in scadenza", "dati in scadenza") : "Nessun dato in scadenza";
  const b = !errori ? "nessuna lettura non riuscita" : `${quante(errori, "lettura non riuscita", "letture non riuscite")} nel registro, ${riprova ? `${riprova.toLocaleString("it-IT")} da riprovare` : "nessuna da riprovare"}`;
  return `${a} · ${b}`;
}
