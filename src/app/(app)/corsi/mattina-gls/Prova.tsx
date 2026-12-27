"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Mattina, type Azioni } from "@/app/(app)/gls/mattina/Mattina";
import { DATI_PROVA, INIZIO_PROVA, PASSI_PROVA, PROVA_HREF, chiudi, pulito, situazioneProva, spunta, type StatoProva } from "@/content/provaMattina";
import { cosaManca, type Giornata, type IdGruppo } from "@/domain/gls/mattina";

/**
 * La prova guidata: la pagina vera del controllo di ogni mattina con una giornata inventata, e accanto la guida che dice cosa fare.
 * Niente arriva al sito: le azioni qui sotto cambiano solo quello che c'è in questa pagina. «Tappa» è della guida, «passo» è della pagina. Una tappa in cui c'è da fare qualcosa va
 * avanti solo quando è fatto; chi non ci riesce ha «Fallo tu per me».
 */
const DEPOSITO = "fleet:prova-mattina", FINE = PASSI_PROVA.length;
const minuscola = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
type Salvato = { x: StatoProva; n: number };

export function Prova() {
  const [x, setX] = useState<StatoProva>(INIZIO_PROVA), [n, setN] = useState(0), [chiave, setChiave] = useState(0), [piccola, setPiccola] = useState(false);
  const adesso = useRef(x), mosso = useRef(false), titolo = useRef<HTMLHeadingElement>(null);
  const metti = (y: StatoProva) => { adesso.current = y; setX(y); };
  // sul telefono, mentre si scrive, la guida si fa piccola: con la tastiera aperta coprirebbe il campo. Torna quando si salva
  const scrivo = (e: React.FocusEvent) => { if (e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type !== "checkbox")) setPiccola(true); };
  // chi apre una lezione da una regola e torna ritrova la prova dov'era; senza memoria del browser si riparte da capo
  useEffect(() => { try { const s = JSON.parse(sessionStorage.getItem(DEPOSITO) ?? "null") as Salvato | null; if (s?.x?.g?.data === INIZIO_PROVA.g.data && s.n >= 0 && s.n <= FINE) { metti(s.x); setN(s.n); setChiave((k) => k + 1); } } catch { /* si riparte */ } }, []);
  useEffect(() => { try { sessionStorage.setItem(DEPOSITO, JSON.stringify({ x, n } satisfies Salvato)); } catch { /* resta solo qui */ } }, [x, n]);

  const passo = PASSI_PROVA[n] ?? null, // a giornata chiusa la pagina non lascia cambiare niente: le tappe prima valgono come fatte
    fatto = passo?.fatto ? passo.fatto(x) || !!x.g.chiusaIl : true, dove = passo?.dove;
  // il punto di cui si parla ha un bordo, e viene in vista quando si cambia passo (non all'apertura della pagina)
  useEffect(() => {
    const e = dove ? document.getElementById(dove) : null; if (!e) return;
    e.style.outline = "3px solid var(--color-brand)"; e.style.outlineOffset = "3px";
    if (mosso.current) e.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    return () => { e.style.outline = ""; e.style.outlineOffset = ""; };
  }, [dove, chiave]);
  const fuoco = () => requestAnimationFrame(() => titolo.current?.focus({ preventScroll: true }));
  const vai = (k: number) => { mosso.current = true; setPiccola(false); setN(k); fuoco(); };
  const daCapo = () => { metti(INIZIO_PROVA); setChiave((k) => k + 1); mosso.current = false; setN(0); setPiccola(false); window.scrollTo({ top: 0 }); fuoco(); };

  const si = (g: Giornata) => { metti({ ...adesso.current, g }); setPiccola(false); return { ok: true as const, g }; }, no = (errore: string) => ({ ok: false as const, errore });
  const CHIUSA = "Questa giornata è chiusa: per cambiarla, prima riaprila.";
  const azioni: Azioni = {
    leggiGiornata: async () => ({ ok: true, g: adesso.current.g }), rileggiStampe: async () => ({ ok: true, g: adesso.current.g }),
    segnaFatto: async (_, gruppo, su) => { const g = adesso.current.g; return g.chiusaIl ? no(CHIUSA) : si(spunta(g, gruppo as Exclude<IdGruppo, "tempo">, su)); },
    salvaPerche: async (_, { causa, ...scritti }) => { const g = adesso.current.g, campi = pulito(scritti); return g.chiusaIl ? no(CHIUSA) : si({ ...g, ...campi, cause: causa ? (causa.si ? [...new Set([...g.cause, causa.id])] : g.cause.filter((c) => c !== causa.id)) : g.cause }); },
    chiudiGiornata: async () => { const m = cosaManca(situazioneProva(adesso.current.caricato), adesso.current.g); return m.length ? no(`Non si può ancora chiudere. ${m[0].testo}.`) : si(chiudi(adesso.current.g)); },
    riapriGiornata: async () => si({ ...adesso.current.g, chiusaDa: null, chiusaIl: null, foto: null }),
  };

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-5">
      <div className="min-w-0 pb-[62vh] lg:pb-0" onFocusCapture={scrivo}>
        <p className="mb-4 rounded-control border border-dashed border-warn bg-warn-soft px-4 py-2.5 text-[14.5px]"><b>È una prova.</b> Numeri, pacchi e risposte sono inventati, e niente viene salvato. Tocca pure tutto.</p>
        <Mattina key={chiave} {...DATI_PROVA} s={situazioneProva(x.caricato)} g={x.g} prova={{ azioni, carica: () => { metti({ ...adesso.current, caricato: true }); setPiccola(false); } }} />
      </div>

      <aside aria-label="La guida" className="fixed inset-x-2 bottom-[calc(64px+env(safe-area-inset-bottom))] z-[16] max-h-[60vh] overflow-y-auto rounded-card border-2 border-brand bg-surface-raised p-4 shadow-lift md:bottom-4 lg:sticky lg:inset-auto lg:top-24 lg:max-h-[calc(100vh-7rem)] print:hidden">
        <div className="flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuemin={0} aria-valuemax={FINE} aria-valuenow={n} aria-label="A che punto sei"><div className="h-full rounded-full bg-brand" style={{ width: `${(n / FINE) * 100}%` }} /></div>
          <span className="shrink-0 text-[12.5px] font-medium text-ink-muted">{passo ? `tappa ${n + 1} di ${FINE}` : "finito"}</span>
          <button type="button" onClick={() => setPiccola(!piccola)} aria-expanded={!piccola} className="-my-2 min-h-[44px] shrink-0 px-1 text-[13px] font-semibold text-brand underline lg:hidden">{piccola ? "Apri la guida" : "Riduci"}</button>
        </div>
        {piccola && <p className="mt-1 text-[14.5px] font-semibold lg:hidden">{passo?.fai && !fatto ? <><span className="text-brand">Tocca a te:</span> {minuscola(passo.fai)}</> : passo?.titolo ?? "Fatto: è tutto qui"}</p>}
        <div className={piccola ? "hidden lg:block" : ""}>
          {passo ? (<>
            <h2 ref={titolo} tabIndex={-1} className="mt-1 text-[18px] font-semibold outline-none">{passo.titolo}</h2>
            <p className="mt-1 text-[14.5px] leading-snug">{passo.testo}</p>
            {passo.sede && <p className="mt-2 rounded-control bg-surface px-3 py-2 text-[14px] leading-snug"><b>La sede risponde:</b> «{passo.sede}»</p>}
            {passo.fai && <p role="status" className={`mt-2 text-[14.5px] font-semibold ${fatto ? "text-ok" : ""}`}>{fatto ? "✓ Fatto." : `Tocca a te: ${minuscola(passo.fai)}`}</p>}
            <div className="sticky -bottom-4 -mb-4 flex flex-wrap items-center gap-2 bg-surface-raised py-3">
              {n > 0 && <button type="button" onClick={() => vai(n - 1)} className="btn-secondary min-h-[44px]">Indietro</button>}
              {!fatto && passo.perMe && <button type="button" onClick={() => { metti(passo.perMe!(adesso.current)); fuoco(); }} className="min-h-[44px] px-1 text-[14px] font-semibold text-brand underline">Fallo tu per me</button>}
              {/* sul telefono la guida si fa piccola e lascia vedere il punto da toccare; appena è fatto torna da sola */}
              {!fatto && <button type="button" onClick={() => setPiccola(true)} className="btn-primary ml-auto min-h-[44px] lg:hidden">Lo faccio io</button>}
              <button type="button" disabled={!fatto} onClick={() => vai(n + 1)} className={`btn-primary ml-auto min-h-[44px] disabled:opacity-50 ${fatto ? "" : "hidden lg:inline-flex"}`}>{n === FINE - 1 ? "Ho finito" : "Avanti"}</button>
            </div>
          </>) : (<>
            <h2 ref={titolo} tabIndex={-1} className="mt-1 text-[18px] font-semibold outline-none">Fatto: è tutto qui</h2>
            <p className="mt-1 text-[14.5px] leading-snug">Ogni mattina sono i cinque passi numerati della pagina. Adesso prova i dieci casi: uno alla volta, con il conto.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2"><Link href={`${PROVA_HREF}?parte=casi`} className="btn-primary min-h-[44px]">Vai ai dieci casi</Link><button type="button" onClick={daCapo} className="btn-secondary min-h-[44px]">Ricomincia</button></div>
          </>)}
        </div>
      </aside>
    </div>
  );
}
