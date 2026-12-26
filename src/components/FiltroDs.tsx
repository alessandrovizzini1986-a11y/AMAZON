import Link from "next/link";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";

/** La station scelta nell'indirizzo (?ds=), solo tra quelle Amazon; altrimenti tutte. */
export const dsScelta = (v?: string | null): string => (v && DS_FATTURATO.includes(v.toUpperCase()) ? v.toUpperCase() : "");

/**
 * Pulsanti Tutte / DER1 … DVN1 che mettono ?ds= nell'indirizzo, tenendo gli altri parametri: lo stesso filtro in ogni
 * pagina, così i numeri del Cruscotto aprono il dettaglio già sulla station giusta. Acceso è celeste con il bordo: il blu pieno e
 * tondo vuol dire «la pagina in cui sei», e vicino alle schede i due sembravano la stessa cosa.
 */
export function FiltroDs({ base, parametri = {}, attiva, ancora = "", etichetta = "Station" }: { base: string; parametri?: Record<string, string | undefined>; attiva: string; ancora?: string; etichetta?: string }) {
  const href = (ds: string) => {
    const q = new URLSearchParams(Object.entries({ ...parametri, ds }).filter(([, v]) => !!v) as [string, string][]).toString();
    return `${base}${q ? `?${q}` : ""}${ancora}`;
  };
  const pill = (on: boolean) => `inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] print:hidden max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden [&>a]:shrink-0" role="group" aria-label={`Filtra per ${etichetta}`}>
      <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{etichetta}</span>
      <Link href={href("")} className={pill(!attiva)} aria-current={!attiva ? "true" : undefined}>Tutte</Link>
      {DS_FATTURATO.map((d) => <Link key={d} href={href(d)} className={pill(attiva === d)} aria-current={attiva === d ? "true" : undefined}>{d}</Link>)}
    </div>
  );
}
