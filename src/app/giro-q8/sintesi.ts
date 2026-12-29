import { meseScritto } from "@/lib/mesi";
import type { EsitoMese } from "./giro";

const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });
const giorno = (g: string) => `${g.slice(8, 10)}/${g.slice(5, 7)}`;
const mese = (e: EsitoMese) => meseScritto(`${e.periodo.anno}-${String(e.periodo.mese).padStart(2, "0")}`);

/** Perché ci si è fermati e cosa fare adesso. */
export const PERCHE_FERMO: Record<"login" | "captcha" | "muta", string> = {
  login: "Q8 ti ha fatto uscire, quindi mi fermo. Entra di nuovo nel portale delle carte e premi il preferito.",
  captcha: "Q8 chiede una verifica, quindi mi fermo. Guarda cosa chiede il portale e riprova più tardi. Non ho tolto niente.",
  muta: "La pagina di Q8 non risponde più: forse è stata chiusa. Riaprila e premi di nuovo il preferito.",
};

/** Una riga per mese: cosa è arrivato, rispetto a quello che il sito aveva. */
export function fraseMese(e: EsitoMese, prima: { rifornimenti: number; ultimo: string | null } | null): string {
  if (e.stato === "fermo") return `${mese(e)}: non letto.`;
  if (e.stato === "errore") return `${mese(e)}: ${e.errore.replace(/\.$/, "")}. Nel sito resta quello di prima.`;
  const fino = e.ultimo ? `, fino al ${giorno(e.ultimo)}` : "";
  const tolti = e.tolti ? `, ${n(e.tolti)} tolti perché Q8 non li ha più` : "";
  if (e.nuovi === 0) return `${mese(e)}: niente di nuovo, ${n(e.rifornimenti)} rifornimenti${fino}${tolti}.`;
  const eraFino = prima?.ultimo ? ` (prima arrivavo al ${giorno(prima.ultimo)})` : "";
  return `${mese(e)}: ${e.nuovi === 1 ? "un rifornimento nuovo" : `${n(e.nuovi)} rifornimenti nuovi`}, ${n(e.rifornimenti)} in tutto${fino}${eraFino}${tolti}.`;
}

/** La frase di chiusura. «Fatto» solo se tutti i mesi di oggi sono stati salvati. */
export function fraseFine(esiti: EsitoMese[], attesi: number): { testo: string; ok: boolean } {
  const salvati = esiti.filter((e) => e.stato === "salvato");
  if (salvati.length === attesi && attesi > 0) {
    const nuovi = salvati.reduce((s, e) => s + (e.stato === "salvato" ? e.nuovi : 0), 0);
    return { ok: true, testo: nuovi === 0 ? "Fatto. Niente di nuovo dall'ultima volta: puoi chiudere." : `Fatto: ${nuovi === 1 ? "un rifornimento nuovo" : `${n(nuovi)} rifornimenti nuovi`} nel sito. Puoi chiudere.` };
  }
  return { ok: false, testo: salvati.length ? "Fatto a metà: un mese non è stato salvato, vedi sopra. Premi di nuovo il preferito." : "Non ho salvato niente: vedi sopra il motivo. Nel sito resta tutto com'era." };
}
