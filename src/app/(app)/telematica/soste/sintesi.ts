import type { GiornoSoste } from "@/lib/telematica/soste";
import { aMese, etichettaMese } from "@/lib/mesi";

/**
 * La risposta in testa a «Soste del giro»: gli stessi numeri dei riquadri, nessun conto nuovo. Uno zero si dice solo per i
 * furgoni che il GPS vede e di cui si sa chi guidava; altrimenti «Non so dirlo», con il motivo.
 */
type Sosta = { giorno: string; targa: string; tipo: string; persona: string | null; stato: string };
export type DatiFrase = {
  mese: string; oggi: string; soste: Sosta[]; giorni: GiornoSoste[];
  /** i giorni di cui è stata scaricata la telematica */ scaricati: string[];
  /** ieri i furgoni di GLS dovevano uscire (niente domeniche e festivi) */ ieriLavorativo: boolean;
};
const SETTIMANA = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const giornoScritto = (g: string) => `${SETTIMANA[new Date(g + "T12:00:00Z").getUTCDay()]} ${g.slice(8)}/${g.slice(5, 7)}`;
export const giornoPrima = (g: string) => new Date(Date.parse(g + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
const conta = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`;

/** Perché di questi giorni non si può dire niente. Null = si può: c'è almeno un'uscita con il GPS, l'autista e la sua casa. */
function perche(giorni: GiornoSoste[], quando: string): string | null {
  const s = (k: Exclude<keyof GiornoSoste, "giorno">) => giorni.reduce((t, g) => t + g[k], 0);
  if (s("conCasa") > 0) return null;
  if (!s("uscite")) return `manca il log di GLS ${quando}, e senza non so chi guidava`;
  if (!s("viste")) return `nel log ${quando} ci sono ${conta(s("uscite"), "uscita", "uscite")}, ma il GPS non ne ha vista nessuna`;
  if (!s("note") && !s("ignoti")) return `il log ${quando} c'è, ma non è ancora stato collegato alle persone: succede da solo al prossimo log caricato in File GLS`;
  if (s("daGuardare")) return `il log ${quando} è arrivato, ma le soste non le ho ancora cercate`;
  return `dei furgoni che il GPS ha visto ${quando} non so chi guidava, o non so dove abita`;
}
const maiuscola = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
/** «nelle 12 uscite di cui so…»: lo zero vale solo per quelle. */
const suQuante = (giorni: GiornoSoste[]) => { const n = giorni.reduce((t, g) => t + g.conCasa, 0); return n === 1 ? "nell'unica uscita di cui so chi guidava e dove abita" : `nelle ${n.toLocaleString("it-IT")} uscite di cui so chi guidava e dove abita`; };

export function fraseSoste({ mese, oggi, soste, giorni, scaricati, ieriLavorativo }: DatiFrase): string {
  const ieri = giornoPrima(oggi), buone = soste.filter((s) => s.stato !== "GIUSTIFICATO"), aCasa = buone.filter((s) => s.tipo === "CASA");
  const motivo = perche(giorni, `di ${etichettaMese(mese).toLowerCase()}`);
  if (motivo && !aCasa.length) return `Non so dirlo: ${motivo}.`;
  if (mese !== ieri.slice(0, 7)) {
    const lunghe = buone.length - aCasa.length, e = lunghe ? `, e ${conta(lunghe, "sosta lunga", "soste lunghe")} altrove` : "";
    if (!aCasa.length) return `${maiuscola(aMese(mese))} nessuno si è fermato vicino a casa, ${suQuante(giorni)}${e}.`;
    return `${maiuscola(aMese(mese))} ho trovato ${conta(aCasa.length, "sosta", "soste")} vicino a casa di chi guidava, di ${conta(new Set(aCasa.map((s) => s.persona)).size, "autista", "autisti")}${e}.`;
  }
  const g = giorni.filter((x) => x.conCasa > 0 && x.giorno <= ieri).map((x) => x.giorno).sort().at(-1) ?? null;
  // ieri i furgoni sono usciti e non so dirlo: si dice perché
  const diIeri = giorni.filter((x) => x.giorno === ieri);
  const manca = g === ieri || !ieriLavorativo ? null : diIeri.length && !scaricati.includes(ieri) ? "manca la telematica di ieri" : perche(diIeri, "di ieri");
  if (!g) return `Non so dirlo${manca ? `: ${manca}` : ""}.`;
  const quando = g === ieri ? "Ieri" : maiuscola(giornoScritto(g));
  const furgoni = (t: string) => new Set(buone.filter((s) => s.giorno === g && s.tipo === t).map((s) => s.targa)).size, casa = furgoni("CASA"), lunghe = furgoni("LUNGA");
  const prima = casa ? `${quando} ${casa === 1 ? "un furgone si è fermato" : `${casa} furgoni si sono fermati`} vicino a casa di chi guidava` : `${quando} nessuno si è fermato vicino a casa, ${suQuante(giorni.filter((x) => x.giorno === g))}`;
  return `${prima}${lunghe ? `, e ${lunghe === 1 ? "un furgone ha" : `${lunghe} furgoni hanno`} fatto una sosta lunga altrove` : ""}.${manca ? ` Di ieri non so dirlo: ${manca}.` : ""}`;
}

/** Quanta parte delle uscite vede il GPS: sempre in vista, perché di tutte le altre il sito non sa niente. */
export function fraseCopertura(giorni: GiornoSoste[]): string {
  const uscite = giorni.reduce((t, g) => t + g.uscite, 0), viste = giorni.reduce((t, g) => t + g.viste, 0);
  if (!uscite) return "Quante uscite vede il GPS non lo so: di questo mese manca il log di GLS.";
  return `Il GPS vede ${viste.toLocaleString("it-IT")} uscite su ${uscite.toLocaleString("it-IT")} di questo mese (${Math.round((viste / uscite) * 100)}%): delle altre non so niente.`;
}
