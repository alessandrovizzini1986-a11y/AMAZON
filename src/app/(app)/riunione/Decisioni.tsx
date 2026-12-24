"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { DatiRiunione } from "@/lib/riunione";
import { daRileggere, diQuestaSettimana, type Decisione, type Proposta } from "@/domain/riunione";
import { scriviDecisione, segnaDecisione } from "./actions";
import { Nota, Sezione } from "./Pezzi";
import { giorno } from "./sintesi";

export type Bozza = { testo: string; chi: string; entro: string };
const di = (d: Decisione) => [d.chi, d.entro ? `entro ${giorno(d.entro)}` : null].filter(Boolean).join(", ");

function useSegna() {
  const [aspetta, parti] = useTransition(), [errore, setErrore] = useState(""), router = useRouter();
  const segna = (id: string, s: Decisione["stato"]) => parti(async () => { try { const r = await segnaDecisione(id, s); setErrore("errore" in r ? r.errore : ""); router.refresh(); } catch { setErrore("Non sono riuscito a salvarlo: riprova."); } });
  return { segna, aspetta, errore };
}

/** In testa: quello che si era deciso le altre volte, da rileggere prima di ripartire. */
export function AvevamoDeciso({ xs, oggi }: { xs: Decisione[] | null; oggi: string }) {
  const { segna, aspetta, errore } = useSegna();
  if (xs === null) return null; // la lettura non è riuscita: lo dice già l'avviso in testa
  const vecchie = daRileggere(xs, oggi), nuove = diQuestaSettimana(xs, oggi).length;
  if (!vecchie.length) return <p className="mt-2.5 text-[13.5px] text-ink-muted"><b className="font-semibold text-ink">Avevamo deciso:</b> niente di scritto{nuove ? " le altre volte" : ""}. <a href="#decidiamo" className="font-semibold text-brand underline">{nuove ? `${nuove === 1 ? "Una decisione" : `${nuove} decisioni`} di questa settimana` : "Si comincia oggi"}</a></p>;
  return (
    <div className="mt-2.5 rounded-r-card border-l-[3px] border-warn bg-warn-soft px-3 py-2">
      <p className="text-[14px] font-semibold">Avevamo deciso: è stato fatto?</p>
      <ul className="divide-y divide-line">{vecchie.map((d) => (
        <li key={d.id} className="flex items-start justify-between gap-2 py-2 text-[14.5px] leading-snug"><span className={d.stato === "APERTA" ? "" : "text-ink-muted line-through"}>{d.testo}{di(d) && <span className="block text-[12.5px] text-ink-muted">{di(d)}{d.stato === "APERTA" && d.entro && d.entro < oggi ? " · è passato" : ""}</span>}</span>
          {d.stato === "APERTA" ? <span className="flex shrink-0 gap-1"><button type="button" disabled={aspetta} onClick={() => segna(d.id, "FATTA")} className="rounded-control border border-ok bg-surface-raised px-2.5 text-[13px] font-semibold text-ok">Fatto</button><button type="button" disabled={aspetta} onClick={() => segna(d.id, "LASCIATA")} className="rounded-control border border-line bg-surface-raised px-2 text-[13px] text-ink-muted">Lasciamo</button></span>
            : <button type="button" disabled={aspetta} onClick={() => segna(d.id, "APERTA")} className="shrink-0 text-[13px] font-semibold text-brand underline">{d.stato === "FATTA" ? "Fatto ✓" : "Lasciata"} · riapri</button>}</li>))}</ul>
      {errore && <p role="alert" className="text-[13px] font-semibold text-danger">{errore}</p>}
    </div>
  );
}

/** In fondo: le proposte che i numeri suggeriscono e il posto dove si scrive la decisione, con chi se ne occupa ed entro quando. */
export function Decidiamo({ appalto, dati, idee, bozza, setBozza }: { appalto: "AMAZON" | "GLS"; dati: DatiRiunione; idee: Proposta[]; bozza: Bozza | null; setBozza: (b: Bozza | null) => void }) {
  const router = useRouter(), [aspetta, parti] = useTransition(), [errore, setErrore] = useState(""), modulo = useRef<HTMLFormElement>(null), campo = useRef<HTMLTextAreaElement>(null);
  const b = bozza ?? { testo: "", chi: "", entro: "" }, metti = (x: Partial<Bozza>) => setBozza({ ...b, ...x });
  const s = useSegna(), nuove = diQuestaSettimana((dati.decisioni ?? []).filter((d) => d.appalto === appalto), dati.oggi);
  // una decisione scritta e non ancora salvata non si perde uscendo per sbaglio
  const inSospeso = !!b.testo.trim();
  useEffect(() => { if (!inSospeso) return; const f = (e: BeforeUnloadEvent) => { e.preventDefault(); }; window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [inSospeso]);
  const salva = () => parti(async () => { try { const r = await scriviDecisione({ appalto, ...b }); if ("errore" in r) { setErrore(r.errore); return; } setErrore(""); setBozza(null); router.refresh(); } catch { setErrore("Non sono riuscito a salvarla: riprova, il testo è ancora qui."); } });
  return (
    <Sezione id="decidiamo" titolo="Cosa decidiamo?" larga>
      {idee.length > 0 && <><p className="mt-1 text-[14px] text-ink-muted">Sono proposte che escono dai numeri. Decidete voi: qui non cambia niente da solo.</p>
        <ul className="mt-1 divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-8">{idee.map((p) => <li key={p.id} className="py-3"><p className="text-[16px] font-semibold leading-snug">{p.testo}</p><p className="mt-0.5 text-[14px] leading-snug text-ink-muted">{p.perche}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3"><button type="button" className="rounded-control border border-brand px-3 text-[13.5px] font-semibold text-brand" onClick={() => { metti({ testo: p.testo }); modulo.current?.scrollIntoView({ behavior: "smooth", block: "center" }); campo.current?.focus({ preventScroll: true }); }}>Decidiamo così</button><Link href={p.href} className="text-[13.5px] font-semibold text-brand underline">Apri il dettaglio</Link></div></li>)}</ul></>}
      <form ref={modulo} onSubmit={(e) => { e.preventDefault(); salva(); }} className="mt-2 rounded-card bg-brand-light p-3">
        <label className="block text-[15px] font-semibold">Abbiamo deciso…<textarea ref={campo} value={b.testo} maxLength={1000} onChange={(e) => metti({ testo: e.target.value })} rows={2} placeholder="Per esempio: tenere 7 furgoni a DER1 fino al 10 gennaio" className="mt-1.5 w-full rounded-control border border-line bg-surface-raised p-2.5 text-[16px] font-normal" /></label>
        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_180px_auto] sm:items-end">
          <label className="text-[13.5px] font-medium">Chi se ne occupa<input value={b.chi} maxLength={120} onChange={(e) => metti({ chi: e.target.value })} className="mt-1 w-full rounded-control border border-line bg-surface-raised px-2.5 text-[16px]" /></label>
          <label className="text-[13.5px] font-medium">Entro quando<input type="date" value={b.entro} onChange={(e) => metti({ entro: e.target.value })} className="mt-1 w-full rounded-control border border-line bg-surface-raised px-2.5 text-[16px]" /></label>
          <button type="submit" disabled={aspetta || !inSospeso} className="min-h-[44px] rounded-control bg-brand px-4 text-[14px] font-semibold text-white disabled:opacity-50">{aspetta ? "Salvo…" : "Scrivi la decisione"}</button>
        </div>
        {errore && <p role="alert" className="mt-2 text-[14px] font-semibold text-danger">{errore}</p>}
        {(nuove.length > 0) && <div className="mt-3"><p className="text-[14px] font-semibold">Decise questa settimana</p><ul className="divide-y divide-line">{nuove.map((d) => <li key={d.id} className="flex items-start justify-between gap-2 py-2 text-[14.5px] leading-snug"><span className={d.stato === "APERTA" ? "" : "text-ink-muted line-through"}>{d.testo}{di(d) && <span className="block text-[12.5px] text-ink-muted">{di(d)}</span>}</span>
          <button type="button" disabled={s.aspetta} onClick={() => s.segna(d.id, d.stato === "APERTA" ? "LASCIATA" : "APERTA")} className="shrink-0 text-[13px] font-semibold text-brand underline">{d.stato === "APERTA" ? "Togli" : "Rimetti"}</button></li>)}</ul>{s.errore && <p role="alert" className="text-[13px] font-semibold text-danger">{s.errore}</p>}</div>}
      </form>
      <Nota>Quello che scrivi qui, la settimana prossima lo rileggete in cima a questa pagina.</Nota>
    </Sezione>
  );
}
