import "server-only";
import { mezziConCanoneFO, noleggiFO, type ZtlSito } from "@/domain/costi/fo";
import { calcolaForecast } from "../../fatture-amazon/forecast/dati";
import { leggiPermessiZtl } from "../../carburante-telepass/dati";
import { anagraficaRighe, contrattiMog, datiFO, oggiIso, variazioniMog } from "../dati";

/** Del file ZTL salvato servono solo i permessi chiesti nel mese (è quello che conta ztlDelMese). Null = il file non c'è; "non-letto" = non lo so. */
export async function ztlDelSito(mese: string): Promise<ZtlSito> {
  const ztl = await leggiPermessiZtl().catch(() => "non-letto" as const);
  if (ztl === "non-letto") return ztl;
  return ztl && { nome: ztl.nome, permessi: ztl.permessi.filter((x) => x.richiesta?.startsWith(mese)) };
}

/**
 * Dati pesanti che servono solo dopo «Calcola costi»: anagrafica CDL e contratti MOG (per il calcolo nel browser),
 * dati del foglio F.O., fatturato stimato e permessi ZTL del mese. Si leggono al clic, non all'apertura della pagina:
 * così la pagina pesa poco e si apre subito. I numeri sono gli stessi di prima.
 */
export async function datiCalcolo(mese: string, anagrafica: string | null, mog: string | null) {
  const [righeCdl, c, variazioni, fo, fc, ztl] = await Promise.all([
    anagrafica ? anagraficaRighe(anagrafica) : [],
    mog ? contrattiMog(mog) : null,
    variazioniMog(),
    datiFO(mese),
    // fatturato stimato del mese (fatture + forecast)
    calcolaForecast(5, oggiIso(), { conBacktest: false }).catch(() => null),
    ztlDelSito(mese),
  ]);
  const st = fc?.stima.filter((r) => r.mese === mese) ?? [];
  // i noleggi per società e station si sommano qui: al browser non serve l'elenco dei mezzi
  const { mezzi, ...resto } = fo;
  return {
    righeCdl,
    mog: { contratti: c?.contratti ?? [], variazioni: variazioni.map((v) => ({ cf: v.cf, pctNuova: v.pctNuova, validaDal: v.validaDal })) },
    fo: { ...resto, nMezzi: mezziConCanoneFO(mezzi, mese), noleggi: noleggiFO(mezzi, mese) },
    fatturatoStimato: st.length ? { totale: st.reduce((a, r) => a + r.totale, 0), certo: st.reduce((a, r) => a + r.fatturato, 0) } : null,
    ztlSalvato: ztl,
  };
}
export type DatiCalcolo = Awaited<ReturnType<typeof datiCalcolo>>;
