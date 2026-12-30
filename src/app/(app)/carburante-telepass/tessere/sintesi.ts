import type { CasoTessera } from "@/domain/carburante/tessere";
import { eForte, panInParole, segnaliInParole } from "@/domain/carburante/tessere";
import { meseScritto } from "@/lib/mesi";

const it = (g: string) => g.split("-").reverse().join("/");
/** La risposta in testa. `aperti` = i casi degli ultimi due mesi non ancora gestiti. */
export function fraseTessere(d: { finoAl: string; daQuando: string; recenti: CasoTessera[] } | null, aperti: CasoTessera[]): string {
  if (!d) return "Non lo so ancora: nel sito non c'è nessun file di Q8.";
  const quando = `Da ${meseScritto(d.daQuando)} al ${it(d.finoAl)}`;
  if (!aperti.length) return d.recenti.length ? `Nessuna da guardare: ${d.recenti.length === 1 ? "l'unica con un segnale strano è già gestita" : `le ${d.recenti.length} con un segnale strano sono già gestite`}.` : `${quando} nessuna tessera ha dato segnali strani.`;
  const p = aperti.find(eForte), forti = aperti.filter(eForte).length;
  return `${aperti.length === 1 ? "Una tessera" : `${aperti.length} tessere`} da guardare${forti > 1 && forti < aperti.length ? `, ${forti} per prime` : ""}.${p ? ` Comincia da ${p.carta} di ${p.station}${panInParole(p) ? ` (${panInParole(p)})` : ""}: ${segnaliInParole(p)}.` : ""}`;
}

/** Sotto il filtro: quante delle tessere da guardare restano. «Con questo filtro (DLO2, di notte): 2 delle 5 tessere da guardare.» */
export function fraseFiltro(viste: number, aperte: number, filtro: string): string {
  const con = `Con questo filtro (${filtro})`;
  if (!aperte) return `${con}: nessuna tessera da guardare.`;
  if (!viste) return `${con}: nessuna ${aperte === 1 ? "tessera da guardare" : `delle ${aperte} tessere da guardare`}.`;
  return `${con}: ${viste === aperte ? (aperte === 1 ? "l'unica tessera da guardare" : `tutte le ${aperte} tessere da guardare`) : `${viste} ${aperte === 1 ? "tessera" : `delle ${aperte} tessere`} da guardare`}.`;
}

const STATION_AMAZON = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
/** Fin dove arrivano i fogli dei giri: dove mancano, non si può dire se una tessera è uscita, ed è diverso da «nessun caso». */
export function fraseGiri(giri: { station: string; finoAl: string }[]): string {
  if (!giri.length) return "Fogli dei giri: nessuno nel sito. Per ora guardo solo il file di Q8.";
  const g = (x: string) => `${x.slice(8)}/${x.slice(5, 7)}`, date = [...new Set(giri.map((x) => x.finoAl))], mancano = STATION_AMAZON.filter((s) => !giri.some((x) => x.station === s));
  const fin = date.length === 1 ? `arrivano al ${g(date[0])} per ${giri.length === STATION_AMAZON.length && !mancano.length ? "tutte le station Amazon" : giri.map((x) => x.station).join(", ")}` : giri.map((x) => `${x.station} al ${g(x.finoAl)}`).join(", ");
  return `Fogli dei giri: ${fin}.${mancano.length ? ` Mancano ${mancano.join(", ")}: lì non so dire se una tessera è uscita.` : ""}`;
}
