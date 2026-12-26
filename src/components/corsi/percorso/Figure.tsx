/**
 * Le infografiche delle fermate (numeri grandi, barre, quote a confronto, passi): HTML semplice, niente librerie.
 * Il testo non prende mai il colore della barra; una barra in evidenza ha il colore del sito, le altre sono grigie.
 */
import type { Figura, NumeroGrande, Tono } from "@/domain/corsi/percorso";

const TONO: Record<Tono, string> = { male: "text-danger", bene: "text-ok", neutro: "text-ink" };
const it = (n: number) => n.toLocaleString("it-IT", { useGrouping: "always" });

function Numeri({ titolo, numeri }: { titolo?: string; numeri: NumeroGrande[] }) {
  return (
    <figure className="flex flex-col gap-2">
      {titolo && <figcaption className="text-sm font-semibold">{titolo}</figcaption>}
      <div className={`grid grid-cols-2 gap-2 ${numeri.length >= 4 ? "md:grid-cols-4" : numeri.length === 3 ? "md:grid-cols-3" : ""}`}>
        {numeri.map((n) => (
          <div key={n.etichetta} className="rounded-control border border-line bg-surface p-3">
            <div className={`text-[28px] font-semibold leading-tight tracking-tight ${TONO[n.tono ?? "neutro"]}`}>{n.valore}</div>
            <div className="text-sm font-medium">{n.etichetta}</div>
            {n.nota && <div className="mt-0.5 text-xs text-ink-muted">{n.nota}</div>}
          </div>
        ))}
      </div>
    </figure>
  );
}

function Barre({ titolo, unita, barre, nota }: Extract<Figura, { tipo: "barre" }>) {
  const max = Math.max(1, ...barre.map((b) => b.valore));
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-semibold">{titolo}{unita ? <span className="font-normal text-ink-muted"> · {unita}</span> : null}</figcaption>
      <ul className="flex flex-col gap-1.5">
        {barre.map((b, i) => (
          <li key={`${b.nome}${i}`} className="grid grid-cols-[minmax(0,42%)_1fr_auto] items-center gap-2 text-sm">
            <span className={b.evidenzia ? "font-semibold" : ""}>{b.nome}{b.nota ? <span className="text-xs font-normal text-ink-muted"> ({b.nota})</span> : null}</span>
            <span className="h-3 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
              <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (b.valore / max) * 100)}%`, background: b.evidenzia ? "var(--color-brand)" : "var(--color-ink-faint)" }} />
            </span>
            <span className="w-12 text-right font-mono text-sm">{it(b.valore)}</span>
          </li>
        ))}
      </ul>
      {nota && <p className="text-xs text-ink-muted">{nota}</p>}
    </figure>
  );
}

function Quote({ titolo, quote, nota }: Extract<Figura, { tipo: "quote" }>) {
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-sm font-semibold">{titolo}</figcaption>
      {quote.map((q) => (
        <div key={q.nome} className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2"><span className="text-[28px] font-semibold leading-none">{q.pct}%</span><span className="text-sm">{q.nome}</span><span className="ml-auto text-xs text-ink-muted">{q.nota}</span></div>
          <div className="h-4 overflow-hidden rounded-full bg-surface-sunken" role="img" aria-label={`${q.pct}% ${q.nome}`}><div className="h-full rounded-full" style={{ width: `${q.pct}%`, background: "var(--color-brand)" }} /></div>
        </div>
      ))}
      {nota && <p className="text-xs text-ink-muted">{nota}</p>}
    </figure>
  );
}

function Passi({ titolo, passi }: Extract<Figura, { tipo: "passi" }>) {
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-semibold">{titolo}</figcaption>
      <ol className="flex flex-col gap-2">
        {passi.map((p, i) => (
          <li key={p.titolo} className="flex gap-3 rounded-control border border-line bg-surface p-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-ink-inverse" style={{ background: "var(--color-brand)" }}>{i + 1}</span>
            <span className="text-sm"><b>{p.titolo}.</b> {p.testo}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** Una figura scritta nella fermata. Le figure «sito» (dati letti dal database) le disegna DatiDelSito. */
export function FiguraStatica({ f }: { f: Exclude<Figura, { tipo: "sito" }> }) {
  if (f.tipo === "numeri") return <Numeri titolo={f.titolo} numeri={f.numeri} />;
  if (f.tipo === "barre") return <Barre {...f} />;
  if (f.tipo === "quote") return <Quote {...f} />;
  return <Passi {...f} />;
}
