"use client";

import { useEffect, useRef, useState } from "react";
import { EV_AVVISO, EV_NON_LETTI, EV_PRONTO, avvisa, lavoroInCorso, type Avviso } from "@/lib/avvisi";

const DOMANDA = "Hai un lavoro non salvato in questa pagina: se esci lo perdi. Uscire lo stesso?";

/**
 * Le piccole cose comuni a tutte le pagine (vedi lib/avvisi.ts):
 * messaggi a comparsa con "Annulla", striscia "Sei senza connessione", titolo della scheda che parla,
 * conferma prima di uscire da una pagina con un lavoro non salvato.
 */
export function Interfaccia() {
  const [lista, setLista] = useState<Avviso[]>([]);
  const [offline, setOffline] = useState(false);
  const togli = (id: number) => setLista((l) => l.filter((x) => x.id !== id));

  // messaggi a comparsa: al massimo tre, i più recenti
  useEffect(() => {
    const h = (e: Event) => {
      const a = (e as CustomEvent<Avviso>).detail;
      setLista((l) => [...l.filter((x) => !(x.testo === a.testo && !x.annulla)), a].slice(-3));
      setTimeout(() => togli(a.id), a.durata);
    };
    window.addEventListener(EV_AVVISO, h);
    return () => window.removeEventListener(EV_AVVISO, h);
  }, []);

  // connessione
  useEffect(() => {
    const giu = () => setOffline(true);
    const su = () => { setOffline(false); avvisa("Connessione tornata", { tipo: "ok" }); };
    setOffline(!navigator.onLine);
    window.addEventListener("offline", giu); window.addEventListener("online", su);
    return () => { window.removeEventListener("offline", giu); window.removeEventListener("online", su); };
  }, []);

  // lavoro non salvato: avviso del browser chiudendo la scheda, conferma cliccando un link interno
  useEffect(() => {
    const chiudi = (e: BeforeUnloadEvent) => { if (lavoroInCorso()) { e.preventDefault(); e.returnValue = ""; } };
    const clic = (e: MouseEvent) => {
      if (!lavoroInCorso() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      if (!window.confirm(DOMANDA)) { e.preventDefault(); e.stopPropagation(); return; }
      window.dispatchEvent(new Event("fleet:parti-barra"));
    };
    window.addEventListener("beforeunload", chiudi);
    document.addEventListener("click", clic, true);
    return () => { window.removeEventListener("beforeunload", chiudi); document.removeEventListener("click", clic, true); };
  }, []);

  return (
    <>
      {offline && (
        <div role="alert" className="fixed inset-x-0 top-0 z-[90] bg-[#7a2e0e] px-4 py-2 text-center text-sm font-semibold text-white shadow print:hidden">
          Sei senza connessione: quello che fai non arriva al sito finché torna la rete.
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4 md:bottom-6 print:hidden">
        {lista.map((a) => (
          <div key={a.id} role={a.tipo === "errore" ? "alert" : "status"}
            className={`avviso-entra pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-control px-4 py-3 text-sm text-white shadow-lg ${a.tipo === "errore" ? "bg-[#b42318]" : a.tipo === "ok" ? "bg-[#0f5132]" : "bg-[#1f2937]"}`}>
            <span aria-hidden className="text-base">{a.tipo === "errore" ? "⚠" : a.tipo === "ok" ? "✓" : "ℹ"}</span>
            <span className="flex-1">{a.testo}</span>
            {a.annulla && <button type="button" className="rounded px-2 py-1 font-semibold text-[#9ecbff] underline-offset-2 hover:underline" onClick={() => { a.annulla!(); togli(a.id); }}>Annulla</button>}
            <button type="button" aria-label="Chiudi" className="px-1 text-white/70 hover:text-white" onClick={() => togli(a.id)}>×</button>
            {a.annulla && <span aria-hidden className="avviso-tempo" style={{ animationDuration: `${a.durata}ms` }} />}
          </div>
        ))}
      </div>
      <TitoloScheda />
    </>
  );
}

/** "(2) …" con gli avvisi personali non letti; "✓ Pronto · …" quando un'elaborazione finisce mentre sei su un'altra scheda. */
function TitoloScheda() {
  const nonLetti = useRef(0);
  const pronto = useRef(false);
  useEffect(() => {
    const PREFISSO = /^(\(\d+\) |✓ Pronto · )+/;
    const applica = () => {
      const base = document.title.replace(PREFISSO, "");
      const voluto = `${pronto.current ? "✓ Pronto · " : ""}${nonLetti.current ? `(${nonLetti.current}) ` : ""}${base}`;
      if (document.title !== voluto) document.title = voluto;
    };
    const suNonLetti = (e: Event) => { nonLetti.current = (e as CustomEvent<number>).detail; applica(); };
    const suPronto = () => { if (document.hidden) { pronto.current = true; applica(); } };
    const visibile = () => { if (!document.hidden && pronto.current) { pronto.current = false; applica(); } };
    // Next.js riscrive il titolo a ogni pagina: lo si risistema subito dopo
    const oss = new MutationObserver(applica);
    const titolo = () => document.querySelector("head > title");
    const t = titolo(); if (t) oss.observe(t, { childList: true, characterData: true, subtree: true });
    const testa = new MutationObserver(() => { const n = titolo(); if (n && n !== t) { oss.disconnect(); oss.observe(n, { childList: true, characterData: true, subtree: true }); applica(); } });
    testa.observe(document.head, { childList: true });
    window.addEventListener(EV_NON_LETTI, suNonLetti); window.addEventListener(EV_PRONTO, suPronto); document.addEventListener("visibilitychange", visibile);
    return () => { oss.disconnect(); testa.disconnect(); window.removeEventListener(EV_NON_LETTI, suNonLetti); window.removeEventListener(EV_PRONTO, suPronto); document.removeEventListener("visibilitychange", visibile); };
  }, []);
  return null;
}
