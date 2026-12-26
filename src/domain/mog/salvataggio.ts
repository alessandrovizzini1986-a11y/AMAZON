/**
 * Il conto del monte ore (MOG) che va al sito, in `MogEsito`: lo leggono i semafori, le Decisioni di oggi e la sezione
 * «Integrazioni MOG» di Costo del personale Amazon → Consuntivo (`src/lib/costi/mogControllo.ts`). La stima dei costi del mese no: rifà il conto
 * dai tracking. Lo mandano da soli il controllo settimanale, il Fine mese (`BloccoMog`) e la Verifica tracking dell'ufficio; mai
 * quella di un operations. Salvare una station sostituisce le sue righe del mese: tutti e tre mandano solo quelle il cui conto è
 * stato fatto per intero (`mogDaSalvare`, titolare 24/12/2026; prima il settimanale e il Fine mese non lo guardavano).
 */
import type { EsitoMog } from "./mog";
import { arrivaFinoA } from "@/domain/presenze/copertura";

/** Le righe da salvare, nella forma di `salvaEsitiMog`: una regola sola per tutte le pagine. */
export const righeEsitiMog = (esiti: readonly EsitoMog[]) => esiti.map((e) => ({
  station: e.station, cf: e.cf, nome: e.nome, oreLav: e.oreLavorate, oreAssRetrib: e.assenzeRetribuite, computo: e.computo, oreMog: e.oreMog, gap: e.gap, stato: e.stato, proiezioneFineMese: e.proiezione, costoIntegrazione: e.costo,
}));

/** Il conto di una station. */
export type ContoMog = { station: string; esiti: readonly EsitoMog[]; /** ultimo giorno, fino a quello controllato, con ore di lavoro nel tracking dei somministrati */ fino: string | null };

/**
 * Che cosa si salva di un controllo. Restano fuori le station il cui tracking dei somministrati si ferma prima del giorno
 * controllato, anche di un giorno solo di lavoro (`arrivaFinoA`), e tutte se quel giorno deve ancora venire: le ore che mancano sembrerebbero monte ore non raggiunto.
 * Senza la tariffa l'integrazione varrebbe zero e il semaforo si spegnerebbe da solo: non si salva niente.
 */
export function mogDaSalvare(conti: readonly ContoMog[], x: { finoA: string; oggi: string; tariffa: number }): { righe: ReturnType<typeof righeEsitiMog>; saltate: string[] } {
  if (!(x.tariffa > 0)) throw new Error("manca la tariffa del monte ore");
  const intero = (c: ContoMog) => x.finoA <= x.oggi && !!c.fino && arrivaFinoA(c.fino, x.finoA, c.station);
  return { righe: conti.filter(intero).flatMap((c) => righeEsitiMog(c.esiti)), saltate: conti.filter((c) => !intero(c)).map((c) => c.station) };
}

/** Le station il cui tracking dei somministrati si ferma prima del giorno controllato: lì le ore che mancano non sono monte ore mancato. */
export const mogFermi = (conti: readonly ContoMog[], finoA: string): { station: string; fino: string | null }[] => conti.filter((c) => !c.fino || !arrivaFinoA(c.fino, finoA, c.station)).map((c) => ({ station: c.station, fino: c.fino }));

const elenco = (xs: readonly string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** La frase sul salvataggio, uguale nelle tre pagine. `salvate` = quante righe ha tenuto il sito: non sostituisce mai un conto fatto più avanti nel mese. */
export function fraseSalvataggioMog(x: { righe: number; salvate: number; saltate: readonly string[]; finoA: string; oggi: string }): string {
  const gm = `${x.finoA.slice(8, 10)}/${x.finoA.slice(5, 7)}`;
  return [
    x.salvate ? "Il conto è salvato: lo trovi in Cosa non torna e in Costo del personale Amazon → Consuntivo, «Integrazioni MOG»." : "",
    x.salvate < x.righe ? `${x.salvate ? "Per qualche station resta" : "Resta"} il conto già salvato, che arriva più avanti nel mese.` : "",
    x.saltate.length && x.finoA > x.oggi ? `Il conto non l'ho salvato: il ${gm} deve ancora venire. Rifai il controllo quando il periodo è finito.` : x.saltate.length ? `Per ${elenco(x.saltate)} non l'ho salvato: il tracking dei somministrati non arriva ancora fino al ${gm}.` : "",
  ].filter(Boolean).join(" ");
}

/** L'avviso sopra i numeri quando un tracking è a metà: «DER1 si ferma al 14/11…». Vuoto = arrivano tutti fino in fondo. */
export function fraseMogFermi(fermi: readonly { station: string; fino: string | null }[], finoA: string): string {
  if (!fermi.length) return "";
  const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`, giorni = [...new Set(fermi.map((f) => f.fino ?? ""))].sort();
  const pezzi = giorni.map((g) => { const st = fermi.filter((f) => (f.fino ?? "") === g).map((f) => f.station); return g ? `quello di ${elenco(st)} si ferma al ${gm(g)}` : `quello di ${elenco(st)} non ha ore di lavoro`; });
  return `Non tutti i tracking dei somministrati arrivano al ${gm(finoA)}: ${pezzi.join(", ")}. Lì il conto non vale ancora: chi sembra sotto il monte ore può avere solo dei giorni non ancora scritti.`;
}

/** Il salvataggio del conto non è riuscito: la verifica resta fatta, e lo si dice tra gli avvisi. */
export const MOG_NON_SALVATO = "Non so se il conto del monte ore (MOG) è stato salvato: le richieste della verifica invece sono salvate. «Cosa non torna» può mostrare ancora il conto di prima: rifai la verifica tra poco.";
