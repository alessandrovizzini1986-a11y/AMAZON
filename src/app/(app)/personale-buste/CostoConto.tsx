"use client";

import Link from "next/link";
import { BadgeDato } from "@/components/BadgeDato";
import { Guida } from "@/components/Guida";
import { fmtQuota, quota } from "@/components/Quota";
import { percorsoMenu } from "@/components/navModel";
import { LineeMese, VediNumeri } from "@/components/panoramica/Grafici";
import { fmt } from "@/components/panoramica/formati";
import { SERIE } from "@/components/panoramica/colori";
import { etichettaMese, periodoMesi } from "@/lib/mesi";
import { fonteConto, fraseCostoConto, totaleCostoConto, type MeseCostoConto } from "./sintesi";

/**
 * In testa alla scheda Costo dei dipendenti Amazon (titolare 24/12/2026): il costo del Conto economico mese per mese, con
 * scritto da dove viene, accanto alla stima fatta dalle buste. Nessun conto nuovo: `costoPersonaleAmazon` e la stima di sempre.
 * `mesi` null = il Conto economico in questo momento non si legge.
 */
export function CostoConto({ mesi, ultimo, station, anno, fatturato }: { mesi: MeseCostoConto[] | null; /** il mese dell'ultima busta: la testa parla di quello */ ultimo: string | undefined; station: string; anno: string; /** fatturato Amazon dello stesso mese e delle stesse station; null = non ancora completo */ fatturato: number | null }) {
  const m = mesi?.find((x) => x.mese === ultimo) ?? null, tot = mesi && totaleCostoConto(mesi);
  const conto = `/conto-economico?${new URLSearchParams({ ...(ultimo ? { mese: ultimo } : {}), ...(station === "TUTTE" ? {} : { ds: station }) })}`;
  const corto = (x: string) => etichettaMese(x).slice(0, 3).toLowerCase();
  return (
    <section id="costo-conto" className="card flex scroll-mt-28 flex-col gap-3 p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">Quanto sono costati i dipendenti?<Guida cosa="Il costo dei dipendenti Amazon (SIC) mese per mese, lo stesso numero del Conto economico, e accanto la stima fatta dalle buste." da={`Il conto economico del sito (${percorsoMenu("/conto-economico")})`} come="Per ogni mese vale la contabilità; dove non c'è ancora, il consuntivo del report delle paghe; dove manca anche quello, la stima salvata in Costo del personale Amazon. Tutte le station = la somma delle sette: un costo senza station resta fuori, come nel Conto economico. La busta di un mese e il costo di quel mese contano la stessa paga, quella del 27." perche="Il costo è uno solo. La stima dalle buste, qui sotto, serve a capire di cosa è fatto." fonte={{ href: "/conto-economico", nome: "Conto economico" }} /></h2>
      <div>
        {m && m.costo !== null && <div className="mb-1"><BadgeDato info={{ stato: m.fonte === "stima" ? "stima" : "definitivo", periodo: etichettaMese(m.mese).toLowerCase(), fonte: `Conto economico: ${fonteConto(m.fonte)}` }} /></div>}
        {(!m || m.costo === null) && <p className="text-2xl font-bold" aria-hidden>—</p>}
        <p className="text-[19px] font-bold leading-snug md:text-[22px]">{fraseCostoConto(m, station, mesi !== null)}</p>
        <p className="mt-1 text-sm text-ink-muted">{m && m.costo !== null && fatturato ? <>{fmtQuota(quota(m.costo, fatturato))}. </> : null}{tot && tot.mesi.length > 1 ? <>Da inizio anno ({periodoMesi(tot.mesi)}) {fmt(tot.costo, "euro")}. </> : null}<Link className="text-brand underline" href={conto}>Vedi quanto ci resta</Link></p>
      </div>
      {mesi && mesi.length > 0 && (
        <div>
          <LineeMese mesi={mesi.map((x) => ({ chiave: x.mese, etichetta: corto(x.mese), nome: etichettaMese(x.mese), pieno: x.fonte !== "stima", ...(x.fonte === "stima" ? { nota: "Il costo di questo mese è ancora una stima." } : {}) }))} formato="euro" descrizione="Costo dei dipendenti nel Conto economico e stima dalle buste, mese per mese"
            serie={[{ nome: "Costo, dal Conto economico", colore: SERIE[2], valori: mesi.map((x) => x.costo) }, { nome: "Stima dalle buste", colore: SERIE[0], valori: mesi.map((x) => x.stima) }]} />
          <VediNumeri file={`Costo dei dipendenti ${station === "TUTTE" ? "Amazon" : station} ${anno}`} colonne={["Mese", "Costo", "Da dove viene", "Stima dalle buste", "Differenza", "Sul costo"]} formati={[null, "euro", null, "euro", "euro", "pct"]}
            righe={mesi.map((x) => [etichettaMese(x.mese), x.costo, fonteConto(x.fonte), x.stima, x.differenza, x.pct])}
            totale={tot ? ["Totale", tot.costo, `${periodoMesi(tot.mesi, true)}, i mesi con tutti e due`, tot.stima, tot.stima - tot.costo, tot.costo ? ((tot.stima - tot.costo) / tot.costo) * 100 : null] : undefined}
            nota="Differenza = stima dalle buste meno costo del Conto economico. «—» = il dato di quel mese non c'è." />
        </div>
      )}
    </section>
  );
}
