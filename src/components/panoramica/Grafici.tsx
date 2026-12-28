"use client";

import Link from "next/link";
import { useState } from "react";
import { corto, tacche } from "@/domain/panoramica";
import { fmt, type Formato } from "./formati";
import { COLORI, SERIE } from "./colori";

/**
 * Grafici delle panoramiche (titolare 16/12/2026). Regole, uguali per tutti:
 * - ogni grafico risponde a una domanda scritta nel suo titolo, e sotto ha «Vedi i numeri» con la stessa cosa in tabella;
 * - i colori sono una serie sola, provata per chi non distingue i colori (blu, arancio, verde acqua, giallo, rosa, verde);
 *   i testi restano nei colori del testo, mai nel colore della serie;
 * - un mese parziale o stimato si disegna diverso (pallino vuoto, tratto tratteggiato) e non si collega come un mese pieno;
 * - un dato che manca resta vuoto: mai una barra a zero;
 * - un asse solo per grafico; passando sopra (o toccando) si leggono i valori.
 */
const GRIGLIA = "#e7e9ee";

export type { Formato } from "./formati";
const asse = (x: number, f: Formato) => (f === "pct" ? `${x.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%` : corto(x, f === "euro" || f === "euro2" || f === "euro3"));

type CellaTabella = string | number | null;
type DatiTabella = {
  colonne: string[]; righe: CellaTabella[][]; nota?: string; /** la riga dei totali, in fondo */ totale?: CellaTabella[];
  /** come scrivere i numeri di ogni colonna (null = così com'è) */ formati?: (Formato | null)[];
  /** il nome del file Excel, senza estensione: dice cosa c'è dentro */ file?: string;
};

/**
 * «Scarica in Excel»: i numeri di un grafico o di una tabella in un file, una riga per dato e il totale in fondo
 * (titolare 21/12/2026: «con la possibilità di esportare i dati»). Il file nasce nel browser, al momento.
 */
export function ScaricaExcel({ colonne, righe, nota, totale, totali, formati, file, testo = "Scarica in Excel" }: DatiTabella & { testo?: string; /** al posto di `totale`, quando Amazon e GLS hanno ognuno la sua riga */ totali?: CellaTabella[][] }) {
  const [stato, setStato] = useState<"" | "attesa" | "errore">("");
  const scarica = async () => {
    setStato("attesa");
    try { await (await import("@/lib/xlsxTabella")).scaricaTabella({ file: file ?? colonne.slice(0, 3).join(" "), colonne, righe, totale, totali, formati, nota }); setStato(""); }
    catch { setStato("errore"); }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2 print:hidden">
      <button type="button" onClick={scarica} disabled={stato === "attesa"} className="inline-flex min-h-9 items-center rounded-control border border-[#d5dbe3] bg-surface-raised px-3 text-xs font-semibold text-ink hover:border-brand hover:text-brand">{stato === "attesa" ? "Preparo il file…" : testo}</button>
      {stato === "errore" && <span role="alert" className="text-xs text-danger">Non sono riuscito a preparare il file: riprova.</span>}
    </span>
  );
}

/**
 * La stessa cosa del grafico, in tabella: si apre sotto ogni grafico, e si scarica in Excel. Con `formati` i numeri si
 * scrivono come nel grafico e in Excel restano numeri.
 */
export function VediNumeri({ colonne, righe, nota, totale, formati, file }: DatiTabella) {
  const cella = (c: CellaTabella, j: number) => (c === null ? "—" : typeof c === "number" && formati?.[j] ? fmt(c, formati[j]!) : c);
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer select-none text-xs font-semibold text-brand hover:underline">Vedi i numeri</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm" data-tabella-intera>
          <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">{colonne.map((c, i) => <th key={c} className={`py-1.5 pr-3 font-semibold ${i ? "text-right" : ""}`}>{c}</th>)}</tr></thead>
          <tbody>{righe.map((r, i) => <tr key={i} className="border-b border-line/60">{r.map((c, j) => <td key={j} className={`py-1.5 pr-3 ${j ? "text-right tabular-nums" : "font-medium"}`}>{cella(c, j)}</td>)}</tr>)}</tbody>
          {totale && <tfoot><tr className="border-t-2 border-line font-semibold">{totale.map((c, j) => <td key={j} className={`py-1.5 pr-3 ${j ? "text-right tabular-nums" : ""}`}>{cella(c, j)}</td>)}</tr></tfoot>}
        </table>
      </div>
      {nota && <p className="mt-1.5 text-xs text-ink-muted">{nota}</p>}
      <p className="mt-2"><ScaricaExcel colonne={colonne} righe={righe} nota={nota} totale={totale} formati={formati} file={file} /></p>
    </details>
  );
}

export function Legenda({ voci }: { voci: { nome: string; colore: string; forma?: "linea" | "tratto" | "quadro" | "segno" | "vuoto" }[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
      {voci.map((v) => (
        <span key={v.nome} className="inline-flex items-center gap-1.5">
          {v.forma === "linea" || v.forma === "tratto" ? <svg width="18" height="8" aria-hidden><line x1="0" x2="18" y1="4" y2="4" stroke={v.colore} strokeWidth="2" strokeDasharray={v.forma === "tratto" ? "4 3" : undefined} /></svg>
            : v.forma === "segno" ? <span aria-hidden className="inline-block h-3.5 w-[3px] rounded-sm" style={{ background: v.colore }} />
              : v.forma === "vuoto" ? <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full border-2 bg-white" style={{ borderColor: v.colore }} />
                : <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: v.colore }} />}
          {v.nome}
        </span>
      ))}
    </div>
  );
}

// ───────────────────────── andamento per mese (linee) ─────────────────────────

export type PuntoMese = { chiave: string; etichetta: string; nome: string; /** false = mese parziale o con dati mancanti: non si collega come un mese pieno */ pieno: boolean; nota?: string };
export type SerieLinea = { nome: string; colore: string; valori: (number | null)[]; /** quali mesi sono pieni per questa serie, se non sono quelli del grafico (es. l'anno prima, che è già chiuso). Senza, valgono i mesi del grafico */ pieni?: boolean[] };

/**
 * Andamento mese per mese di una o più serie sullo stesso asse. I mesi non pieni hanno il pallino vuoto e il tratto
 * tratteggiato; dove il valore manca la linea si interrompe. Passando sopra un mese si leggono tutti i valori.
 */
export function LineeMese({ mesi, serie, formato, descrizione, extra, altezza = 240, daZero = true, vaiA, scelto }: {
  mesi: PuntoMese[]; serie: SerieLinea[]; formato: Formato; descrizione: string;
  /** righe in più nel riquadro che compare passando sopra (es. il margine): una per mese */
  extra?: { nome: string; valori: (string | null)[] }[]; altezza?: number;
  /** false = l'asse non parte da zero (linee lontane dallo zero: si vede meglio il movimento); lo dice una riga sotto */
  daZero?: boolean;
  /** indirizzo da aprire toccando un mese, con {mese} al posto del mese (AAAA-MM): il mese scelto guida il resto della pagina */
  vaiA?: string;
  /** il mese scelto adesso (AAAA-MM): resta segnato con una fascia */
  scelto?: string | null;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const tutti = serie.flatMap((s) => s.valori).filter((x): x is number => x !== null);
  if (!tutti.length || !mesi.length) return <p className="text-sm text-ink-muted">Qui manca il dato.</p>;
  const tk = tacche(Math.min(...tutti), Math.max(...tutti), 4, daZero);
  const lo = tk[0], hi = tk[tk.length - 1], n = mesi.length;
  const x = (i: number) => ((i + 0.5) / n) * 100, y = (v: number) => (1 - (v - lo) / (hi - lo || 1)) * 100;
  const pieno = (s: SerieLinea, i: number) => s.pieni?.[i] ?? mesi[i].pieno;
  const tratti = (s: SerieLinea) => {
    const out: { d: string; pieno: boolean }[] = [];
    for (let i = 1; i < n; i++) { const a = s.valori[i - 1], b = s.valori[i]; if (a === null || b === null) continue; out.push({ d: `M${x(i - 1)},${y(a)} L${x(i)},${y(b)}`, pieno: pieno(s, i - 1) && pieno(s, i) }); }
    return out;
  };
  const muovi = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setSel(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)))); };
  const iScelto = scelto ? mesi.findIndex((m) => m.chiave === scelto) : -1;
  // con i collegamenti per mese ci si muove con Tab (il fuoco e il mese segnato restano insieme); le frecce solo senza
  const tasto = (e: React.KeyboardEvent) => { if (vaiA) return; if (e.key === "ArrowRight") setSel((s) => Math.min(n - 1, (s ?? -1) + 1)); else if (e.key === "ArrowLeft") setSel((s) => Math.max(0, (s ?? n) - 1)); else if (e.key === "Escape") setSel(null); };
  const ogni = n > 8 ? 1 : 1;
  return (
    <figure className="m-0">
      <Legenda voci={[...serie.map((s) => ({ nome: s.nome, colore: s.colore, forma: "linea" as const })), ...(mesi.some((m) => !m.pieno) ? [{ nome: "mese parziale o con dati mancanti", colore: "#8a95a5", forma: "vuoto" as const }] : [])]} />
      <div className="relative select-none" style={{ height: altezza }}>
        {/* asse dei valori */}
        <div className="absolute inset-y-0 left-0 w-12" style={{ top: 8, bottom: 26 }} aria-hidden>
          {tk.map((t) => <span key={t} className="absolute right-2 -translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-ink-muted" style={{ top: `${y(t)}%` }}>{asse(t, formato)}</span>)}
        </div>
        <div role={vaiA ? "group" : "img"} aria-label={vaiA ? `${descrizione}. Tocca un mese per scegliere il mese della pagina.` : descrizione} tabIndex={vaiA ? -1 : 0} onKeyDown={tasto} onPointerMove={muovi} onPointerDown={muovi} onPointerLeave={() => setSel(null)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSel(null); }}
          className={`absolute right-1 ${vaiA ? "cursor-pointer" : "cursor-crosshair"} rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/40`} style={{ left: 48, top: 8, bottom: 26, touchAction: "pan-y" }}>
          {iScelto >= 0 && <span aria-hidden className="absolute inset-y-0 rounded-sm bg-brand-light" style={{ left: `${(iScelto / n) * 100}%`, width: `${100 / n}%` }} />}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {tk.map((t) => <line key={t} x1="0" x2="100" y1={y(t)} y2={y(t)} stroke={t === 0 && lo < 0 ? "#8a95a5" : GRIGLIA} strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
            {serie.map((s) => tratti(s).map((t, i) => <path key={`${s.nome}${i}`} d={t.d} fill="none" stroke={s.colore} strokeWidth="2" strokeLinecap="round" strokeDasharray={t.pieno ? undefined : "5 4"} opacity={t.pieno ? 1 : 0.75} vectorEffect="non-scaling-stroke" />))}
          </svg>
          {sel !== null && <span aria-hidden className="absolute inset-y-0 w-px bg-ink-faint/60" style={{ left: `${x(sel)}%` }} />}
          {serie.map((s) => s.valori.map((v, i) => v === null ? null : (
            <span key={`${s.nome}${i}`} aria-hidden className="absolute rounded-full" style={{ left: `${x(i)}%`, top: `${y(v)}%`, width: sel === i ? 11 : 8, height: sel === i ? 11 : 8, transform: "translate(-50%,-50%)", background: pieno(s, i) ? s.colore : "#fff", border: pieno(s, i) ? "none" : `2px solid ${s.colore}`, boxShadow: "0 0 0 2px #fff" }} />
          )))}
          {/* un collegamento vero per ogni mese con dati: tocco, clic, tastiera, «apri in un'altra scheda» */}
          {vaiA && mesi.map((m, i) => (serie.some((s) => s.valori[i] !== null) ? <Link key={m.chiave} href={vaiA.replace("{mese}", m.chiave)} scroll={false} aria-label={`Vedi ${m.nome} in tutta la pagina`} aria-current={iScelto === i ? "true" : undefined} onFocus={() => setSel(i)} className="absolute inset-y-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/50" style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%` }} /> : null))}
          {sel !== null && (
            <div className="pointer-events-none absolute z-10 w-max max-w-[240px] rounded-control border border-line bg-surface-raised px-3 py-2 text-xs shadow-lift" style={x(sel) > 55 ? { right: `${100 - x(sel) + 3}%`, top: 0 } : { left: `${x(sel) + 3}%`, top: 0 }}>
              <div className="mb-1 font-semibold text-ink">{mesi[sel].nome}</div>
              {serie.map((s) => <div key={s.nome} className="flex items-center justify-between gap-4"><span className="inline-flex items-center gap-1.5 text-ink-muted"><span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: s.colore }} />{s.nome}</span><b className="tabular-nums text-ink">{fmt(s.valori[sel], formato)}</b></div>)}
              {extra?.map((r) => <div key={r.nome} className="flex items-center justify-between gap-4"><span className="text-ink-muted">{r.nome}</span><b className="tabular-nums text-ink">{r.valori[sel] ?? "—"}</b></div>)}
              {mesi[sel].nota && <div className="mt-1 max-w-[220px] text-xs leading-snug text-warn">{mesi[sel].nota}</div>}
              {vaiA && sel !== iScelto && <div className="mt-1 text-[11px] text-brand">Tocca per vedere questo mese</div>}
            </div>
          )}
        </div>
        {/* mesi */}
        <div className="absolute bottom-0 right-1 h-5" style={{ left: 48 }} aria-hidden>
          {mesi.map((m, i) => (i % ogni === 0 ? <span key={m.chiave} className={`absolute -translate-x-1/2 text-[11px] ${sel === i || iScelto === i ? "font-semibold text-ink" : "text-ink-muted"}`} style={{ left: `${x(i)}%` }}>{m.etichetta}</span> : null))}
        </div>
      </div>
      {!daZero && lo > 0 && <p className="mt-1 text-xs text-ink-muted">L&apos;asse non parte da zero.</p>}
    </figure>
  );
}

// ───────────────────────── classifica (barre orizzontali) ─────────────────────────

export type RigaBarra = { nome: string; valore: number | null; nota?: string; href?: string; /** scritta piccola a destra del valore */ dopo?: string; spento?: boolean };

/**
 * Una barra per riga, tutte sulla stessa base: per confrontare le DS tra loro. I valori negativi vanno a sinistra dello
 * zero, in rosso. `riferimento` disegna una linea tratteggiata con il suo nome e valore (media, soglia). Chi non ha il
 * dato resta senza barra, con scritto che manca.
 */
export function BarreClassifica({ righe, formato, descrizione, riferimento, colore = COLORI.blu, largoValore = 92, largoNome = 56, nomeSopra = false }: {
  righe: RigaBarra[]; formato: Formato; descrizione: string; riferimento?: { valore: number; nome: string }; colore?: string;
  /** larghezza in pixel della colonna dei valori su PC (sul telefono resta 92): più larga se sotto il valore c'è una scritta lunga */
  largoValore?: number;
  /** larghezza in pixel della colonna dei nomi (56 basta per una DS) */
  largoNome?: number;
  /** nomi lunghi: il nome sta su una riga sua, sopra la barra (senza linea di riferimento) */
  nomeSopra?: boolean;
}) {
  const val = righe.map((r) => r.valore).filter((x): x is number => x !== null);
  if (!val.length) return <p className="text-sm text-ink-muted">Qui manca il dato.</p>;
  const hi = Math.max(0, ...val, riferimento?.valore ?? 0), lo = Math.min(0, ...val, riferimento?.valore ?? 0);
  const amp = hi - lo || 1, zero = ((0 - lo) / amp) * 100;
  const riga = (r: RigaBarra) => {
    const w = r.valore === null ? 0 : (Math.abs(r.valore) / amp) * 100, neg = (r.valore ?? 0) < 0;
    const dentro = (
      <>
        <span className="w-[var(--ln)] shrink-0 truncate text-sm font-semibold text-ink">{r.nome}</span>
        <span className="relative h-6 flex-1">
          {r.valore !== null && <span aria-hidden className="absolute top-1/2 h-4 -translate-y-1/2" style={{ left: neg ? `${zero - w}%` : `${zero}%`, width: `max(${w}%, 2px)`, background: r.spento ? COLORI.grigio : neg ? COLORI.rosso : colore, borderRadius: neg ? "4px 0 0 4px" : "0 4px 4px 0" }} />}
          {lo < 0 && <span aria-hidden className="absolute inset-y-0 w-px bg-ink-faint" style={{ left: `${zero}%` }} />}
        </span>
        <span className="w-[92px] shrink-0 text-right text-sm tabular-nums text-ink sm:w-[var(--lv)]">{r.valore === null ? <span className="text-ink-faint">manca</span> : <b className="font-semibold">{fmt(r.valore, formato)}</b>}{r.dopo && <span className="block text-xs font-normal leading-tight text-ink-muted sm:whitespace-nowrap">{r.dopo}</span>}</span>
      </>
    );
    if (nomeSopra) {
      const sopra = (
        <>
          {/* la scritta piccola sta accanto al nome, non accanto alla barra: se no accorcia la barra e la classifica si legge storta */}
          <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-sm font-medium leading-snug text-ink">{r.nome}</span>{r.dopo && <span className="shrink-0 text-xs text-ink-muted">{r.dopo}</span>}</span>
          <span className="mt-0.5 flex items-center gap-3">
            <span className="relative h-5 flex-1">{r.valore !== null && <span aria-hidden className="absolute left-0 top-1/2 h-3.5 -translate-y-1/2" style={{ width: `max(${w}%, 2px)`, background: r.spento ? COLORI.grigio : colore, borderRadius: "0 4px 4px 0" }} />}</span>
            <span className="min-w-[4.25rem] shrink-0 text-right text-sm tabular-nums text-ink">{r.valore === null ? <span className="text-ink-faint">manca</span> : <b className="font-semibold">{fmt(r.valore, formato)}</b>}</span>
          </span>
        </>
      );
      const c2 = "block rounded-control px-2 py-1.5 transition-colors hover:bg-surface-sunken";
      return r.href ? <Link key={r.nome} href={r.href} title={r.nota} className={c2}>{sopra}</Link> : <div key={r.nome} title={r.nota} className={c2}>{sopra}</div>;
    }
    const cls = "flex items-center gap-3 rounded-control px-2 py-1 transition-colors hover:bg-surface-sunken";
    return r.href ? <Link key={r.nome} href={r.href} title={r.nota} className={cls}>{dentro}</Link> : <div key={r.nome} title={r.nota} className={cls}>{dentro}</div>;
  };
  return (
    <figure className="m-0" role={righe.some((r) => r.href) ? "group" : "img"} aria-label={descrizione} style={{ "--lv": `${largoValore}px`, "--ln": `${largoNome}px` } as React.CSSProperties}>
      <div className="relative flex flex-col gap-0.5">
        {righe.map(riga)}
        {riferimento && !nomeSopra && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-[calc(0.5rem+var(--ln)+0.75rem)] right-[calc(0.5rem+92px+0.75rem)] sm:right-[calc(0.5rem+var(--lv)+0.75rem)]">
            <span className="absolute inset-y-0 border-l-[1.5px] border-dashed border-ink-muted" style={{ left: `${((riferimento.valore - lo) / amp) * 100}%` }} />
          </span>
        )}
      </div>
      {riferimento && <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted"><svg width="14" height="10" aria-hidden><line x1="7" x2="7" y1="0" y2="10" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 2" /></svg>{riferimento.nome}: <b className="font-semibold text-ink">{fmt(riferimento.valore, formato)}</b></p>}
    </figure>
  );
}

// ───────────────────────── barre a pezzi (una per riga, con un segno) ─────────────────────────

export type RigaPezzi = { nome: string; parti: (number | null)[]; /** il dato non si è letto: in punta «—», non zero e non la sola parte che c'è */ manca?: boolean; segno?: number | null; href?: string; nota?: string; dopo?: string };

/**
 * Una barra per riga divisa in pezzi (es. furgoni attivi, sostitutivi, in officina), con il totale in punta e, se serve,
 * un segno scuro su un valore da confrontare (es. la rotta massima): se la barra arriva oltre il segno, basta.
 */
export function BarrePezzi({ righe, serie, segnoNome, descrizione, formato = "numero", largoNome = 56 }: { righe: RigaPezzi[]; serie: { nome: string; colore: string }[]; segnoNome?: string; descrizione: string; formato?: Formato; largoNome?: number }) {
  const tot = (r: RigaPezzi) => r.parti.reduce<number>((a, p) => a + (p ?? 0), 0);
  const max = Math.max(1, ...righe.map((r) => Math.max(tot(r), r.segno ?? 0)));
  return (
    <figure className="m-0" role={righe.some((r) => r.href) ? "group" : "img"} aria-label={descrizione}>
      <Legenda voci={[...serie.map((s) => ({ ...s, forma: "quadro" as const })), ...(segnoNome ? [{ nome: segnoNome, colore: "#10213a", forma: "segno" as const }] : [])]} />
      <div className="flex flex-col gap-0.5">
        {righe.map((r) => {
          const dentro = (
            <>
              <span className="shrink-0 truncate text-sm font-semibold text-ink" style={{ width: largoNome }}>{r.nome}</span>
              <span className="relative h-6 flex-1">
                <span className="absolute inset-y-0 left-0 flex items-center gap-[2px]" style={{ width: `${(tot(r) / max) * 100}%` }}>
                  {r.parti.map((p, i) => (p ? <span key={i} aria-hidden className="h-4" style={{ flexGrow: p, flexBasis: 0, minWidth: 2, background: serie[i].colore, borderRadius: i === r.parti.reduce<number>((u, q, j) => (q ? j : u), 0) ? "0 4px 4px 0" : 0 }} /> : null))}
                </span>
                {r.segno !== null && r.segno !== undefined && <span aria-hidden className="absolute top-0 h-6 w-[3px] -translate-x-1/2 rounded-sm bg-ink" style={{ left: `${(r.segno / max) * 100}%`, boxShadow: "0 0 0 2px #fff" }} />}
              </span>
              <span className="w-[92px] shrink-0 text-right text-sm tabular-nums text-ink"><b className="font-semibold">{r.manca ? "—" : fmt(tot(r), formato)}</b>{r.dopo && <span className="block text-xs font-normal leading-tight text-ink-muted">{r.dopo}</span>}</span>
            </>
          );
          const titolo = r.nota ?? `${r.nome}: ${serie.map((s, i) => `${s.nome} ${fmt(r.parti[i], formato)}`).join(", ")}${segnoNome && r.segno !== null && r.segno !== undefined ? `; ${segnoNome} ${fmt(r.segno, formato)}` : ""}`;
          const cls = "flex items-center gap-3 rounded-control px-2 py-1 transition-colors hover:bg-surface-sunken";
          return r.href ? <Link key={r.nome} href={r.href} title={titolo} className={cls}>{dentro}</Link> : <div key={r.nome} title={titolo} className={cls}>{dentro}</div>;
        })}
      </div>
    </figure>
  );
}

// ───────────────────────── un intero diviso in parti ─────────────────────────

/** Un totale diviso in poche parti (al più 6): una barra alta, la percentuale scritta dove ci sta, e sotto nomi e valori. */
export function BarraParti({ parti, formato, descrizione }: { parti: { nome: string; valore: number; href?: string }[]; formato: Formato; descrizione: string }) {
  const tot = parti.reduce((a, p) => a + p.valore, 0);
  if (!tot) return <p className="text-sm text-ink-muted">Qui manca il dato.</p>;
  const scuro = (c: string) => c === COLORI.giallo;
  return (
    <figure className="m-0">
      <div className="flex h-9 w-full gap-[2px] overflow-hidden rounded-[5px]" role="img" aria-label={descrizione}>
        {parti.map((p, i) => { const q = p.valore / tot; return <span key={p.nome} title={`${p.nome}: ${fmt(p.valore, formato)} (${fmt(q * 100, "pct")})`} className="flex items-center justify-center text-[12px] font-semibold tabular-nums" style={{ flexGrow: p.valore, flexBasis: 0, minWidth: 3, background: SERIE[i % SERIE.length], color: scuro(SERIE[i % SERIE.length]) ? "#0b0b0b" : "#fff" }}>{q >= 0.09 ? `${Math.round(q * 100)}%` : ""}</span>; })}
      </div>
      <ul className="mt-3 flex flex-col gap-0.5 text-sm">
        {parti.map((p, i) => {
          const dentro = <><span className="inline-flex min-w-0 items-center gap-2 text-ink"><span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: SERIE[i % SERIE.length] }} /><span className="truncate">{p.nome}</span></span><span className="shrink-0 tabular-nums text-ink"><b className="font-semibold">{fmt(p.valore, formato)}</b> <span className="text-xs text-ink-muted">{fmt((p.valore / tot) * 100, "pct")}</span></span></>;
          return <li key={p.nome}>{p.href ? <Link href={p.href} className="flex items-center justify-between gap-3 rounded-control px-1 py-0.5 hover:bg-surface-sunken">{dentro}</Link> : <span className="flex items-center justify-between gap-3 px-1 py-0.5">{dentro}</span>}</li>;
        })}
      </ul>
    </figure>
  );
}

// ───────────────────────── colonne (poche settimane o mesi) ─────────────────────────

/** Colonne impilate su pochi periodi (es. persone in busta per mese: SIC e STD). Il totale sta sopra la colonna. */
export function ColonnePezzi({ periodi, serie, descrizione, altezza = 200, formato = "numero" }: { periodi: { chiave: string; etichetta: string; nome: string; parti: (number | null)[]; pieno?: boolean; /** perché il periodo non è pieno (di base: «manca un gruppo») */ nota?: string }[]; serie: { nome: string; colore: string }[]; descrizione: string; altezza?: number; /** come scrivere i valori (di base numeri interi) */ formato?: Formato }) {
  const [sel, setSel] = useState<number | null>(null);
  const tot = (p: { parti: (number | null)[] }) => p.parti.reduce<number>((a, x) => a + (x ?? 0), 0);
  const max = Math.max(1, ...periodi.map(tot));
  const tk = tacche(0, max, 3), hi = tk[tk.length - 1];
  // sopra la colonna c'è poco posto: gli euro si scrivono interi e senza «€» (l'unità è sull'asse, il valore preciso al tocco)
  const sopra = (x: number) => (formato === "euro" || formato === "euro2" || formato === "euro3" ? fmt(x, "numero") : fmt(x, formato));
  if (!periodi.length) return <p className="text-sm text-ink-muted">Qui manca il dato.</p>;
  return (
    <figure className="m-0">
      <Legenda voci={serie.map((s) => ({ ...s, forma: "quadro" as const }))} />
      <div className="relative" style={{ height: altezza }} role="img" aria-label={descrizione}>
        <div className="absolute left-0 w-12" style={{ top: 18, bottom: 24 }} aria-hidden>{tk.map((t) => <span key={t} className="absolute right-2 translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-ink-muted" style={{ bottom: `${(t / hi) * 100}%` }}>{asse(t, formato)}</span>)}</div>
        <div className="absolute right-0" style={{ left: 48, top: 18, bottom: 24 }}>
          {tk.map((t) => <span key={t} aria-hidden className="absolute inset-x-0 border-t" style={{ bottom: `${(t / hi) * 100}%`, borderColor: GRIGLIA }} />)}
          <div className="absolute inset-0 flex items-end">
            {periodi.map((p, i) => (
              <div key={p.chiave} className="relative flex h-full flex-1 flex-col items-center justify-end" onPointerEnter={() => setSel(i)} onPointerLeave={() => setSel(null)} onPointerDown={() => setSel(i)}>
                {tot(p) > 0 && p.pieno !== false && <span className={`mb-0.5 whitespace-nowrap text-[11px] tabular-nums ${sel === i || i === periodi.length - 1 ? "font-semibold text-ink" : "text-ink-muted"} ${periodi.length > 8 && sel !== i && i !== periodi.length - 1 ? "hidden sm:inline" : ""}`}>{sopra(tot(p))}</span>}
                <span className="flex w-full max-w-[24px] flex-col-reverse gap-[2px]" style={{ height: `${(tot(p) / hi) * 100}%`, opacity: p.pieno === false ? 0.55 : 1 }}>
                  {p.parti.map((x, j) => (x ? <span key={j} aria-hidden style={{ flexGrow: x, flexBasis: 0, minHeight: 2, background: serie[j].colore, borderRadius: j === p.parti.reduce<number>((u, q, k) => (q ? k : u), 0) ? "4px 4px 0 0" : 0 }} /> : null))}
                </span>
                {sel === i && (
                  <div className={`pointer-events-none absolute top-0 z-10 w-max rounded-control border border-line bg-surface-raised px-3 py-2 text-xs shadow-lift ${i > periodi.length / 2 ? "right-1/2" : "left-1/2"}`}>
                    <div className="mb-1 font-semibold text-ink">{p.nome}</div>
                    {p.pieno === false && <div className="mb-1 max-w-[200px] text-xs leading-snug text-warn">{p.nota ?? "Manca un gruppo: il totale non si legge."}</div>}
                    {serie.map((s, j) => <div key={s.nome} className="flex items-center justify-between gap-4"><span className="inline-flex items-center gap-1.5 text-ink-muted"><span aria-hidden className="inline-block h-2 w-2 rounded-[2px]" style={{ background: s.colore }} />{s.nome}</span><b className="tabular-nums text-ink">{p.parti[j] == null ? "—" : fmt(p.parti[j]!, formato)}</b></div>)}
                    {p.pieno !== false && tot(p) > 0 && serie.length > 1 && <div className="mt-1 flex items-center justify-between gap-4 border-t border-line pt-1"><span className="text-ink-muted">Totale</span><b className="tabular-nums text-ink">{fmt(tot(p), formato)}</b></div>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="absolute bottom-0 right-0 flex h-5" style={{ left: 48 }} aria-hidden>{periodi.map((p, i) => <span key={p.chiave} className={`flex min-w-0 flex-1 whitespace-nowrap text-[11px] ${i === periodi.length - 1 && periodi.length > 12 ? "justify-end" : "justify-center"} ${sel === i ? "font-semibold text-ink" : "text-ink-muted"}`}>{p.etichetta}</span>)}</div>
      </div>
    </figure>
  );
}

/**
 * Colonne affiancate: per ogni periodo una colonna per serie, una accanto all'altra (per esempio forecast e rotte di ogni giorno).
 * Un valore che manca resta vuoto. Sopra ogni colonna il suo numero; passando sopra, i valori e la differenza tra le prime due serie.
 */
export function ColonneAffiancate({ periodi, serie, descrizione, altezza = 220, etichetteValori = true }: { /** con tante colonne i numeri sopra si accavallano: false = si leggono solo passando sopra o toccando */ etichetteValori?: boolean; periodi: { chiave: string; etichetta: string; nome: string; valori: (number | null)[]; nota?: string }[]; serie: { nome: string; colore: string }[]; descrizione: string; altezza?: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...periodi.flatMap((p) => p.valori.map((x) => x ?? 0)));
  const tk = tacche(0, max, 3), hi = tk[tk.length - 1];
  if (!periodi.length) return <p className="text-sm text-ink-muted">Qui manca il dato.</p>;
  return (
    <figure className="m-0">
      <Legenda voci={serie.map((s) => ({ ...s, forma: "quadro" as const }))} />
      <div className="relative" style={{ height: altezza }} role="img" aria-label={descrizione}>
        <div className="absolute left-0 w-12" style={{ top: 18, bottom: 24 }} aria-hidden>{tk.map((t) => <span key={t} className="absolute right-2 translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-ink-muted" style={{ bottom: `${(t / hi) * 100}%` }}>{asse(t, "numero")}</span>)}</div>
        <div className="absolute right-0" style={{ left: 48, top: 18, bottom: 24 }}>
          {tk.map((t) => <span key={t} aria-hidden className="absolute inset-x-0 border-t" style={{ bottom: `${(t / hi) * 100}%`, borderColor: GRIGLIA }} />)}
          <div className="absolute inset-0 flex items-end">
            {periodi.map((p, i) => {
              const [a, b] = p.valori, diff = a != null && b != null ? b - a : null;
              return (
                <div key={p.chiave} className="relative flex h-full flex-1 items-end justify-center gap-[2px] px-1" onPointerEnter={() => setSel(i)} onPointerLeave={() => setSel(null)} onPointerDown={() => setSel(i)}>
                  {p.valori.map((x, j) => (
                    <span key={j} className="flex h-full w-full max-w-[30px] flex-col items-center justify-end">
                      {x != null && (etichetteValori || sel === i) && <span className={`mb-0.5 text-[11px] tabular-nums ${sel === i ? "font-semibold text-ink" : "text-ink-muted"} ${periodi.length > 5 && sel !== i ? "hidden sm:inline" : ""}`}>{etichetteValori ? fmt(x, "numero") : ""}</span>}
                      {x != null && <span aria-hidden className="w-full" style={{ height: `${(x / hi) * 100}%`, minHeight: 2, background: serie[j].colore, borderRadius: "4px 4px 0 0" }} />}
                    </span>
                  ))}
                  {sel === i && (
                    <div className={`pointer-events-none absolute top-0 z-10 w-max rounded-control border border-line bg-surface-raised px-3 py-2 text-xs shadow-lift ${i > periodi.length / 2 ? "right-1/2" : "left-1/2"}`}>
                      <div className="mb-1 font-semibold text-ink">{p.nome}</div>
                      {serie.map((s, j) => <div key={s.nome} className="flex items-center justify-between gap-4"><span className="inline-flex items-center gap-1.5 text-ink-muted"><span aria-hidden className="inline-block h-2 w-2 rounded-[2px]" style={{ background: s.colore }} />{s.nome}</span><b className="tabular-nums text-ink">{p.valori[j] == null ? "—" : fmt(p.valori[j]!, "numero")}</b></div>)}
                      {diff != null && <div className="mt-1 flex items-center justify-between gap-4 border-t border-line pt-1"><span className="text-ink-muted">Differenza</span><b className="tabular-nums text-ink">{diff > 0 ? "+" : ""}{fmt(diff, "numero")}{a ? ` (${diff > 0 ? "+" : ""}${((diff / a) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%)` : ""}</b></div>}
                      {p.nota && <div className="mt-1 max-w-[200px] text-xs leading-snug text-ink-muted">{p.nota}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="absolute bottom-0 right-0 flex h-5" style={{ left: 48 }} aria-hidden>{periodi.map((p, i) => <span key={p.chiave} className={`flex min-w-0 flex-1 whitespace-nowrap text-[11px] ${i === periodi.length - 1 && periodi.length > 12 ? "justify-end" : "justify-center"} ${sel === i ? "font-semibold text-ink" : "text-ink-muted"}`}>{p.etichetta}</span>)}</div>
      </div>
    </figure>
  );
}

/**
 * Linee su periodi qualsiasi (giorni, settimane): per il colpo d'occhio su come una serie segue l'altra. Una serie può essere
 * tratteggiata (una stima: stesso colore del dato che prolunga). Dove il valore manca la linea si interrompe, mai a zero.
 * Da `stimaDa` in poi lo sfondo cambia: lì i numeri sono stime. Passando sopra (o toccando) si leggono i valori del periodo.
 */
export function LineeSerie({ periodi, serie, descrizione, altezza = 240, daZero = false, stimaDa, formato = "numero", differenza = true }: {
  /** `stretta` = l'etichetta sugli schermi stretti (telefono), dove ce ne stanno meno: "" = niente */
  periodi: { chiave: string; etichetta: string; stretta?: string; nome: string; nota?: string }[];
  serie: { nome: string; colore: string; valori: (number | null)[]; tratteggio?: boolean }[];
  descrizione: string; altezza?: number;
  /** false = l'asse non parte da zero: la distanza tra le linee si vede meglio; lo dice una riga sotto */
  daZero?: boolean;
  /** indice del primo periodo stimato */
  stimaDa?: number | null;
  /** come scrivere i valori (di base numeri interi); con "pct" i valori sono già in punti percentuali */
  formato?: Formato;
  /** false = niente riga «Differenza» tra le prime due serie (non ha senso tra una misura e la sua media) */
  differenza?: boolean;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const tutti = serie.flatMap((s) => s.valori).filter((v): v is number => v !== null), n = periodi.length;
  if (!tutti.length || !n) return <p className="text-sm text-ink-muted">Qui manca il dato.</p>;
  const tk = tacche(Math.min(...tutti), Math.max(...tutti), 4, daZero), lo = tk[0], hi = tk[tk.length - 1];
  const x = (i: number) => ((i + 0.5) / n) * 100, y = (v: number) => (1 - (v - lo) / (hi - lo || 1)) * 100;
  const tratti = (v: (number | null)[]) => { const out: string[] = []; for (let i = 1; i < n; i++) { const a = v[i - 1], b = v[i]; if (a !== null && b !== null) out.push(`M${x(i - 1)},${y(a)} L${x(i)},${y(b)}`); } return out.join(" "); };
  const muovi = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setSel(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)))); };
  const tasto = (e: React.KeyboardEvent) => { if (e.key === "ArrowRight") setSel((k) => Math.min(n - 1, (k ?? -1) + 1)); else if (e.key === "ArrowLeft") setSel((k) => Math.max(0, (k ?? n) - 1)); else if (e.key === "Escape") setSel(null); };
  const scelto = sel === null ? null : periodi[sel];
  const [a, b] = sel === null ? [null, null] : [serie[0]?.valori[sel] ?? null, serie[1]?.valori[sel] ?? null];
  return (
    <figure className="m-0">
      <Legenda voci={[...serie.map((s) => ({ nome: s.nome, colore: s.colore, forma: s.tratteggio ? ("tratto" as const) : ("linea" as const) })), ...(stimaDa != null ? [{ nome: "da qui in poi sono stime", colore: "#e9edf3", forma: "quadro" as const }] : [])]} />
      <div className="relative select-none" style={{ height: altezza }}>
        <div className="absolute inset-y-0 left-0 w-12" style={{ top: 8, bottom: 26 }} aria-hidden>
          {tk.map((t) => <span key={t} className="absolute right-2 -translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-ink-muted" style={{ top: `${y(t)}%` }}>{asse(t, formato)}</span>)}
        </div>
        <div role="img" aria-label={descrizione} tabIndex={0} onKeyDown={tasto} onPointerMove={muovi} onPointerDown={muovi} onPointerLeave={() => setSel(null)} onBlur={() => setSel(null)}
          className="absolute right-1 cursor-crosshair rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/40" style={{ left: 48, top: 8, bottom: 26, touchAction: "pan-y" }}>
          {stimaDa != null && stimaDa < n && <span aria-hidden className="absolute inset-y-0 right-0 rounded-sm" style={{ left: `${(stimaDa / n) * 100}%`, background: "#f3f5f8" }} />}
          {tk.map((t) => <span key={t} aria-hidden className="absolute inset-x-0 border-t" style={{ top: `${y(t)}%`, borderColor: GRIGLIA }} />)}
          {sel !== null && <span aria-hidden className="absolute inset-y-0 w-px bg-ink-muted/50" style={{ left: `${x(sel)}%` }} />}
          <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            {serie.map((s) => <path key={s.nome} d={tratti(s.valori)} fill="none" stroke={s.colore} strokeWidth={s.tratteggio ? 2 : 2.25} strokeDasharray={s.tratteggio ? "5 4" : undefined} strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
          </svg>
          {serie.map((s) => s.valori.map((v, i) => (v === null ? null : (
            <span key={`${s.nome}${i}`} aria-hidden className="absolute rounded-full" style={{ left: `${x(i)}%`, top: `${y(v)}%`, width: sel === i ? 9 : n > 30 ? 3 : 5, height: sel === i ? 9 : n > 30 ? 3 : 5, transform: "translate(-50%, -50%)", background: s.tratteggio ? "#fff" : s.colore, border: `2px solid ${s.colore}`, boxSizing: "border-box" }} />
          ))))}
          {scelto && sel !== null && (
            <div className={`pointer-events-none absolute top-0 z-10 w-max rounded-control border border-line bg-surface-raised px-3 py-2 text-xs shadow-lift ${sel > n / 2 ? "-translate-x-full" : ""}`} style={{ left: `${x(sel)}%`, marginLeft: sel > n / 2 ? -8 : 8 }}>
              <div className="mb-1 font-semibold text-ink">{scelto.nome}</div>
              {serie.map((s, j) => <div key={s.nome} className="flex items-center justify-between gap-4"><span className="inline-flex items-center gap-1.5 text-ink-muted"><svg width="14" height="6" aria-hidden><line x1="0" x2="14" y1="3" y2="3" stroke={s.colore} strokeWidth="2" strokeDasharray={s.tratteggio ? "4 3" : undefined} /></svg>{s.nome}</span><b className="tabular-nums text-ink">{s.valori[sel] == null ? "—" : fmt(s.valori[sel]!, formato)}</b></div>)}
              {differenza && a !== null && b !== null && <div className="mt-1 flex items-center justify-between gap-4 border-t border-line pt-1"><span className="text-ink-muted">Differenza</span><b className="tabular-nums text-ink">{b - a > 0 ? "+" : ""}{fmt(b - a, formato)}{a ? ` (${b - a > 0 ? "+" : ""}${(((b - a) / a) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%)` : ""}</b></div>}
              {scelto.nota && <div className="mt-1 max-w-[200px] text-xs leading-snug text-ink-muted">{scelto.nota}</div>}
            </div>
          )}
        </div>
        <div className="absolute bottom-0 right-1 flex h-5" style={{ left: 48 }} aria-hidden>{periodi.map((p, i) => <span key={p.chiave} className={`flex w-0 flex-1 justify-center overflow-visible whitespace-nowrap text-[11px] ${sel === i ? "font-semibold text-ink" : "text-ink-muted"}`}><span className="hidden sm:inline">{p.etichetta}</span><span className="sm:hidden">{p.stretta ?? p.etichetta}</span></span>)}</div>
      </div>
      {!daZero && lo > 0 && <p className="mt-1 text-xs text-ink-muted">L&apos;asse non parte da zero.</p>}
    </figure>
  );
}

// ───────────────────────── scintilla ─────────────────────────

/** Andamento in piccolo dentro un numero grande: solo la forma, senza assi; l'ultimo punto è segnato. */
export function Scintilla({ valori, colore = COLORI.blu, larghezza = 96, altezza = 28 }: { valori: (number | null)[]; colore?: string; larghezza?: number; altezza?: number }) {
  const p = valori.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== null);
  if (p.length < 2) return null;
  const lo = Math.min(...p.map((x) => x.v)), hi = Math.max(...p.map((x) => x.v)), n = valori.length;
  const X = (i: number) => 4 + (i / (n - 1)) * (larghezza - 8), Y = (v: number) => 4 + (1 - (v - lo) / (hi - lo || 1)) * (altezza - 8);
  const u = p[p.length - 1];
  return (
    <svg width={larghezza} height={altezza} viewBox={`0 0 ${larghezza} ${altezza}`} aria-hidden className="shrink-0">
      <polyline points={p.map((x) => `${X(x.i)},${Y(x.v)}`).join(" ")} fill="none" stroke={colore} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(u.i)} cy={Y(u.v)} r="3.5" fill={colore} stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

// ───────────────────────── una station tra le altre (striscia di punti) ─────────────────────────

export type RigaStriscia = {
  nome: string; /** il periodo della misura, scritto piccolo sotto il nome */ periodo?: string; formato: Formato;
  punti: { nome: string; valore: number | null }[];
  riferimento?: { nome: string; valore: number } | null;
  /** scritta a destra sotto il valore (es. «3ª più alta su 7») */
  dopo?: string | null; href?: string;
};

/**
 * Una riga per misura: tutte le station come punti sulla stessa linea, quella scelta in evidenza. Ogni riga ha la sua
 * scala (dal valore più basso al più alto, scritti ai due capi): serve a vedere dove sta una station tra le altre, non a
 * confrontare una misura con l'altra. Chi non ha il dato non ha il punto.
 */
export function StrisciaConfronto({ righe, scelto, descrizione, nomeRiferimento }: { righe: RigaStriscia[]; scelto: string; descrizione: string; nomeRiferimento?: string }) {
  if (!righe.length) return <p className="text-sm text-ink-muted">Qui manca il dato.</p>;
  return (
    <figure className="m-0" role="group" aria-label={descrizione}>
      <Legenda voci={[{ nome: scelto, colore: COLORI.blu, forma: "quadro" }, { nome: "le altre station", colore: COLORI.grigio, forma: "quadro" }, ...(nomeRiferimento ? [{ nome: nomeRiferimento, colore: "#10213a", forma: "segno" as const }] : [])]} />
      <div className="flex flex-col">
        {righe.map((r) => {
          const con = r.punti.filter((p): p is { nome: string; valore: number } => p.valore !== null);
          const mio = con.find((p) => p.nome === scelto) ?? null;
          const tutti = [...con.map((p) => p.valore), ...(r.riferimento ? [r.riferimento.valore] : [])];
          const lo = Math.min(...tutti), hi = Math.max(...tutti), amp = hi - lo;
          const X = (v: number) => `calc(8px + (100% - 16px) * ${amp ? (v - lo) / amp : 0.5})`;
          const titolo = `${r.nome}${r.periodo ? ` (${r.periodo})` : ""}: ${con.length ? [...con].sort((a, b) => b.valore - a.valore).map((p) => `${p.nome} ${fmt(p.valore, r.formato)}`).join(", ") : "nessun dato"}${r.riferimento ? `; ${r.riferimento.nome} ${fmt(r.riferimento.valore, r.formato)}` : ""}`;
          const dentro = (
            <>
              <span className="min-w-0 sm:w-[190px] sm:shrink-0"><span className="block text-sm font-semibold leading-snug text-ink">{r.nome}</span>{r.periodo && <span className="block text-[11px] leading-tight text-ink-muted">{r.periodo}</span>}</span>
              <span className="flex-1">
                <span className="relative block h-7">
                  <span aria-hidden className="absolute left-2 right-2 top-1/2 h-px bg-line" />
                  {con.length > 0 && r.riferimento && <span aria-hidden className="absolute top-1 h-5 w-[3px] -translate-x-1/2 rounded-sm bg-ink" style={{ left: X(r.riferimento.valore), boxShadow: "0 0 0 2px #fff" }} />}
                  {con.filter((p) => p.nome !== scelto).map((p) => <span key={p.nome} aria-hidden className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: X(p.valore), background: COLORI.grigio, boxShadow: "0 0 0 2px #fff" }} />)}
                  {mio && <span aria-hidden className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: X(mio.valore), background: COLORI.blu, boxShadow: "0 0 0 2px #fff" }} />}
                </span>
                {con.length > 1 && amp > 0 && <span className="flex justify-between px-1 text-[11px] tabular-nums leading-none text-ink-faint"><span>{fmt(lo, r.formato)}</span><span>{fmt(hi, r.formato)}</span></span>}
              </span>
              <span className="shrink-0 text-sm tabular-nums text-ink sm:w-[150px] sm:text-right">{mio ? <b className="font-semibold">{fmt(mio.valore, r.formato)}</b> : <span className="text-ink-faint">manca</span>}{r.dopo && <span className="ml-2 text-xs font-normal leading-tight text-ink-muted sm:ml-0 sm:block">{r.dopo}</span>}</span>
            </>
          );
          const cls = "flex flex-col gap-x-4 gap-y-1 rounded-control border-t border-line px-2 py-2.5 transition-colors first:border-t-0 hover:bg-surface-sunken sm:flex-row sm:items-center";
          return r.href ? <Link key={r.nome} href={r.href} title={titolo} className={cls}>{dentro}</Link> : <div key={r.nome} title={titolo} className={cls}>{dentro}</div>;
        })}
      </div>
    </figure>
  );
}
