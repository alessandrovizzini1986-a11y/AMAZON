import type { Cella, IdDominio, RigaRegistro } from "@/domain/completezza";
import { ETICHETTA_VOCE, type RecapVoce, type VoceRimborso } from "@/domain/fatture/rimborsi";
import { fineMese } from "@/domain/fatture/carburanteKm";
import { statoElaborazione, type Elaborazione } from "@/domain/telepass/elaborazione";
import { aMese } from "@/lib/mesi";

const eur = (x: number) => `${Math.round(Math.abs(x)).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
/** Importo con i centesimi, come nelle tabelle; un costo che manca è «—». */
export const eurCent = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }));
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

/**
 * Perché il nostro costo di una voce non basta ancora per rispondere; null = basta. Il file dei contratti conta i nuovi solo fino
 * alla sua data; un'elaborazione Telepass salvata prima della fine del mese ha solo una parte dei passaggi (`statoElaborazione`).
 */
export function costoIncompleto(voce: VoceRimborso, x: { mese: string; dsList: string[]; contabilita: boolean; /** data del file dei contratti, null = non c'è */ versioneContratti: string | null; telepass: Elaborazione; registro: Parameters<typeof completoNelRegistro>[0] }): string | null {
  if (voce === "TRAINING") return x.versioneContratti && x.versioneContratti < fineMese(x.mese) ? `il file dei contratti, da cui si contano i nuovi, arriva solo al ${x.versioneContratti.split("-").reverse().join("/")}` : null;
  if (voce === "PARCHEGGI" || x.contabilita) return null;
  const [anno, m] = x.mese.split("-").map(Number);
  if (voce === "PEDAGGI" && statoElaborazione(x.telepass, anno, m).stato === "PRIMA") return "il file Telepass è stato caricato prima della fine del mese, quindi mancano dei passaggi";
  if (!x.registro) return "non riesco a leggere se il nostro costo del mese è completo";
  return completoNelRegistro(x.registro, voce === "PEDAGGI" ? "pedaggi" : "carburante", x.mese, x.dsList) ? null : "il nostro costo del mese non è completo";
}

/** Da dove viene il nostro costo, in parole. `notaCosto` resta com'è: la leggono la pagina e l'Excel per riconoscere la fonte. */
export function fonteInParole(nota: string): string {
  if (nota.startsWith("costo da consuntivo contabile")) return "Costo dalla contabilità: può essere spostato di un mese.";
  if (nota.startsWith("costo da Parametri")) return "Costo dei parcheggi dai Parametri, in proporzione ai giorni.";
  if (nota.startsWith("Telepass:")) return `Costo dal file Telepass del mese (${nota.slice(9).trim()}).`;
  if (nota === "Telepass del mese non elaborato") return "Manca ancora il file Telepass del mese.";
  if (nota === "Q8 del mese non elaborato") return "Manca ancora il file Q8 del mese.";
  if (nota === "file MOG non caricato") return "Manca il file dei contratti (MOG).";
  const euro = /× (.+?) €; i nuovi SIC/.exec(nota)?.[1];
  if (euro) return `Atteso = nuovi somministrati del mese × ${euro} €. I nuovi dipendenti non sono contati.`;
  const testo = nota.replace("consuntivo contabile", "contabilità").replace(" di ogni DS", " di ogni station").replace(/ \(dettaglio in .*\)$/, "");
  return testo ? `${testo[0].toUpperCase()}${testo.slice(1)}${testo.endsWith(".") ? "" : "."}` : "";
}

/** Nessuna voce si può ancora giudicare, e il perché è lo stesso per tutte: si dice una volta sola, nella frase in testa. null = i perché sono diversi. */
export const percheUguale = (rs: RispostaVoce[]): string | null => (rs.length > 1 && rs.every((r) => r.stato === "non-si-sa" && !r.nonLetto && r.testo === rs[0].testo) ? rs[0].testo : null);

/** Sotto il «—» di una voce che non si può ancora giudicare: perché (se non è già `detto` in testa) e il conto fatto finora. Il numero in grande sembrerebbe una risposta. */
export function finora(r: RecapVoce, x: RispostaVoce, detto = false): string {
  const d = r.totale.differenza;
  if (x.nonLetto || d === null) return x.testo;
  const conto = Math.abs(d) < 0.5 ? "Finora siamo in pari" : `Finora Amazon ci ha ridato ${eur(d)} in ${d < 0 ? "meno" : "più"} di quanto ${r.voce === "TRAINING" ? "ci aspettiamo" : "abbiamo speso"}`;
  return `${detto ? "" : `${x.testo} `}${conto}${r.parziale ? `, senza contare ${elenco(r.parziale.mancano)}` : ""}.`;
}

export type RispostaVoce = { voce: VoceRimborso; stato: "si" | "no" | "non-si-sa" | "niente"; testo: string; /** le station rimborsate meno del costo: solo quando la risposta è certa */ sotto: { ds: string; manca: number }[]; /** cosa non si è riusciti a leggere: la risposta non c'è per questo */ nonLetto?: string };

/**
 * Amazon ha rimborsato questa voce? «No» solo quando non può più cambiare: fatture del mese arrivate tutte e costo completo.
 * I parcheggi arrivano in una fattura del mese dopo: «No» solo quando anche quelle del mese dopo ci sono tutte.
 * Anche i pedaggi possono arrivare in una fattura del mese dopo: se mancano dei soldi si aspettano quelle.
 * Un rimborso non ancora arrivato è uno zero in tabella, non un «No»; una lettura non riuscita non è né un «Sì» né un «No».
 */
export function rispostaVoce(r: RecapVoce, x: { /** fatture Amazon del mese arrivate fino all'ultimo giorno */ fattureMese: boolean; fattureMeseDopo: boolean; /** perché il nostro costo non è completo (`costoIncompleto`) */ costoIncompleto?: string | null; /** costo preso dalla contabilità, per mese di registrazione */ contabilita?: boolean; /** cosa non si è riusciti a leggere */ nonLetto?: string | null }): RispostaVoce {
  const celle = Object.entries(r.perDs), t = r.totale;
  const nonSi = (perche: string): RispostaVoce => ({ voce: r.voce, stato: "non-si-sa", testo: `Non si può ancora dire: ${perche}.`, sotto: [] });
  if (x.nonLetto) return { ...nonSi(`non riesco a leggere ${x.nonLetto} adesso`), nonLetto: x.nonLetto };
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
    if (x.costoIncompleto) return nonSi(x.costoIncompleto);
    if (r.voce === "PEDAGGI" && !x.fattureMeseDopo && (sotto.length || (t.differenza ?? 0) < MANCA)) return nonSi("il rimborso dei pedaggi può arrivare in una fattura del mese dopo, e quelle non ci sono ancora tutte");
  }
  if (!t.costo && !t.rimborsato) return { voce: r.voce, stato: "niente", testo: r.voce === "TRAINING" ? "Niente da rimborsare: nessun nuovo nel mese." : "Niente da rimborsare: nessuna spesa.", sotto: [] };
  const d = t.differenza!, quali = sotto.map((s) => `${s.ds} ${eur(s.manca)}`);
  if (d < MANCA) return { voce: r.voce, stato: "no", testo: `No, mancano ${eur(d)}${quali.length && celle.length > 1 ? ` (${elenco(quali)})` : ""}.`, sotto };
  return { voce: r.voce, stato: "si", testo: sotto.length ? `Sì in totale, ma non dappertutto: mancano ${elenco(sotto.map((s) => `${eur(s.manca)} a ${s.ds}`))}.` : "Sì, Amazon ha rimborsato almeno quanto speso.", sotto };
}

/** Il totale di una voce non comprende tutte le station: chi manca e che cosa confronta. null = il totale è di tutte. */
export function notaParziale(r: RecapVoce): string | null {
  if (!r.parziale) return null;
  const q = r.parziale.mancano;
  return `Il totale è parziale: mancano i pedaggi di ${elenco(q)}, che nel Telepass del mese non ${q.length === 1 ? "c'è" : "ci sono"} (il dato manca, non è zero). La differenza confronta solo le altre station: ${eur(r.parziale.rimborsato)} rimborsati contro ${eur(r.totale.costo ?? 0)} spesi.`;
}

/** Costo e rimborsato nella riga che si legge a sezione chiusa: se il totale è parziale, tutti e due delle sole station confrontate, così la sottrazione dà la differenza in testa. */
export function contoInBreve(r: RecapVoce): string {
  const costo = r.totale.costo === null ? "—" : `${eurCent(r.totale.costo)} €`;
  return `${r.voce === "TRAINING" ? "Atteso" : "Nostro costo"} ${costo}, rimborsato ${eurCent(r.parziale?.rimborsato ?? r.totale.rimborsato)} €${r.parziale ? ` (conto senza ${r.parziale.mancano.join(", ")})` : ""}.`;
}

/** L'elaborazione Telepass del mese c'è, ma questa station dentro non c'è: vale anche per chi vede solo la sua, dove il totale non può essere «parziale». */
export const assenteNelTelepass = (r: RecapVoce, ds: string): boolean => r.voce === "PEDAGGI" && r.perDs[ds]?.costo === null && r.notaCosto.startsWith("Telepass:");

/**
 * Una voce sull'anno, da un recap per mese. Costo e differenza contano solo i mesi con un costo e, nei mesi parziali, solo le
 * station che ce l'hanno; il rimborsato conta tutto. `parziali`: i mesi in cui manca qualche station.
 */
export function vocePerAnno(recap: RecapVoce[]): { costo: number | null; rimborsato: number; differenza: number | null; parziali: { mese: string; mancano: string[] }[] } {
  const c = recap.filter((r) => r.totale.costo !== null), somma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const costo = somma(c.map((r) => r.totale.costo!));
  return {
    costo: c.length ? costo : null, rimborsato: somma(recap.map((r) => r.totale.rimborsato)),
    differenza: c.length ? Math.round((somma(c.map((r) => r.parziale?.rimborsato ?? r.totale.rimborsato)) - costo) * 100) / 100 : null,
    parziali: c.filter((r) => r.parziale).map((r) => ({ mese: r.mese, mancano: r.parziale!.mancano })),
  };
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
  const nonLetti = [...new Set(boh.map((r) => r.nonLetto).filter((x): x is string => !!x))];
  if (boh.length === risposte.length && nonLetti.length) return `Non si può ancora dire: non riesco a leggere ${elenco(nonLetti)}. Ricarica la pagina.`;
  const uguale = percheUguale(risposte);
  if (uguale) return uguale.replace(": ", `: ${quando} `).replace(/ del mese(?! dopo)/, "");
  if (boh.length === risposte.length) return `Non si può ancora dire: ${quando} le fatture o i costi non ci sono ancora tutti.`;
  if (boh.length) return si.length ? `Non si può ancora dire per tutto: ${quando} torna il rimborso di ${nomi(si)}, di ${nomi(boh)} non si sa ancora.${parziali}` : `Non si può ancora dire: ${quando} di ${nomi(boh)} non si sa ancora, il resto non ha spese.`;
  if (!si.length) return `Niente da rimborsare ${quando}: nessuna spesa e nessun rimborso.`;
  return `Sì: ${quando} Amazon ha rimborsato almeno quanto abbiamo speso.${parziali}`;
}

/** Per voce, cosa non si è riusciti a leggere (`caricaRimborsi`). Vuoto = si è letto tutto. */
export type NonLette = Partial<Record<VoceRimborso, string>>;
export type RigaExcel = (string | number | null)[];

/**
 * Le righe del foglio «Recap» dell'Excel. Una voce che in quel mese non si è letta tutta ha le celle vuote e dice perché
 * nella colonna della fonte: uno zero scritto in un file si userebbe per una contestazione. `avviso` va in testa al foglio.
 */
export function righeRecapExcel(mesi: { mese: string; recap: RecapVoce[]; nonLette: NonLette }[]): { righe: RigaExcel[]; avviso: string | null } {
  const righe = mesi.flatMap((m) => m.recap.flatMap((v) => Object.entries(v.perDs).map(([ds, c]): RigaExcel => {
    const nonLetto = m.nonLette[v.voce];
    return nonLetto ? [m.mese, ETICHETTA_VOCE[v.voce], ds, null, null, null, null, `Manca: non sono riuscito a leggere ${nonLetto}`]
      : [m.mese, ETICHETTA_VOCE[v.voce], ds, c.costo, c.rimborsato, c.differenza, c.fatture.join(", "), assenteNelTelepass(v, ds) ? `${v.notaCosto} — ${ds} non c'è nell'elaborazione del mese: il costo manca, non è zero` : v.notaCosto];
  })));
  const cosa = [...new Set(mesi.flatMap((m) => Object.values(m.nonLette)))];
  return { righe, avviso: cosa.length ? `Attenzione: non sono riuscito a leggere ${elenco(cosa)}. Le celle vuote mancano, non sono zero: riscarica il file tra poco.` : null };
}
