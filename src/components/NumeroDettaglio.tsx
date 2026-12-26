import Link from "next/link";
import { Guida } from "@/components/Guida";

/**
 * Tessera con un numero che si apre (richiesta del titolare, 9/12/2026: «se vedo qualcosa e voglio saperne di più,
 * devo poterne sapere di più»): tutta la tessera porta al dettaglio filtrato; passandoci sopra (o con il fuoco da
 * tastiera) mostra l'anteprima delle prime righe. Il collegamento del numero copre tutta la tessera (`after:inset-0`); la «i» e i
 * collegamenti sotto il numero gli stanno sopra e restano toccabili. Vedi docs/ux-guida/PROMPT_dettaglio_numeri.md.
 */
export function NumeroDettaglio({ etichetta, valore, href, attivo = false, anteprima, totaleRighe, guida, sotto, tono }: {
  etichetta: string;
  valore: string | number;
  href: string;
  /** la tessera è il filtro attivo della pagina */
  attivo?: boolean;
  /** righe da mostrare al passaggio: [chi/cosa, dato che conta] */
  anteprima?: [string, string][];
  /** quante righe ci sono in tutto (se più dell'anteprima, compare «e altri N») */
  totaleRighe?: number;
  guida?: { cosa: string; da: string; come?: string; perche?: string };
  sotto?: React.ReactNode;
  tono?: "danger" | "warn" | "ok";
}) {
  const v = typeof valore === "number" ? valore.toLocaleString("it-IT", { useGrouping: "always" }) : valore;
  const altri = totaleRighe !== undefined && anteprima ? totaleRighe - anteprima.length : 0;
  const collegamento = { href, className: `mt-1 block after:absolute after:inset-0 after:content-[''] text-xl font-bold tabular-nums hover:underline md:text-2xl ${tono === "danger" ? "text-danger" : tono === "warn" ? "text-warn" : tono === "ok" ? "text-ok" : "text-ink"}`, "aria-label": `${etichetta}: ${v}. Apri il dettaglio` };
  const numero = <>{v}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></>;
  return (
    <div className={`group card relative p-4 transition-colors ${attivo ? "border-brand ring-2 ring-brand/30" : "hover:border-brand"}`}>
      <div className="flex items-center text-xs font-semibold uppercase tracking-wide text-ink-muted">{etichetta}{guida && <span className="relative z-10 focus-within:z-40 hover:z-40"><Guida {...guida} /></span>}</div>
      {/* un punto della stessa pagina è un collegamento normale: solo così la sezione chiusa in cui sta si apre da sola (`apriAncora` segue l'ancora, che il Link di Next non annuncia) */}
      {href.startsWith("#") ? <a {...collegamento}>{numero}</a> : <Link {...collegamento}>{numero}</Link>}
      {sotto && <div className="pointer-events-none relative z-10 [&_[role=button]]:pointer-events-auto [&_a]:pointer-events-auto [&_button]:pointer-events-auto text-xs text-ink-muted">{sotto}</div>}
      {anteprima && anteprima.length > 0 && (
        <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
          {anteprima.map(([a, b], i) => <span key={`${a}|${i}`} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
          {altri > 0 && <span className="mt-1 block text-xs text-ink-muted">e altri {altri}: tocca il numero per vederli tutti</span>}
        </div>
      )}
    </div>
  );
}
