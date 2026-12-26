import type { GiornoSoste } from "@/lib/telematica/soste";
import { aMese, etichettaMese } from "@/lib/mesi";

/**
 * La risposta in testa a «Soste del giro»: gli stessi numeri dei riquadri, nessun conto nuovo. Uno zero si dice solo per i
 * furgoni che il GPS vede e di cui si sa chi guidava; altrimenti «Non so dirlo», con il motivo.
 */
type Sosta = { giorno: string; station: string; targa: string; tipo: string; persona: string | null; stato: string };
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
  if (!s("uscite")) return `manca il log dei giri di GLS ${quando}, e senza non so chi guidava`;
  if (!s("viste")) return `nel log ${quando} ci sono ${conta(s("uscite"), "uscita", "uscite")}, ma il GPS non ne ha vista nessuna`;
  if (!s("note") && !s("ignoti")) return `il log dei giri ${quando} c'è, ma non so ancora chi guidava. Lo saprò con il prossimo log caricato`;
  if (s("daGuardare")) return `il log ${quando} è arrivato, ma le soste non le ho ancora cercate`;
  return `dei furgoni che il GPS ha visto ${quando} non so chi guidava, o non so dove abita`;
}
const maiuscola = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
/** «nelle 12 uscite di cui so…»: lo zero vale solo per quelle. */
const suQuante = (giorni: GiornoSoste[]) => { const n = giorni.reduce((t, g) => t + g.conCasa, 0); return n === 1 ? "nell'unica uscita di cui so chi guidava e dove abita" : `nelle ${n.toLocaleString("it-IT", { useGrouping: "always" })} uscite di cui so chi guidava e dove abita`; };

/** Amazon e GLS non si sommano: con le soste di una station Amazon in mezzo si dice quante sono dell'uno e quante dell'altro. */
const eGls = (s: { station: string }) => s.station === "GLS";
/** «una sosta lunga altrove», «2 soste lunghe altrove di GLS e 1 di Amazon». Vuoto se non ce ne sono. */
function sosteLunghe(xs: Sosta[]): string {
  const gls = xs.filter(eGls).length, amazon = xs.length - gls, n = gls || amazon;
  return !n ? "" : `${conta(n, "sosta lunga", "soste lunghe")} altrove${amazon ? (gls ? ` di GLS e ${amazon} di Amazon` : " di Amazon") : ""}`;
}
/** «un furgone ha fatto una sosta lunga altrove», «2 furgoni di GLS e 1 di Amazon hanno fatto…». Vuoto se non ce ne sono. */
function furgoniFermi(xs: Sosta[]): string {
  const furgoni = (ys: Sosta[]) => new Set(ys.map((s) => s.targa)).size, gls = furgoni(xs.filter(eGls)), amazon = furgoni(xs.filter((s) => !eGls(s))), n = gls || amazon;
  if (!n) return "";
  return `${n === 1 ? "un furgone" : `${n} furgoni`}${amazon ? (gls ? ` di GLS e ${amazon} di Amazon` : " di Amazon") : ""} ${gls + amazon === 1 ? "ha" : "hanno"} fatto una sosta lunga altrove`;
}

export function fraseSoste({ mese, oggi, soste, giorni, scaricati, ieriLavorativo }: DatiFrase): string {
  const ieri = giornoPrima(oggi), passato = mese !== ieri.slice(0, 7), buone = soste.filter((s) => s.stato !== "GIUSTIFICATO");
  const aCasa = soste.filter((s) => s.tipo === "CASA"), contate = aCasa.filter((s) => s.stato !== "GIUSTIFICATO");
  const motivo = perche(giorni, `di ${etichettaMese(mese).toLowerCase()}`);
  if (motivo && !aCasa.length) return `Non so dirlo: ${motivo}.`;
  if (passato) {
    const quando = maiuscola(aMese(mese)), lunghe = sosteLunghe(buone.filter((s) => s.tipo !== "CASA")), anche = lunghe ? ` Ho trovato anche ${lunghe}.` : "";
    if (contate.length) return `${quando} ho trovato ${conta(contate.length, "sosta", "soste")} vicino a casa di chi guidava, di ${conta(new Set(contate.map((s) => s.persona)).size, "autista", "autisti")}${lunghe ? `, e ${lunghe}` : ""}.`;
    // giustificate non vuol dire che non ci sono state
    if (aCasa.length) return `${quando} ho trovato ${aCasa.length === 1 ? "una sola sosta vicino a casa di chi guidava, già giustificata" : `${aCasa.length} soste vicino a casa di chi guidava, tutte già giustificate`}.${anche}`;
    return `${quando} nessuno si è fermato vicino a casa, ${suQuante(giorni)}.${anche}`;
  }
  const g = giorni.filter((x) => x.conCasa > 0 && x.giorno <= ieri).map((x) => x.giorno).sort().at(-1) ?? null;
  // ieri i furgoni sono usciti e non so dirlo: si dice perché
  const diIeri = giorni.filter((x) => x.giorno === ieri);
  const manca = g === ieri || !ieriLavorativo ? null : diIeri.length && !scaricati.includes(ieri) ? "manca la telematica di ieri" : perche(diIeri, "di ieri");
  if (!g) return `Non so dirlo${manca ?? motivo ? `: ${manca ?? motivo}` : ""}.`;
  const quando = g === ieri ? "Ieri" : maiuscola(giornoScritto(g));
  const furgoni = (xs: Sosta[]) => new Set(xs.filter((s) => s.giorno === g).map((s) => s.targa)).size, casa = furgoni(contate), giustificati = furgoni(aCasa);
  const fermi = (n: number) => `${quando} ${n === 1 ? "un furgone si è fermato" : `${n} furgoni si sono fermati`} vicino a casa di chi guidava`;
  const lunghe = furgoniFermi(buone.filter((s) => s.giorno === g && s.tipo !== "CASA")), anche = lunghe ? ` ${maiuscola(lunghe)}.` : "";
  const prima = casa ? `${fermi(casa)}${lunghe ? `, e ${lunghe}` : ""}.`
    : giustificati ? `${fermi(giustificati)}, ma ${giustificati === 1 ? "è già giustificato" : "sono già giustificati"}.${anche}`
      : `${quando} nessuno si è fermato vicino a casa, ${suQuante(giorni.filter((x) => x.giorno === g))}.${anche}`;
  return `${prima}${manca ? ` Di ieri non so dirlo: ${manca}.` : ""}`;
}

/** La riga chiusa di «autista per autista». `sa` = c'è almeno un'uscita di cui il sito sa chi guidava e dove abita. */
export function riassuntoAutisti(soste: { tipo: string; persona: string | null; stato: string }[], sa: boolean): string {
  const aCasa = soste.filter((s) => s.tipo === "CASA"), contate = aCasa.filter((s) => s.stato !== "GIUSTIFICATO"), giustificate = aCasa.length - contate.length;
  if (contate.length) return `${conta(new Set(contate.map((s) => s.persona)).size, "autista", "autisti")} vicino a casa, ${conta(contate.length, "sosta", "soste")}${giustificate ? ` (più ${conta(giustificate, "giustificata", "giustificate")})` : ""}`;
  if (giustificate) return giustificate === 1 ? "una sola sosta vicino a casa, già giustificata" : `${giustificate} soste vicino a casa, tutte già giustificate`;
  return sa ? "nessuno si è fermato vicino a casa, tra quelli che posso vedere" : "di questo mese non lo so dire";
}

/** Quanta parte delle uscite di GLS (le sole con un log) vede il GPS: sempre in vista, perché di tutte le altre il sito non sa niente. */
export function fraseCopertura(giorni: GiornoSoste[]): string {
  const uscite = giorni.reduce((t, g) => t + g.uscite, 0), viste = giorni.reduce((t, g) => t + g.viste, 0);
  if (!uscite) return "Quante uscite di GLS vede il GPS non lo so: di questo mese manca il log di GLS.";
  return `Il GPS vede ${viste.toLocaleString("it-IT", { useGrouping: "always" })} uscite di GLS su ${uscite.toLocaleString("it-IT", { useGrouping: "always" })} di questo mese (${Math.round((viste / uscite) * 100)}%): delle altre non so niente.`;
}
