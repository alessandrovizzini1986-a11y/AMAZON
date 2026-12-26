/**
 * Il peso di un importo, in piccolo accanto al numero (richiesta del titolare del 10/12/2026, docs/ux-guida/PROMPT_percentuali.md):
 * «12,4 % del fatturato». Base zero o mancante → niente percentuale: non si inventa.
 */
export const quota = (valore: number | null | undefined, base: number | null | undefined): number | null =>
  valore == null || !base ? null : (valore / base) * 100;

export const fmtQuota = (q: number | null, su = "del fatturato") => (q == null ? "" : `${q.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" })} % ${su}`);

export function Quota({ valore, base, su = "del fatturato", className = "" }: { valore: number | null | undefined; base: number | null | undefined; su?: string; className?: string }) {
  const q = quota(valore, base);
  if (q == null) return null;
  return <span data-quota className={`text-xs font-normal text-ink-muted ${className}`}>{fmtQuota(q, su)}</span>;
}
