import type { LiveGls } from "@/domain/gls/widgetGls";
import type { EsitoGiorno, EsitoOggi, MotivoFermo } from "./giro";

const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
export const giornoCorto = (g: string) => `${g.slice(8)}/${g.slice(5, 7)}`;
export const PERCHE_FERMO: Record<MotivoFermo, string> = {
  login: "Bettermile ti ha fatto uscire, quindi mi fermo. Entra di nuovo e premi il preferito.",
  rifiuto: "Bettermile per ora non accetta altre letture, quindi mi fermo. Riprova più tardi.",
  muta: "La pagina di Bettermile non risponde. Ricaricala, aspetta di vedere i giri e premi di nuovo il preferito.",
};

export function fraseLive(l: LiveGls | null): string {
  if (!l || (!l.affidate && !l.rotte)) return "Oggi: nessun giro in corso.";
  return `Oggi alle ${l.alle}: ${n(l.rotte)} rotte, ${n(l.affidate)} spedizioni affidate, ${n(l.consegnate)} consegnate finora. È un numero provvisorio: vale il mandato di domani.`;
}
export function fraseOggi(e: EsitoOggi): string {
  if ("fermo" in e) return "Oggi: non letto.";
  return e.ok ? "" : `Oggi: non salvato, ${e.errore}.`;
}
export function fraseGiorno(e: EsitoGiorno): string {
  const g = giornoCorto(e.giorno);
  if ("fermo" in e) return `${g}: mi sono fermato a metà. I giri già letti sono salvati.`;
  switch (e.stato) {
    case "letto": return e.letti >= e.attesi ? `${g}: ${n(e.letti)} giri letti.` : `${g}: letti ${n(e.letti)} giri su ${n(e.attesi)}. Gli altri li riprovo la prossima volta.`;
    case "vuoto": return `${g}: nessun giro.`;
    case "sparito": return `${g}: il portale non ha più questo giorno.`;
    default: return `${g}: non letto, ${e.errore}.`;
  }
}
/** «Fatto» quando i numeri di oggi sono arrivati e niente si è fermato. I giorni che restano si dicono sempre. */
export function fraseFine(x: { oggi: boolean; fermo: MotivoFermo | null; restano: number; basta: boolean }): { ok: boolean; testo: string } {
  const resto = x.restano ? ` ${x.restano === 1 ? "Resta un giorno passato" : `Restano ${n(x.restano)} giorni passati`} da leggere: ${x.restano === 1 ? "lo prendo" : "li prendo"} la prossima volta.` : "";
  if (x.fermo) return { ok: false, testo: `${PERCHE_FERMO[x.fermo]}${x.oggi ? " I numeri di oggi sono salvati." : ""}` };
  if (!x.oggi) return { ok: false, testo: `I numeri di oggi non sono arrivati: vedi sopra il motivo.${resto}` };
  return { ok: true, testo: `${x.basta ? "Mi sono fermato. I numeri di oggi sono nel sito." : "Fatto."}${resto} Puoi chiudere.` };
}
