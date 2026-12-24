import Link from "next/link";
import { caricamenti } from "@/lib/caricamenti";
import { dataLeggibile } from "@/domain/semafori";

/**
 * Un avviso solo per i dati mancanti o vecchi (review del 15/12/2026: «alert unico per dati mancanti critici»): i file che
 * non sono mai arrivati o sono in ritardo rispetto a ogni quanto devono arrivare, dalla stessa regola di Archivio →
 * Caricamenti. I numeri che dipendono da questi file sono parziali o stimati: lo dicono i loro badge.
 */
export async function AvvisoDatiMancanti() {
  const tutti = await caricamenti().catch(() => []);
  const mancano = tutti.filter((c) => !c.senzaScadenza && (c.stato === "nd" || c.stato === "guarda" || c.stato === "rosso"));
  if (!mancano.length) return null;
  return (
    <details className="rounded-control border border-warn bg-warn-soft px-4 py-3 text-sm text-warn">
      <summary className="cursor-pointer font-semibold">Dati mancanti o vecchi: {mancano.length} {mancano.length === 1 ? "file" : "file"} — i numeri che ne dipendono sono parziali o stimati</summary>
      <ul className="mt-2 flex flex-col gap-1 text-ink">
        {mancano.map((c) => (
          <li key={c.id} className="flex flex-wrap gap-x-2">
            <span className="font-semibold">{c.file}</span>
            <span className="text-ink-muted">{c.finoA ? `arriva fino a ${dataLeggibile(c.finoA)} (va caricato ogni ${c.ogni})` : "mai caricato"}</span>
            {c.href ? <Link className="text-brand underline" href={c.href}>{c.dove}</Link> : <span className="text-ink-muted">{c.dove}</span>}
            {c.guida.perche && <span className="w-full text-xs text-warn">Cosa ne dipende: {c.guida.perche}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs">Elenco completo con le date in <Link className="underline" href="/caricamenti">Archivio → Caricamenti</Link>.</p>
    </details>
  );
}
