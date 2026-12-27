import "server-only";
import { percorsoFileGls, percorsoGiro, percorsoMattinaGls, type Percorso } from "@/domain/percorsi/percorso";
import { ultimiFileGls } from "@/lib/gls/file";
import { mattineAperte } from "@/lib/gls/mattina";
import { giroDiOggi, impostazioniGiro, oggiRoma } from "@/lib/portale-sync/server";

/**
 * I lavori di ogni giorno, per Da fare: il giro del portale Amazon, i file di GLS e il controllo di ogni mattina. Stanno a parte dagli altri percorsi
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

/** Le giornate di GLS pronte da controllare, per il titolare. */
export async function percorsoMattinaGlsOra(oggi = oggiRoma()): Promise<Percorso | null> {
  try { return percorsoMattinaGls({ aperte: await mattineAperte(oggi) }); } catch { return null; }
}
