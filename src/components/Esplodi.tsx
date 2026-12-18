import type { ReactNode } from "react";

/**
 * Una sezione che si apre al tocco (titolare 18/12/2026: «chi usa il sito deve vedere recap, sintesi, grafici semplici, poi
 * con pulsanti esplodere tutto quello che vuole»). Chiusa mostra il titolo e una riga di riassunto con i numeri che contano;
 * dentro ci stanno le tabelle lunghe, le spiegazioni e i caricamenti. È un <details>: funziona senza script e si apre da sola
 * quando un collegamento porta a un punto al suo interno (lo fa `TabelleMobile`, che segue l'ancora dell'indirizzo).
 * `dentro` = sta già in un riquadro: bordo leggero invece della scheda.
 */
export function Esplodi({ titolo, riassunto, children, aperto = false, id, dentro = false }: {
  titolo: ReactNode; riassunto?: ReactNode; children: ReactNode; aperto?: boolean; id?: string; dentro?: boolean;
}) {
  return (
    <details id={id} open={aperto} className={`group scroll-mt-28 ${dentro ? "rounded-control border border-line bg-surface" : "card"}`}>
      <summary className={`flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden ${dentro ? "px-3 py-2.5" : "px-4 py-3 md:px-5 md:py-4"}`}>
        <span className="min-w-0 flex-1">
          <span className={`block font-semibold ${dentro ? "text-[15px]" : "text-[17px]"}`}>{titolo}</span>
          {riassunto && <span className="mt-0.5 block text-sm text-ink-muted">{riassunto}</span>}
        </span>
        <span className="shrink-0 rounded-full border border-line bg-surface-raised px-3 py-1 text-xs font-semibold text-brand group-open:hidden">Apri</span>
        <span className="hidden shrink-0 rounded-full border border-line bg-surface-raised px-3 py-1 text-xs font-semibold text-ink-muted group-open:inline">Chiudi</span>
      </summary>
      <div className={dentro ? "px-3 pb-3" : "px-4 pb-4 md:px-5 md:pb-5"}>{children}</div>
    </details>
  );
}
