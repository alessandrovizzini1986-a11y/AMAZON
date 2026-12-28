import type { PeriodoStation } from "./spostamenti";

/**
 * In quali giorni un mezzo è a noleggio, e in quale station. È l'unica regola del sito (titolare 24/12/2026): la usano la
 * tabella per noleggiatore, il Conto economico (e con lui il Cruscotto e il costo di una rotta) e il foglio F.O.
 * Prima ognuno contava a modo suo: lo stesso furgone poteva mancare in una pagina ed essere pagato due volte in un'altra.
 *
 *  - Arrivo: il giorno più vecchio tra l'inizio del contratto e il primo giorno nella storia delle station.
 *  - Restituito e poi tornato: i giorni in mezzo non si contano. Riparte dal più vecchio tra l'inizio del contratto nuovo e
 *    la ripresa della storia, dopo l'uscita.
 *  - In flotta: non ha un'uscita, anche se la fine del contratto è passata (spesso è quella del noleggio di prima) e anche
 *    se la storia è rimasta chiusa: da lì in poi conta nella station scritta nella scheda.
 *  - Cessato: fino all'ultima uscita scritta nella storia, anche se una riga cominciata prima è rimasta aperta (titolare
 *    28/12/2026: quattro furgoni restituiti si contavano ancora). Se la storia manca, o se dopo l'ultima uscita comincia
 *    una riga rimasta aperta, fino alla fine del contratto. Senza nessuna delle due non si può contare.
 *  - Ogni giorno conta una volta sola: se due periodi si toccano o si sovrappongono vale quello cominciato più tardi, quindi
 *    il giorno del passaggio è della station nuova.
 *
 * Una storia aperta in una station diversa da quella della scheda resta com'è: quale delle due è giusta lo sa solo chi segue
 * i mezzi. Puro.
 */
export type MezzoANoleggio = {
  dismesso: boolean; inizio: string | null; fine: string | null;
  /** la station scritta oggi nella scheda */
  station: string;
  /** la storia delle station, già corretta con i giorni scritti nelle note (`storiaConNote`) */
  storia: readonly PeriodoStation[];
};

/** Arrivo di un mezzo senza nessuna data: da sempre. */
const DA_SEMPRE = "2000-01-01", PER_SEMPRE = "9999-12-31";
const piu = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** I periodi a noleggio, in fila e senza sovrapposizioni (`a` = null: ancora a noleggio). Vuoto = non si può contare. */
export function periodiNoleggio(v: MezzoANoleggio): PeriodoStation[] {
  if (!v.storia.length) {
    const da = v.inizio ?? DA_SEMPRE;
    if (!v.dismesso) return [{ station: v.station, da, a: null }];
    return v.fine && v.fine >= da ? [{ station: v.station, da, a: v.fine }] : [];
  }
  // il periodo che comincia dopo sta dopo; a parità di giorno, quello che finisce più tardi
  const righe = v.storia.map((p) => ({ station: p.station, da: p.da, a: p.a ?? PER_SEMPRE })).sort((x, y) => x.da.localeCompare(y.da) || x.a.localeCompare(y.a));
  const chiusa = righe.every((p) => p.a !== PER_SEMPRE), ultimoGiorno = righe.reduce((m, p) => (p.a > m ? p.a : m), "");
  let uscita = PER_SEMPRE;
  if (v.dismesso) {
    const uscite = righe.filter((p) => p.a !== PER_SEMPRE).map((p) => p.a).sort(), aperte = righe.filter((p) => p.a === PER_SEMPRE);
    // un'uscita dopo l'inizio di ogni riga aperta è la riconsegna; lo stesso giorno è il passaggio da una station all'altra
    const ultima = uscite.at(-1), u = ultima && aperte.every((p) => p.da < ultima) ? ultima : v.fine;
    if (!u) return [];
    uscita = u;
  }
  // in flotta, ma la storia dice uscito: è tornato (contratto nuovo) oppure non è mai uscito
  else if (chiusa) righe.push({ station: v.station, da: v.inizio && v.inizio > ultimoGiorno ? v.inizio : piu(ultimoGiorno, 1), a: PER_SEMPRE });

  // il contratto è cominciato prima della storia, o in un buco della storia: il periodo che viene dopo comincia da lì
  let coperto = "";
  for (const p of righe) {
    if (v.inizio && v.inizio > coperto && v.inizio < p.da && p.da > coperto) p.da = v.inizio;
    if (p.a > coperto) coperto = p.a;
  }

  // ogni giorno una volta sola: si taglia dove un periodo comincia o finisce, e ogni pezzo va al periodo cominciato più tardi
  const tagli = [...new Set(righe.flatMap((p) => (p.a === PER_SEMPRE ? [p.da] : [p.da, piu(p.a, 1)])))].sort();
  const out: PeriodoStation[] = [];
  tagli.forEach((da, i) => {
    const fine = i + 1 < tagli.length ? piu(tagli[i + 1], -1) : PER_SEMPRE, a = fine < uscita ? fine : uscita;
    const p = righe.reduce<(typeof righe)[number] | null>((m, x) => (x.da <= da && da <= x.a && (!m || x.da >= m.da) ? x : m), null);
    if (!p || a < da) return;
    const prima = out.at(-1), scritta = a === PER_SEMPRE ? null : a;
    if (prima && prima.station === p.station && prima.a && piu(prima.a, 1) === da) prima.a = scritta;
    else out.push({ station: p.station, da, a: scritta });
  });
  return out;
}
