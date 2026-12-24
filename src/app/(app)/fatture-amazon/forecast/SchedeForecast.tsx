import Link from "next/link";

/** Le schede di Rotte previste: [indirizzo, nome, cosa c'è]. Ognuna legge e calcola solo quello che mostra. */
export const SCHEDE_FORECAST = [
  ["previsione", "Previsione", "quanto entrerà nel mese e nelle prossime settimane"],
  ["confronto", "Previsto e fatturato", "grafico e backtest: quanto ci ha preso la previsione"],
  ["tariffe", "Come si calcola", "i numeri e le regole su cui si basa la previsione"],
  ["file", "File caricati", "i forecast caricati sul sito"],
] as const;

/** Lo storico è una pagina a sé (24/12/2026): sta seconda, così sul telefono si vede senza scorrere la riga. */
const STORICO = { href: "/fatture-amazon/forecast/storico", nome: "Storico e furgoni", descr: "come si è mosso il forecast, quanto ci ha preso e quanti furgoni servono" };

/** La riga di schede di Rotte previste, uguale nella pagina e nello Storico (`attiva` = «storico»). `url` scrive l'indirizzo di una scheda. */
export function SchedeForecast({ attiva, url = (q) => (q.scheda ? `/fatture-amazon/forecast?scheda=${q.scheda}` : "/fatture-amazon/forecast") }: { attiva: string; url?: (q: Record<string, string>) => string }) {
  const [prima, ...altre] = SCHEDE_FORECAST.map(([id, nome, descr]) => ({ href: url(id === "previsione" ? {} : { scheda: id }), nome, descr, accesa: attiva === id }));
  return (
    <nav aria-label="Schede di Rotte previste" className="flex gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden">
      {[prima, { ...STORICO, accesa: attiva === "storico" }, ...altre].map((s) => (
        <Link key={s.nome} href={s.href} title={s.descr} aria-current={s.accesa ? "page" : undefined}
          className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 py-1 text-sm font-semibold ${s.accesa ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`}>{s.nome}</Link>
      ))}
    </nav>
  );
}
