import "server-only";
import { percorsoFileGls, percorsoGiro, type Percorso } from "@/domain/percorsi/percorso";
import { ultimiFileGls } from "@/lib/gls/file";
import { giroDiOggi, impostazioniGiro, oggiRoma } from "@/lib/portale-sync/server";

/**
 * I due lavori di ogni giorno, per Da fare: il giro del portale Amazon e i file di GLS. Stanno a parte dagli altri percorsi
 * perché servono solo lì. Null = la lettura non è riuscita: la pagina lo dice, non è un lavoro fatto.
 */

/** Il giro del portale Amazon di oggi (solo la lettura: il promemoria con gli avvisi è un'altra cosa). */
export async function percorsoGiroOggi(): Promise<Percorso | null> {
  try {
    const [fattoAlle, { orario }] = await Promise.all([giroDiOggi(), impostazioniGiro()]);
    return percorsoGiro({ orario, fattoAlle });
  } catch { return null; }
}

/** I file di GLS degli ultimi giorni in cui sono attesi. */
export async function percorsoFileGlsOra(oggi = oggiRoma()): Promise<Percorso | null> {
  try { return percorsoFileGls(await ultimiFileGls(oggi)); } catch { return null; }
}
