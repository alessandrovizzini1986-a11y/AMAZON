"use client";

import Link from "next/link";
import { useState } from "react";

/** Una voce del costo di una rotta: euro per rotta, e (per gli «altri costi») di cosa è fatta. */
export type VoceBarra = { chiave: string; nome: string; colore: string; /** colore chiaro: il testo sopra va scuro */ scuro?: boolean; valore: number | null; dentro?: { nome: string; valore: number; /** gli euro del periodo, non divisi per le rotte */ euro?: number }[] };
/** La media dei mesi buoni, o un mese: le sue voci e il costo di una rotta. */
export type PeriodoBarra = {
  chiave: string; /** sulla pillola: «Media», «gen»… */ pillola: string; /** per esteso: «Gennaio 2026» */ titolo: string;
  /** «9.251 rotte» */ sotto: string; /** false = fuori dalla media: il costo non si può dire */ buono: boolean; perche?: string;
  voci: VoceBarra[]; totale: number | null; /** quando le voci sommate non danno il totale (una voce c'è solo in alcuni mesi) */ nota?: string;
};

const eur = (x: number) => `${x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const pct = (x: number, tot: number) => (tot > 0 ? `${((x / tot) * 100).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : "");

/**
 * «Di cosa è fatto il costo di una rotta», per la media e per ogni mese (titolare 21/12/2026: «voglio un grafico così ogni
 * mese; e se clicco altro devo capire di cosa si tratta»). Ogni voce ha il suo nome e il suo colore, sempre lo stesso: non c'è
 * più un «tutto il resto». Gli «altri costi» si aprono e dicono di cosa sono fatti.
 */
export function CostoPerMese({ periodi, fornitori, cosa = "una rotta", per = "rotta" }: { periodi: PeriodoBarra[]; /** dove si vedono i fornitori di una voce */ fornitori?: string; /** di che cosa è il costo: «una rotta», «un pacco consegnato» */ cosa?: string; /** «rotta», «pacco» */ per?: string }) {
  const [scelto, setScelto] = useState(periodi[0]?.chiave ?? "");
  const [aperta, setAperta] = useState<string | null>(null);
  const p = periodi.find((x) => x.chiave === scelto) ?? periodi[0];
  if (!p) return <p className="text-sm text-ink-muted">Non ci sono ancora dati da disegnare.</p>;
  const voci = p.voci.filter((v) => v.valore !== null && v.valore > 0) as (VoceBarra & { valore: number })[];
  const somma = voci.reduce((t, v) => t + v.valore, 0), tot = p.totale ?? somma;
  return (
    <div>
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Scegli la media o un mese">
        {periodi.map((x) => {
          const on = x.chiave === p.chiave;
          return <button key={x.chiave} type="button" role="tab" aria-selected={on} title={x.buono ? x.titolo : `${x.titolo}: fuori dalla media`} onClick={() => { setScelto(x.chiave); setAperta(null); }}
            className={`inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold ${on ? "border-brand bg-brand text-white" : x.buono ? "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand" : "border-dashed border-[#d5dbe3] bg-surface text-ink-muted"}`}>{x.pillola}</button>;
        })}
      </div>
      <p className="mb-2 text-sm"><b>{p.titolo}</b><span className="text-ink-muted"> · {p.sotto}</span></p>
      {!p.buono || !voci.length ? (
        <p className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Di questo mese il costo di {cosa} non si può dire. {p.perche ? `${p.perche} ` : ""}Il dato manca: non è zero.</p>
      ) : (
        <figure className="m-0">
          <div className="flex h-9 w-full gap-[2px] overflow-hidden rounded-[5px]" role="img" aria-label={`Costo di ${cosa}, ${p.titolo}: ${voci.map((v) => `${v.nome} ${eur(v.valore)}`).join(", ")}`}>
            {voci.map((v) => { const q = v.valore / somma; return <span key={v.chiave} title={`${v.nome}: ${eur(v.valore)} (${pct(v.valore, tot)})`} className="flex items-center justify-center text-[12px] font-semibold tabular-nums" style={{ flexGrow: v.valore, flexBasis: 0, minWidth: 3, background: v.colore, color: v.scuro ? "#0b0b0b" : "#fff" }}>{q >= 0.09 ? `${Math.round(q * 100)}%` : ""}</span>; })}
          </div>
          <ul className="mt-3 flex flex-col text-sm">
            {voci.map((v) => {
              const riga = <><span className="inline-flex min-w-0 items-center gap-2 text-ink"><span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: v.colore }} /><span className="truncate">{v.nome}</span>{v.dentro && <span aria-hidden className="text-xs text-brand">{aperta === v.chiave ? "▾" : "▸"} cosa c&apos;è dentro</span>}</span><span className="shrink-0 tabular-nums text-ink"><b className="font-semibold">{eur(v.valore)}</b> <span className="text-xs text-ink-muted">{pct(v.valore, tot)}</span></span></>;
              const dentro = v.dentro ?? [], altro = Math.round((v.valore - dentro.reduce((t, d) => t + d.valore, 0)) * 100) / 100;
              return (
                <li key={v.chiave} className="border-b border-line/50 last:border-0">
                  {v.dentro ? <button type="button" aria-expanded={aperta === v.chiave} onClick={() => setAperta(aperta === v.chiave ? null : v.chiave)} className="flex w-full items-center justify-between gap-3 py-1.5 text-left hover:text-brand">{riga}</button> : <div className="flex items-center justify-between gap-3 py-1.5">{riga}</div>}
                  {v.dentro && aperta === v.chiave && (
                    <div className="mb-2 ml-[18px] rounded-control bg-surface px-3 py-2">
                      {dentro.length === 0 ? <p className="text-xs text-ink-muted">Di questo mese il dettaglio non c&apos;è: la contabilità del mese non è ancora caricata e la voce è una stima (la media degli ultimi mesi che ce l&apos;hanno).</p> : (
                        <ul className="flex flex-col text-[13px]">
                          {dentro.map((d) => <li key={d.nome} className="flex items-center justify-between gap-3 py-0.5"><span className="min-w-0 text-ink"><span className="block truncate">{d.nome}</span>{d.euro !== undefined && <span className="block text-[11px] text-ink-muted">{Math.round(d.euro).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} € {p.chiave === "media" ? "nei mesi della media" : "nel mese"}</span>}</span><span className="shrink-0 tabular-nums"><b className="font-semibold">{eur(d.valore)}</b> <span className="text-xs text-ink-muted">{pct(d.valore, tot)}</span></span></li>)}
                          {Math.abs(altro) >= 0.05 && <li className="flex items-center justify-between gap-3 py-0.5 text-ink-muted"><span>Senza dettaglio (mesi stimati, arrotondamenti)</span><span className="tabular-nums">{eur(altro)}</span></li>}
                        </ul>
                      )}
                      <p className="mt-1 text-xs text-ink-muted">{dentro.length > 0 && `A destra gli euro per ${per} e il peso sul costo di ${cosa}; sotto ogni nome gli euro spesi.`}{fornitori && <> <Link className="underline" href={fornitori}>Vedi i fornitori uno per uno</Link>.</>}</p>
                    </div>
                  )}
                </li>
              );
            })}
            <li className="flex items-center justify-between gap-3 border-t-2 border-line py-1.5 font-semibold"><span>Costo di {cosa}</span><span className="tabular-nums">{eur(tot)} <span className="text-xs font-normal text-ink-muted">100%</span></span></li>
          </ul>
          {p.nota && <p className="mt-1 text-xs text-ink-muted">{p.nota}</p>}
        </figure>
      )}
    </div>
  );
}
