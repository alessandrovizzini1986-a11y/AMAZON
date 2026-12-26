import Link from "next/link";
import { caricamenti } from "@/lib/caricamenti";
import { registroCompletezza, type Registro } from "@/lib/completezza";
import { dataLeggibile } from "@/domain/semafori";
import { percorsoMenu } from "./navModel";

const RIQUADRO = "rounded-control border border-warn bg-warn-soft px-4 py-3 text-sm text-warn";

/**
 * Un avviso solo per i dati mancanti o vecchi (review del 15/12/2026: «alert unico per dati mancanti critici»): i file che
 * non sono mai arrivati o sono in ritardo, dalla stessa regola di File e controlli → Carica un file (le scadenze del registro di
 * completezza). I numeri che dipendono da questi file sono parziali o stimati: lo dicono i loro badge.
 * `registro` = quello che la pagina ha già letto (null = non è riuscita); senza, lo legge qui.
 */
export async function AvvisoDatiMancanti({ registro }: { registro?: Registro | null }) {
  const letto = registro === undefined ? await registroCompletezza().catch(() => null) : registro;
  const tutti = letto && (await caricamenti(letto).catch(() => null));
  // non letto non vuol dire «non manca niente»
  if (!tutti) return <p className={RIQUADRO}>Non sono riuscito a controllare se manca qualche dato: ricarica la pagina.</p>;
  const mancano = tutti.filter((c) => !c.senzaScadenza && !c.nonControllato && (c.stato === "nd" || c.stato === "guarda" || c.stato === "rosso"));
  const boh = tutti.filter((c) => c.nonControllato);
  const nonControllati = boh.length > 0 && <p className={RIQUADRO}>Adesso non riesco a controllare se {boh.length === 1 ? "è arrivato" : "sono arrivati"}: {boh.map((c) => c.file).join(" · ")}. Riprova tra qualche minuto.</p>;
  if (!mancano.length) return nonControllati || null;
  return (
    <>
    {nonControllati}
    <details className="rounded-control border border-warn bg-warn-soft px-4 py-3 text-sm text-warn">
      <summary className="cursor-pointer font-semibold">{mancano.length === 1 ? "Un file manca o è vecchio" : `${mancano.length} file mancano o sono vecchi`}: qualche numero è parziale o stimato</summary>
      <ul className="mt-2 flex flex-col gap-1 text-ink">
        {mancano.map((c) => (
          <li key={c.id} className="flex flex-wrap gap-x-2">
            <span className="font-semibold">{c.file}</span>
            <span className="text-ink-muted">{c.finoA ? `arriva fino a ${dataLeggibile(c.finoA)}${c.nota ? `, ma ${c.nota}` : ""}` : "mai caricato"}{c.scadenza ? ` (scadenza: ${c.scadenza})` : ""}</span>
            {c.href ? <Link className="text-brand underline" href={c.href}>{c.dove}</Link> : <span className="text-ink-muted">{c.dove}</span>}
            {c.guida.perche && <span className="w-full text-xs text-warn">Cosa ne dipende: {c.guida.perche}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs">Tutti i file, con le date, in <Link className="underline" href="/caricamenti">{percorsoMenu("/caricamenti")}</Link>.</p>
    </details>
    </>
  );
}
