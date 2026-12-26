"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Indovina, Storia, TrovaPericolo } from "@/domain/corsi/percorso";
import { SCENE } from "./Scene";
import { erroreSalvando } from "@/lib/erroreClient";

const Titolo = ({ n, children }: { n: number; children: ReactNode }) => (
  <h2 className="flex items-center gap-2 text-[17px] font-semibold">
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-sunken text-sm font-bold">{n}</span>{children}
  </h2>
);

/** Stima un numero (o scegli tra due strade) prima di vedere la risposta. Non dà voto. */
function IndovinaMossa({ x, aperta, onFatto }: { x: Indovina; aperta: boolean; onFatto: () => void }) {
  const [v, setV] = useState(x.tipo === "numero" ? Math.round((x.min + x.max) / 2 / x.passo) * x.passo : 0);
  const [scelta, setScelta] = useState<"a" | "b" | null>(null);
  const [detto, setDetto] = useState(aperta);
  const fatto = () => { setDetto(true); onFatto(); };
  if (x.tipo === "bivio") {
    const stile = (k: "a" | "b") => (!detto ? "border-line bg-surface-raised hover:bg-surface-sunken" : k === x.giusta ? "border-ok bg-ok-soft" : scelta === k ? "border-danger bg-danger-soft" : "border-line opacity-60");
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[17px] font-medium">{x.domanda}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["a", "b"] as const).map((k) => (
            <button key={k} type="button" disabled={detto} onClick={() => { setScelta(k); fatto(); }} className={`rounded-control border-2 px-4 py-3 text-left text-sm font-medium transition-colors ${stile(k)}`}>
              {x[k]}{detto && k === x.giusta ? <span className="ml-1 font-bold text-ok"> ✓</span> : null}
            </button>
          ))}
        </div>
        {detto && <p className="rounded-control bg-surface-sunken px-4 py-3 text-sm" role="status">{scelta && scelta !== x.giusta ? "Non proprio. " : scelta ? "Esatto. " : ""}{x.rivela}</p>}
      </div>
    );
  }
  const pos = (n: number) => `${((n - x.min) / (x.max - x.min)) * 100}%`;
  const scarto = Math.abs(v - x.vero) / (x.max - x.min);
  const giudizio = scarto <= 0.04 ? "Preso in pieno." : scarto <= 0.15 ? "Ci sei andato vicino." : v < x.vero ? "È più di quanto pensavi." : "È meno di quanto pensavi.";
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[17px] font-medium">{x.domanda}</p>
      {!detto ? (
        <>
          <div className="flex items-baseline gap-2"><span className="text-[40px] font-semibold leading-none tabular-nums">{v.toLocaleString("it-IT", { useGrouping: "always" })}</span><span className="text-sm text-ink-muted">{x.unita}</span></div>
          <input type="range" min={x.min} max={x.max} step={x.passo} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label={x.domanda} className="h-10 w-full" style={{ accentColor: "var(--color-brand)" }} />
          <div className="-mt-2 flex justify-between text-xs text-ink-muted"><span>{x.min.toLocaleString("it-IT", { useGrouping: "always" })}</span><span>{x.max.toLocaleString("it-IT", { useGrouping: "always" })}</span></div>
          <button type="button" className="btn-primary self-start" onClick={fatto}>Dico {v.toLocaleString("it-IT", { useGrouping: "always" })}</button>
        </>
      ) : (
        <div className="flex flex-col gap-3" role="status">
          <div className="flex items-baseline gap-2"><span className="text-[40px] font-semibold leading-none tabular-nums">{x.vero.toLocaleString("it-IT", { useGrouping: "always" })}</span><span className="text-sm text-ink-muted">{x.unita}</span></div>
          <div className="relative h-3 rounded-full bg-surface-sunken" aria-hidden="true">
            {!aperta && <span className="absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-faint" style={{ left: pos(v) }} />}
            <span className="absolute top-1/2 h-6 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: pos(x.vero), background: "var(--color-brand)" }} />
          </div>
          <p className="rounded-control bg-surface-sunken px-4 py-3 text-sm">{!aperta && <><b>Avevi detto {v.toLocaleString("it-IT", { useGrouping: "always" })}.</b> {giudizio} </>}{x.rivela}</p>
        </div>
      )}
    </div>
  );
}

/** Trova il pericolo: si tocca la scena; ogni punto trovato dice la regola. Si può chiedere di vederli tutti: non c'è voto. */
function ScenaMossa({ x, aperta, onFatto }: { x: TrovaPericolo; aperta: boolean; onFatto: () => void }) {
  const [trovati, setTrovati] = useState<string[]>(aperta ? x.pericoli.map((p) => p.id) : []);
  const [mostrati, setMostrati] = useState<string[]>([]);
  const [vuoto, setVuoto] = useState<{ x: number; y: number; k: number } | null>(null);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const scena = SCENE[x.scena];
  const tutti = trovati.length === x.pericoli.length;
  useEffect(() => { if (tutti && !aperta) onFatto(); }, [tutti]); // eslint-disable-line react-hooks/exhaustive-deps
  const tocca = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    let migliore: { id: string; d: number } | null = null;
    for (const p of x.pericoli) {
      const d = Math.hypot(px - (p.x / 100) * r.width, py - (p.y / 100) * r.height);
      if (d <= (p.r / 100) * r.width * 1.2 && (!migliore || d < migliore.d)) migliore = { id: p.id, d };
    }
    if (!migliore) { setVuoto({ x: (px / r.width) * 100, y: (py / r.height) * 100, k: Date.now() }); return; }
    setVuoto(null); setUltimo(migliore.id);
    if (!trovati.includes(migliore.id)) setTrovati([...trovati, migliore.id]);
  };
  const mostra = () => { const mancano = x.pericoli.filter((p) => !trovati.includes(p.id)).map((p) => p.id); setMostrati(mancano); setTrovati(x.pericoli.map((p) => p.id)); };
  const ordine = x.pericoli.filter((p) => trovati.includes(p.id)).sort((a, b) => trovati.indexOf(a.id) - trovati.indexOf(b.id));
  if (!scena) return null;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[17px] font-medium">{x.consegna}</p>
      <div className="flex items-center gap-3 text-sm">
        <span className="rounded-full bg-surface-sunken px-3 py-1 font-semibold" role="status">{trovati.length} di {x.pericoli.length}</span>
        {vuoto && !tutti && <span className="text-ink-muted">Lì è a posto. Guarda meglio.</span>}
        {!tutti && <button type="button" className="ml-auto text-sm underline" onClick={mostra}>Non li trovo: mostrameli</button>}
      </div>
      <div data-scena={x.scena} className="relative cursor-pointer select-none overflow-hidden rounded-card border border-line" onClick={tocca} role="img" aria-label={`${scena.titolo}. ${x.consegna}`}>
        <svg viewBox="0 0 400 240" className="block w-full" aria-hidden="true">{scena.disegno()}</svg>
        {ordine.map((p, i) => (
          <span key={p.id} className={`pointer-events-none absolute flex aspect-square -translate-x-1/2 -translate-y-1/2 items-start justify-end rounded-full border-[3px] ${mostrati.includes(p.id) ? "border-warn" : "border-ok"} ${ultimo === p.id ? "motion-safe:animate-pulse" : ""}`} style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.r * 2}%`, boxShadow: "0 0 0 2px rgb(255 255 255 / .85)" }}>
            <span className={`-mr-2 -mt-2 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white ${mostrati.includes(p.id) ? "bg-warn" : "bg-ok"}`}>{i + 1}</span>
          </span>
        ))}
        {vuoto && !tutti && <span key={vuoto.k} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-lg font-bold text-white motion-safe:animate-ping" style={{ left: `${vuoto.x}%`, top: `${vuoto.y}%` }}>×</span>}
      </div>
      <ol className="flex flex-col gap-2">
        {ordine.map((p, i) => (
          <li key={p.id} className={`flex gap-3 rounded-control border p-3 text-sm ${ultimo === p.id ? "border-ok bg-ok-soft" : "border-line bg-surface"}`}>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${mostrati.includes(p.id) ? "bg-warn" : "bg-ok"}`}>{i + 1}</span>
            <span><b>{p.titolo}.</b> {p.perche}</span>
          </li>
        ))}
      </ol>
      {tutti && !aperta && <p className="text-sm font-semibold text-ok" role="status">{mostrati.length ? `Eccoli tutti: ${x.pericoli.length - mostrati.length} li avevi trovati tu.` : "Trovati tutti."}</p>}
    </div>
  );
}

/** Una storia con più strade: ogni scelta mostra la sua conseguenza. Si possono provare tutte. */
function StoriaMossa({ x, onFatto }: { x: Storia; onFatto: () => void }) {
  const [viste, setViste] = useState<number[]>([]);
  const scegli = (i: number) => { if (!viste.length) onFatto(); if (!viste.includes(i)) setViste([...viste, i]); };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[17px] font-medium">{x.situazione}</p>
      <p className="text-sm text-ink-muted">Cosa fai? Puoi provarle tutte.</p>
      <div className="flex flex-col gap-2">
        {x.scelte.map((s, i) => {
          const vista = viste.includes(i);
          return (
            <div key={s.testo} className={`rounded-control border-2 ${!vista ? "border-line" : s.sicura ? "border-ok bg-ok-soft" : "border-danger bg-danger-soft"}`}>
              <button type="button" onClick={() => scegli(i)} aria-expanded={vista} className="w-full px-4 py-3 text-left text-sm font-medium">{s.testo}</button>
              {vista && <p className="px-4 pb-3 text-sm" role="status"><b className={s.sicura ? "text-ok" : "text-danger"}>{s.sicura ? "Scelta sicura. " : "Scelta rischiosa. "}</b>{s.esito}</p>}
            </div>
          );
        })}
      </div>
      {viste.length > 0 && <p className="rounded-control bg-surface-sunken px-4 py-3 text-sm"><b>In una riga:</b> {x.morale}</p>}
    </div>
  );
}

/**
 * Una fermata del giro: indovina, guarda, tocca, porta via. Le mosse si aprono una dopo l'altra; una fermata già
 * consegnata si rilegge tutta aperta. `guarda` e `testo` arrivano già disegnati dal server (ci sono anche i dati del sito).
 */
export function FermataGioco({ indovina, guarda, testo, tocca, portaVia, carte, fatta, consegna, avanti }: {
  indovina?: Indovina; guarda: ReactNode; testo: ReactNode; tocca?: TrovaPericolo | Storia; portaVia: string;
  carte: { id: string; titolo: string }[]; fatta: boolean; consegna: () => Promise<void>; avanti: { href: string; etichetta: string };
}) {
  const router = useRouter();
  const [visto, setVisto] = useState(fatta || !indovina);
  const [toccato, setToccato] = useState(fatta || !tocca);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const rGuarda = useRef<HTMLElement>(null), rVia = useRef<HTMLElement>(null);
  const porta = (r: React.RefObject<HTMLElement | null>) => setTimeout(() => r.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 900);
  const vai = async () => {
    setBusy(true); setErrore("");
    try { if (!fatta) await consegna(); router.push(avanti.href); router.refresh(); }
    catch (e) { setErrore(erroreSalvando(e)); setBusy(false); }
  };
  let n = 0;
  return (
    <div className="flex flex-col gap-4">
      {indovina && <section className="card flex flex-col gap-3 p-4 md:p-6"><Titolo n={++n}>Indovina</Titolo><IndovinaMossa x={indovina} aperta={fatta} onFatto={() => { setVisto(true); porta(rGuarda); }} /></section>}
      {visto && (
        <section ref={rGuarda} className="card flex scroll-mt-20 flex-col gap-5 p-4 md:p-6">
          <Titolo n={++n}>Guarda</Titolo>
          {guarda}
          {testo}
        </section>
      )}
      {visto && tocca && (
        <section className="card flex flex-col gap-3 p-4 md:p-6">
          <Titolo n={++n}>{tocca.tipo === "scena" ? "Tocca: trova il pericolo" : "Tocca: cosa fai adesso?"}</Titolo>
          {tocca.tipo === "scena" ? <ScenaMossa x={tocca} aperta={fatta} onFatto={() => { setToccato(true); porta(rVia); }} /> : <StoriaMossa x={tocca} onFatto={() => setToccato(true)} />}
        </section>
      )}
      {visto && toccato && (
        <section ref={rVia} className="card flex scroll-mt-20 flex-col gap-4 p-4 md:p-6">
          <Titolo n={++n}>Porta via</Titolo>
          <blockquote className="rounded-card px-5 py-6 text-center text-[20px] font-semibold leading-snug text-ink-inverse" style={{ background: "var(--color-brand)" }}>{portaVia}</blockquote>
          {carte.length > 0 && (
            <p className="text-sm">{carte.length > 1 ? "Hai preso due carte: " : "Hai preso una carta: "}
              {carte.map((c, i) => <span key={c.id}>{i > 0 && " e "}<Link href={`/corsi/sicurezza/carte#${c.id}`} className="font-semibold underline">{c.titolo}</Link></span>)}. Restano nel mazzo: le riapri quando vuoi.
            </p>
          )}
          {errore && <p className="text-sm text-danger" role="alert">{errore}</p>}
          <button type="button" className="btn-primary self-start" disabled={busy} onClick={vai}>{busy ? "Un momento…" : fatta ? avanti.etichetta : `Fermata consegnata · ${avanti.etichetta}`}</button>
        </section>
      )}
    </div>
  );
}
