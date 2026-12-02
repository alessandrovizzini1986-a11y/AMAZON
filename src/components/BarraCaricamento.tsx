"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { lavoroInCorso } from "@/lib/avvisi";

/**
 * Barra sottile in cima alla pagina mentre si apre una pagina nuova (come GitHub o YouTube).
 * Parte al clic su un link interno o con Indietro/Avanti, avanza piano finché il server lavora,
 * si riempie e sparisce quando la pagina nuova è arrivata. Nessuna libreria: poco CSS (globals.css, .barra-carica).
 * Se l'attesa supera mezzo secondo la pagina vecchia si attenua (attributo data-carica su <html>).
 */
export function BarraCaricamento() {
  const percorso = usePathname();
  const ricerca = useSearchParams().toString();
  const indirizzo = `${percorso}?${ricerca}`;
  const primo = useRef(true);
  const [stato, setStato] = useState<"ferma" | "va" | "fine">("ferma");
  const timer = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pulisci = () => { timer.current.forEach(clearTimeout); timer.current = []; };

  // pagina nuova arrivata: riempie la barra e la fa sparire
  useEffect(() => {
    if (primo.current) { primo.current = false; return; }
    setStato((s) => (s === "va" ? "fine" : s));
    document.documentElement.removeAttribute("data-carica");
    pulisci();
    timer.current.push(setTimeout(() => setStato("ferma"), 450));
  }, [indirizzo]); // testo, non oggetto: cambia solo quando cambia davvero la pagina

  useEffect(() => {
    const parti = () => {
      pulisci();
      setStato("va");
      timer.current.push(setTimeout(() => document.documentElement.setAttribute("data-carica", ""), 500));
      // rete caduta o pagina che non cambia indirizzo: dopo 15 secondi la barra si chiude comunque
      timer.current.push(setTimeout(() => { setStato("ferma"); document.documentElement.removeAttribute("data-carica"); }, 15000));
    };
    const clic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target && a.target !== "_self" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // stessa pagina o solo #ancora
      if (lavoroInCorso()) return; // decide components/Interfaccia.tsx: se confermi l'uscita manda "fleet:parti-barra"
      parti();
    };
    document.addEventListener("click", clic, true);
    window.addEventListener("popstate", parti);
    window.addEventListener("fleet:parti-barra", parti);
    return () => { document.removeEventListener("click", clic, true); window.removeEventListener("popstate", parti); window.removeEventListener("fleet:parti-barra", parti); pulisci(); };
  }, []);

  if (stato === "ferma") return null;
  return (
    <div className={`barra-carica ${stato === "fine" ? "barra-carica--fine" : ""}`} role="progressbar" aria-label="Caricamento della pagina" aria-busy={stato === "va"}>
      <div className="barra-carica__riempi" />
    </div>
  );
}
