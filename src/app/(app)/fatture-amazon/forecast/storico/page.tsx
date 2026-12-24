import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { utenteCon } from "../../dati";
import { calcolaStorico } from "./dati";
import { SchedeForecast } from "../SchedeForecast";
import { StoricoClient } from "./StoricoClient";
import { comprimi } from "./compatta";
import { addGiorni } from "@/domain/forecast/settimane";
import { oggiRoma } from "@/lib/portale-sync/server";

/** Settimane passate mandate subito al browser: quelle del periodo che si apre (12 settimane = 9 passate, quella in corso e 2 future). */
const SETTIMANE_INDIETRO = 9;

export const dynamic = "force-dynamic";
export const metadata = { title: "Storico forecast — FleetDSP" };

export default async function StoricoForecastPage({ searchParams }: { searchParams: Promise<{ n?: string; oggi?: string }> }) {
  await utenteCon("forecast.view");
  const q = await searchParams;
  const n = Math.min(12, Math.max(1, Number(q.n) || 5));
  const oggi = q.oggi && /^\d{4}-\d{2}-\d{2}$/.test(q.oggi) ? q.oggi : oggiRoma();
  const d = await calcolaStorico(n, oggi);
  // al browser vanno subito solo le settimane recenti e future (tutto lo storico pesava quasi 2 MB): il resto lo chiede
  // la pagina quando si allunga il periodo, si torna indietro o si scarica l'Excel. Precisione e station sono già calcolate su tutto.
  const da = addGiorni(d.settimanaCorrente, -7 * SETTIMANE_INDIETRO);
  const recenti = d.punti.filter((x) => x.settimana >= da);
  const reale = Object.fromEntries(Object.entries(d.reale).filter(([k]) => k.slice(k.indexOf("|") + 1) >= da));
  const primaSettimana = d.punti.reduce((m, x) => (x.settimana < m ? x.settimana : m), d.settimanaCorrente);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/forecast/storico" title="Storico forecast e furgoni"
        subtitle="Ogni forecast caricato resta come versione; per il ricavo previsto vale la versione più recente (settimana di emissione del file). Qui vedi come si è mosso il forecast, quanto ci ha preso e quanti furgoni servono per station nelle prossime settimane." />
      <SchedeForecast attiva="storico" />
      {d.punti.length === 0 ? <p className="card p-5 text-sm text-ink-muted">Nessun forecast caricato: caricali in <Link className="underline" href="/fatture-amazon/forecast">Rotte previste</Link>.</p> : <StoricoClient oggi={d.oggi} n={n} settimanaCorrente={d.settimanaCorrente} versioneInUso={d.versioneInUso} precisione={d.precisione} flotta={d.flotta} daOggi={d.daOggi} servono={d.servono} stations={d.stations} punti={comprimi(recenti)} reale={reale} primaSettimana={primaSettimana} completo={recenti.length === d.punti.length} />}
    </div>
  );
}
