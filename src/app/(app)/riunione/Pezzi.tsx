"use client";
import type { ReactNode } from "react";
import type { Pezzo } from "./sintesi";

const TONO = { su: "font-semibold text-ok", giu: "font-semibold text-danger", forte: "font-semibold" } as const;
export const Detto = ({ xs }: { xs: readonly Pezzo[] }) => <>{xs.map((x, i) => (typeof x === "string" ? x : x.t ? <span key={i} className={TONO[x.tono]}>{x.t}</span> : null))}</>;
/** La frase da leggere ad alta voce. */
export const Voce = ({ children }: { children: ReactNode }) => <p className="mt-2 text-[17px] leading-[1.38] lg:text-[18px]">{children}</p>;
export const Nota = ({ children }: { children: ReactNode }) => <p className="mt-2.5 text-[13.5px] leading-snug text-ink-muted">{children}</p>;

export function Sezione({ id, titolo, children, larga, guida }: { id: string; titolo: string; children: ReactNode; larga?: boolean; guida?: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-28 rounded-card border border-line bg-surface-raised p-3.5 lg:p-5 ${larga ? "lg:col-span-2" : ""}`}>
      <div className="flex items-start justify-between gap-2"><h2 className="text-[18px] font-semibold leading-tight">{titolo}</h2>{guida}</div>
      {children}
    </section>
  );
}
/** Pillole: una scelta sola tra poche. */
export function Scelta<T extends string>({ nome, voci, scelta, cambia, colonne }: { nome: string; voci: { id: T; nome: string }[]; scelta: T; cambia: (x: T) => void; colonne?: string }) {
  return (
    <div role="group" aria-label={nome} className="grid gap-1" style={{ gridTemplateColumns: colonne ?? `repeat(${voci.length}, minmax(0, 1fr))` }}>
      {voci.map((v) => (
        <button key={v.id} type="button" aria-pressed={v.id === scelta} onClick={() => cambia(v.id)}
          className={`min-h-[40px] rounded-control border px-0.5 text-[12.5px] font-semibold leading-tight lg:text-[14px] ${v.id === scelta ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised text-ink"}`}>{v.nome}</button>
      ))}
    </div>
  );
}

/** Il riempimento a righe di quello che è previsto: lo stesso nel grafico e nella sua legenda. */
export const TRATTEGGIO = "repeating-linear-gradient(135deg, var(--color-brand) 0 2px, transparent 2px 7px)";
export type Colonna = { id: string; sopra: string; sotto: string; ora: number | null; /** la parte già fatta di una colonna in corso */ fatto: number | null; prima: number | null; stato: "finita" | "in corso" | "prevista"; etichetta: string; parla: string; /** già fatto ma non finito: più chiaro */ tenue?: boolean };
/** Il grafico che si tocca: una colonna per settimana (o mese), accanto in grigio un anno fa. Pieno = già fatto, a righe = previsto. */
export function GraficoTocca({ colonne, scelta, tocca, nome }: { colonne: Colonna[]; scelta: string; tocca: (id: string) => void; nome: string }) {
  const max = Math.max(1, ...colonne.flatMap((c) => [c.ora ?? 0, c.prima ?? 0])), h = (v: number | null) => `${((v ?? 0) / max) * 100}%`;
  return (
    <div role="group" aria-label={nome} className="mt-2 flex items-stretch gap-0.5">
      {colonne.map((c) => {
        const su = c.id === scelta;
        return (
          <button key={c.id} type="button" aria-pressed={su} aria-label={c.parla} title={c.parla} onClick={() => tocca(c.id)}
            className={`group flex min-w-0 flex-1 flex-col rounded-t-control border-2 border-b-0 px-0.5 pb-1.5 pt-1 ${su ? "border-brand bg-brand-light" : "border-transparent hover:bg-surface-sunken"}`}>
            <span className={`-mx-1 block whitespace-nowrap text-center text-[10.5px] leading-none tracking-tight tabular-nums sm:text-[12px] lg:text-[13px] ${su ? "font-bold" : "font-medium text-ink-muted"}`}>{c.etichetta}</span>
            <span className="mt-1 flex h-[104px] w-full items-end justify-center gap-px lg:h-[150px]">
              {c.prima !== null && <span className="block w-[38%] max-w-[22px] rounded-t-[2px]" style={{ height: h(c.prima), background: "#c5cbd3" }} />}
              <span className={`relative block w-[52%] max-w-[34px] overflow-hidden rounded-t-[3px] ${c.stato === "finita" ? "bg-brand" : "border border-dashed border-brand border-b-0"}`} style={{ height: h(c.ora), opacity: c.tenue ? 0.55 : 1, ...(c.stato === "finita" ? {} : { backgroundImage: TRATTEGGIO, backgroundColor: "var(--color-brand-light)" }) }}>
                {c.stato === "in corso" && c.fatto !== null && c.ora ? <span className="absolute inset-x-0 bottom-0 bg-brand" style={{ height: `${Math.min(100, (c.fatto / c.ora) * 100)}%` }} /> : null}
              </span>
            </span>
            <span className={`mt-1.5 block text-center text-[10.5px] leading-[1.15] tracking-[-0.03em] sm:text-[12px] sm:tracking-normal lg:text-[13px] ${su ? "font-bold text-brand" : "font-semibold"}`}>{c.sopra}<span className="-mx-1 block whitespace-nowrap font-normal text-ink-muted">{c.sotto}</span></span>
          </button>
        );
      })}
    </div>
  );
}
const Colore = ({ d }: { d: Pezzo | null }) => (d === null ? null : typeof d === "string" ? <span className="text-ink-muted">{d}</span> : <span className={TONO[d.tono]}>{d.t}</span>);
/** Un numero e sotto la differenza, sempre con la parola «in più» o «in meno». */
export const Cella = ({ v, d, nota, grande }: { v: ReactNode; d?: Pezzo | null; nota?: ReactNode; grande?: boolean }) => (
  <td className={`whitespace-nowrap px-0.5 py-1.5 text-right align-top font-semibold tabular-nums last:pr-1.5 sm:px-1 ${grande ? "text-[16px] sm:text-[17px]" : "text-[15px]"}`}>{v}{(d || nota) && <span className="block text-[12px] font-medium leading-tight tracking-[-0.02em] sm:tracking-normal" data-quota>{d ? <Colore d={d} /> : <span className="whitespace-normal text-ink-muted">{nota}</span>}</span>}</td>
);
export const Th = ({ children, primo }: { children?: ReactNode; primo?: boolean }) => <th scope="col" className={`px-0.5 pb-1.5 last:pr-1.5 sm:px-1 align-bottom text-[12.5px] font-semibold leading-tight text-ink-muted ${primo ? "pl-2 text-left" : "text-right"}`}>{children}</th>;
export const Primo = ({ children, sotto }: { children: ReactNode; sotto?: ReactNode }) => <th scope="row" className="py-1.5 pl-2 pr-1 text-left align-top text-[14px] font-medium leading-tight">{children}{sotto && <span className="block text-[12px] font-normal text-ink-muted">{sotto}</span>}</th>;
