/**
 * Il conto del monte ore (MOG) che va al sito, in `MogEsito`: lo leggono i semafori, le Decisioni di oggi e la sezione
 * «Integrazioni MOG» di Costi → Consuntivo (`src/lib/costi/mogControllo.ts`). La stima dei costi del mese no: rifà il conto
 * dai tracking. Lo mandano da soli il controllo settimanale e il Fine mese (`BloccoMog`) e, dal 24/12/2026
 * (deciso dal titolare), anche la Verifica tracking dell'ufficio; mai quella di un operations.
 * Salvare una station sostituisce le sue righe del mese: la Verifica manda solo quelle il cui conto è stato fatto per intero.
 */
import type { EsitoMog } from "./mog";
import { arrivaFinoA } from "@/domain/presenze/copertura";

/** Le righe da salvare, nella forma di `salvaEsitiMog`: una regola sola per tutte le pagine. */
export const righeEsitiMog = (esiti: readonly EsitoMog[]) => esiti.map((e) => ({
  station: e.station, cf: e.cf, nome: e.nome, oreLav: e.oreLavorate, oreAssRetrib: e.assenzeRetribuite, computo: e.computo, oreMog: e.oreMog, gap: e.gap, stato: e.stato, proiezioneFineMese: e.proiezione, costoIntegrazione: e.costo,
}));

/** Il conto di una station fatto dalla Verifica. */
export type ContoMog = { station: string; esiti: readonly EsitoMog[]; /** ultimo giorno, fino a quello controllato, con ore di lavoro nel tracking dei somministrati */ fino: string | null };

/**
 * Che cosa salva la Verifica. Restano fuori le station il cui tracking dei somministrati si ferma prima del giorno
 * controllato, anche di un giorno solo di lavoro (`arrivaFinoA`), e tutte se quel giorno deve ancora venire: le ore che mancano sembrerebbero monte ore non raggiunto.
 * Senza la tariffa l'integrazione varrebbe zero e il semaforo si spegnerebbe da solo: non si salva niente.
 */
export function mogDaSalvare(conti: readonly ContoMog[], x: { finoA: string; oggi: string; tariffa: number }): { righe: ReturnType<typeof righeEsitiMog>; saltate: string[] } {
  if (!(x.tariffa > 0)) throw new Error("manca la tariffa del monte ore");
  const intero = (c: ContoMog) => x.finoA <= x.oggi && !!c.fino && arrivaFinoA(c.fino, x.finoA, c.station);
  return { righe: conti.filter(intero).flatMap((c) => righeEsitiMog(c.esiti)), saltate: conti.filter((c) => !intero(c)).map((c) => c.station) };
}

const elenco = (xs: readonly string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** La frase sotto l'esito della Verifica. `salvate` = quante righe ha tenuto il sito: non sostituisce mai un conto fatto più avanti nel mese. */
export function fraseSalvataggioMog(x: { righe: number; salvate: number; saltate: readonly string[]; finoA: string }): string {
  const gm = `${x.finoA.slice(8, 10)}/${x.finoA.slice(5, 7)}`;
  return [
    x.salvate ? "Il conto è salvato: lo trovi in Controlli e in Costi → Consuntivo, «Integrazioni MOG»." : "",
    x.salvate < x.righe ? `${x.salvate ? "Per qualche station resta" : "Resta"} il conto già salvato, che arriva più avanti nel mese.` : "",
    x.saltate.length ? `Per ${elenco(x.saltate)} non l'ho salvato: il tracking dei somministrati non arriva ancora fino al ${gm}.` : "",
  ].filter(Boolean).join(" ");
}

/** Il salvataggio del conto non è riuscito: la verifica resta fatta, e lo si dice tra gli avvisi. */
export const MOG_NON_SALVATO = "Il conto del monte ore (MOG) non sono riuscito a salvarlo: le richieste della verifica invece sono salvate. I controlli mostrano ancora il conto di prima: rifai la verifica tra poco.";
