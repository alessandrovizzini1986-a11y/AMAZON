import Link from "next/link";
import { regole, type IdRegola } from "@/content/regoleGls";

/**
 * La regola di GLS citata parola per parola, con il documento e il punto, cosa vuol dire e dove approfondire (titolare 27/12/2026:
 * chi legge deve poter vedere che la penale è vera). Chiusa di base: chi la conosce già non la rilegge ogni mattina.
 */
export function RegoleCitate({ ids, titolo = "Cosa dice la regola", aperte = false }: { ids: readonly IdRegola[]; titolo?: string; aperte?: boolean }) {
  if (!ids.length) return null;
  return (
    <details open={aperte} className="mt-2 text-[14px]">
      <summary className="inline-flex min-h-[36px] cursor-pointer select-none items-center font-semibold text-brand underline underline-offset-2">{titolo}: {[...new Set(regole(ids).map((r) => r.sigla))].join(" · ")}</summary>
      <ul className="mt-1 flex flex-col gap-3">{regole(ids).map((r) => (
        <li key={r.id} className="border-l-[3px] border-brand pl-3">
          <blockquote className="m-0 text-[14.5px] leading-snug">«{r.testo}»</blockquote>
          <p className="mt-1 text-[13px] text-ink-muted">{r.documento}, {r.dove}.</p>
          <p className="mt-1"><b>Vuol dire:</b> {r.vuolDire}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-4 text-[13.5px]"><Link href={r.lezione} className="font-semibold text-brand underline">Spiegata nel corso</Link><Link href={r.istruzioni} className="font-semibold text-brand underline">Nelle istruzioni</Link></p>
        </li>))}</ul>
    </details>
  );
}
