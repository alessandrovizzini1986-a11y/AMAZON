/**
 * Costo e ricavo per pacco nel tempo, un riquadro per DS più il totale (piccoli multipli, stessa scala per tutti):
 * con 7 DS su un grafico solo le linee si sovrapporrebbero. Due serie con i colori già validati del sito (Forecast):
 * blu = costo, arancio = ricavo; lo spazio tra le due linee è il margine. Tooltip nativo su ogni punto.
 */
const COSTO = "#2a78d6";
const RICAVO = "#eb6834";
const fmt = (x: number) => `${x.toLocaleString("it-IT", { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: "always" })} €`;

export type PuntoCpp = { periodo: string; etichetta: string; costo: number | null; ricavo: number | null };

export function GraficoCpp({ serie }: { serie: { ds: string; punti: PuntoCpp[] }[] }) {
  const valori = serie.flatMap((s) => s.punti.flatMap((p) => [p.costo, p.ricavo])).filter((x): x is number => x != null);
  if (!valori.length) return null;
  const max = Math.max(...valori) * 1.08, min = Math.max(0, Math.min(...valori) * 0.9);
  const W = 300, H = 150, L = 40, R = 8, T = 10, B = 22;
  return (
    <figure className="m-0">
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5"><svg width="18" height="8" aria-hidden><line x1="0" x2="18" y1="4" y2="4" stroke={COSTO} strokeWidth="2" /></svg> Costo per pacco</span>
        <span className="flex items-center gap-1.5"><svg width="18" height="8" aria-hidden><line x1="0" x2="18" y1="4" y2="4" stroke={RICAVO} strokeWidth="2" strokeDasharray="4 2" /></svg> Quanto paga Amazon</span>
        <span>Solo periodi completi</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {serie.map((s) => {
          const n = s.punti.length;
          const x = (i: number) => L + (n <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
          const y = (v: number) => T + (H - T - B) * (1 - (v - min) / (max - min || 1));
          const linea = (k: "costo" | "ricavo") => s.punti.map((p, i) => (p[k] == null ? null : `${x(i)},${y(p[k]!)}`)).filter(Boolean).join(" ");
          const ticks = [min, (min + max) / 2, max];
          return (
            <div key={s.ds} className="rounded-control border border-line p-2">
              <div className="mb-1 text-sm font-semibold">{s.ds === "TOTALE" ? "Tutte le station" : s.ds}</div>
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Costo e ricavo per pacco, ${s.ds === "TOTALE" ? "tutte le station" : s.ds}`}>
                {ticks.map((t) => (
                  <g key={t}>
                    <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e7e9ee" strokeWidth={1} />
                    <text x={L - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill="#52514e">{t.toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" })}</text>
                  </g>
                ))}
                {[0, n - 1].filter((i, j, a) => i >= 0 && a.indexOf(i) === j).map((i) => <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && n > 1 ? "start" : "end"} fontSize="9" fill="#52514e">{s.punti[i]?.etichetta}</text>)}
                <polyline points={linea("ricavo")} fill="none" stroke={RICAVO} strokeWidth={2} strokeDasharray="5 3" strokeLinejoin="round" />
                <polyline points={linea("costo")} fill="none" stroke={COSTO} strokeWidth={2} strokeLinejoin="round" />
                {s.punti.map((p, i) => (
                  <g key={p.periodo}>
                    <title>{`${s.ds === "TOTALE" ? "Tutte le station" : s.ds} · ${p.etichetta}\nCosto per pacco: ${p.costo == null ? "—" : fmt(p.costo)}\nAmazon paga: ${p.ricavo == null ? "—" : fmt(p.ricavo)}${p.costo != null && p.ricavo != null ? `\nResta: ${fmt(p.ricavo - p.costo)}` : ""}`}</title>
                    <rect x={x(i) - 8} y={T} width={16} height={H - T - B} fill="transparent" />
                    {p.costo != null && <circle cx={x(i)} cy={y(p.costo)} r={3} fill={COSTO} stroke="#fff" strokeWidth={1.5} />}
                    {p.ricavo != null && <circle cx={x(i)} cy={y(p.ricavo)} r={3} fill={RICAVO} stroke="#fff" strokeWidth={1.5} />}
                  </g>
                ))}
              </svg>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
