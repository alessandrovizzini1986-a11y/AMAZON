import type { Cella, IdDominio, RigaRegistro } from "@/domain/completezza";
import { ETICHETTA_VOCE, type RecapVoce, type VoceRimborso } from "@/domain/fatture/rimborsi";
import { aMese } from "@/lib/mesi";

const eur = (x: number) => `${Math.round(Math.abs(x)).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
/** Sotto mezzo euro è arrotondamento, come il rosso della tabella. */
const MANCA = -0.5;
const NOME: Record<VoceRimborso, string> = { PARCHEGGI: "parcheggi", PEDAGGI: "pedaggi", CARBURANTE: "carburante", TRAINING: "training" };
/** Le ancore delle quattro tabelle. */
export const ANCORA: Record<VoceRimborso, string> = { PARCHEGGI: "parcheggi", PEDAGGI: "pedaggi", CARBURANTE: "carburante", TRAINING: "training" };

/** Il mese c'è tutto nel registro di completezza per quel dato, per tutte le station della pagina (chi non ha dispositivi Telepass non si aspetta). Registro non letto = no. */
export function completoNelRegistro(reg: { righe: RigaRegistro[]; senzaTelepass: string[] } | null, id: IdDominio, mese: string, dsList: string[]): boolean {
  if (!reg) return false;
  const attese = id === "pedaggi" ? dsList.filter((d) => !reg.senzaTelepass.includes(d)) : dsList;
  const cella = (ds: string): Cella | undefined => reg.righe.find((r) => r.dominio === id && r.station === ds)?.celle[mese];
  return attese.every((ds) => cella(ds)?.stato === "ok");
}

export type RispostaVoce = { voce: VoceRimborso; stato: "si" | "no" | "non-si-sa" | "niente"; testo: string; /** le station rimborsate meno del costo: solo quando la risposta è certa */ sotto: { ds: string; manca: number }[] };

/**
 * Amazon ha rimborsato questa voce? «No» solo quando non può più cambiare: fatture del mese arrivate tutte e costo completo.
 * I parcheggi arrivano in una fattura del mese dopo: «No» solo quando anche quelle del mese dopo ci sono tutte.
 * Un rimborso non ancora arrivato è uno zero in tabella, non un «No».
 */
export function rispostaVoce(r: RecapVoce, x: { /** fatture Amazon del mese arrivate fino all'ultimo giorno */ fattureMese: boolean; fattureMeseDopo: boolean; costoCompleto: boolean; /** costo preso dalla contabilità, per mese di registrazione */ contabilita?: boolean }): RispostaVoce {
  const celle = Object.entries(r.perDs), t = r.totale;
  const nonSi = (perche: string): RispostaVoce => ({ voce: r.voce, stato: "non-si-sa", testo: `Non si può ancora dire: ${perche}.`, sotto: [] });
  const senzaCosto = celle.filter(([, c]) => c.costo === null).map(([ds]) => ds);
  const sotto = celle.filter(([, c]) => c.differenza !== null && c.differenza < MANCA).map(([ds, c]) => ({ ds, manca: -c.differenza! })).sort((a, b) => b.manca - a.manca);
  // i parcheggi già rimborsati a tutte le station: non serve aspettare il mese dopo
  const giaTutti = r.voce === "PARCHEGGI" && !senzaCosto.length && !sotto.length && (t.costo ?? 0) > 0;
  if (!giaTutti) {
    if (!x.fattureMese) return nonSi("le fatture Amazon del mese non sono ancora arrivate tutte");
    if (r.voce === "PARCHEGGI" && !x.fattureMeseDopo) return nonSi("i parcheggi arrivano in una fattura del mese dopo, e quelle non ci sono ancora tutte");
    if (t.costo === null) return nonSi(r.voce === "TRAINING" ? "manca il file dei contratti da cui si contano i nuovi" : "manca il nostro costo del mese");
    if (senzaCosto.length) return nonSi(`manca il nostro costo di ${elenco(senzaCosto)}`);
    // in contabilità i pedaggi stanno di solito nel mese dopo il viaggio: mese contro mese non si confrontano
    if (x.contabilita && r.voce === "PEDAGGI") return nonSi("il costo viene dalla contabilità, che registra i pedaggi di solito un mese dopo");
    if (!x.costoCompleto) return nonSi("il nostro costo del mese non è completo");
  }
  if (!t.costo && !t.rimborsato) return { voce: r.voce, stato: "niente", testo: r.voce === "TRAINING" ? "Niente da rimborsare: nessun nuovo nel mese." : "Niente da rimborsare: nessuna spesa.", sotto: [] };
  const d = t.differenza!, quali = sotto.map((s) => `${s.ds} ${eur(s.manca)}`);
  if (d < MANCA) return { voce: r.voce, stato: "no", testo: `No, mancano ${eur(d)}${quali.length && celle.length > 1 ? ` (${elenco(quali)})` : ""}.`, sotto };
  return { voce: r.voce, stato: "si", testo: sotto.length ? `Sì in totale, ma non dappertutto: mancano ${elenco(sotto.map((s) => `${eur(s.manca)} a ${s.ds}`))}.` : "Sì, Amazon ha rimborsato almeno quanto speso.", sotto };
}

/** La frase in testa ai Rimborsi, dalle quattro risposte. */
export function fraseRimborsi(risposte: RispostaVoce[], recap: RecapVoce[], mese: string, station: string | null): string {
  const quando = `${station ? `a ${station}, ` : ""}${aMese(mese)}`;
  const di = (s: RispostaVoce["stato"]) => risposte.filter((r) => r.stato === s);
  const no = di("no"), boh = di("non-si-sa"), si = di("si"), nomi = (rs: RispostaVoce[]) => elenco(rs.map((r) => NOME[r.voce]));
  const manca = (r: RispostaVoce) => `${eur(recap.find((x) => x.voce === r.voce)!.totale.differenza!)} di ${NOME[r.voce]}`;
  // una voce che torna in totale ma non in tutte le station va detta: è lì che si contesta
  const parziali = si.filter((r) => r.sotto.length).map((r) => ` ${ETICHETTA_VOCE[r.voce]}: torna in totale, ma non a ${elenco(r.sotto.map((s) => s.ds))}.`).join("");
  if (no.length) return `No: ${quando} mancano ${elenco(no.map(manca))}.${parziali}${boh.length ? ` Di ${nomi(boh)} non si può ancora dire.` : ""}`;
  if (boh.length === risposte.length) return `Non si può ancora dire: ${quando} le fatture o i costi non ci sono ancora tutti.`;
  if (boh.length) return si.length ? `Non si può ancora dire per tutto: ${quando} torna il rimborso di ${nomi(si)}, di ${nomi(boh)} non si sa ancora.${parziali}` : `Non si può ancora dire: ${quando} di ${nomi(boh)} non si sa ancora, il resto non ha spese.`;
  if (!si.length) return `Niente da rimborsare ${quando}: nessuna spesa e nessun rimborso.`;
  return `Sì: ${quando} Amazon ha rimborsato almeno quanto abbiamo speso.${parziali}`;
}
