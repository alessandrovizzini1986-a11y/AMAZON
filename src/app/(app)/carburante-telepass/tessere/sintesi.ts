import type { CasoTessera } from "@/domain/carburante/tessere";
import { segnaliInParole } from "@/domain/carburante/tessere";
import { meseScritto } from "@/lib/mesi";

const it = (g: string) => g.split("-").reverse().join("/");
/** La risposta in testa. `aperti` = i casi degli ultimi due mesi non ancora gestiti. */
export function fraseTessere(d: { finoAl: string; daQuando: string; recenti: CasoTessera[] } | null, aperti: CasoTessera[]): string {
  if (!d) return "Non lo so ancora: nel sito non c'è nessun file di Q8.";
  const quando = `Da ${meseScritto(d.daQuando)} al ${it(d.finoAl)}`;
  if (!aperti.length) return d.recenti.length ? `Nessuna da guardare: ${d.recenti.length === 1 ? "l'unica con un segnale strano è già gestita" : `le ${d.recenti.length} con un segnale strano sono già gestite`}.` : `${quando} nessuna tessera ha dato segnali strani.`;
  const p = aperti.find((c) => c.segnali.length > 1);
  return `${aperti.length === 1 ? "Una tessera" : `${aperti.length} tessere`} da guardare.${p ? ` Comincia da ${p.carta} di ${p.station}: ${segnaliInParole(p)}.` : ""}`;
}
