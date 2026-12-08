"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * "i" con una spiegazione libera (testo o righe di numeri): come Spiega, ma il contenuto lo dà la pagina.
 * Si apre con il mouse, con il fuoco da tastiera o toccando; si chiude con Esc o toccando fuori.
 */
export function Suggerimento({ children, etichetta = "Come si arriva a questo numero?" }: { children: React.ReactNode; etichetta?: string }) {
  const [aperto, setAperto] = useState(false);
  const [aDestra, setADestra] = useState(false);
  const [fisso, setFisso] = useState<number | null>(null);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // il tocco dà prima il fuoco (che apre) e poi il clic: senza questo il clic lo richiuderebbe subito
  const apertoAlle = useRef(0);
  useEffect(() => {
    if (!aperto) return;
    const fuori = (e: Event) => { if (!box.current?.contains(e.target as Node)) setAperto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAperto(false); };
    document.addEventListener("pointerdown", fuori); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fuori); document.removeEventListener("keydown", esc); };
  }, [aperto]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const apri = () => {
    const r = box.current?.getBoundingClientRect();
    if (r) { setADestra(r.left + 320 > window.innerWidth - 8); setFisso(window.innerWidth < 520 ? r.bottom + 8 : null); }
    if (!aperto) apertoAlle.current = Date.now();
    setAperto(true);
  };
  const dopo = (f: () => void, ms: number) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(f, ms); };
  const cambia = () => { if (aperto && Date.now() - apertoAlle.current > 400) setAperto(false); else apri(); };
  return (
    <span ref={box} className="relative ml-1.5 inline-flex align-middle" onMouseEnter={() => dopo(apri, 150)} onMouseLeave={() => dopo(() => setAperto(false), 200)}>
      <span role="button" tabIndex={0} aria-expanded={aperto} aria-controls={id} aria-label={etichetta}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); cambia(); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); cambia(); } }}
        onFocus={apri} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node | null)) dopo(() => setAperto(false), 150); }}
        className="inline-flex h-[18px] w-[18px] cursor-help select-none items-center justify-center rounded-full border border-[#c4ccd6] bg-surface-raised font-serif text-[11px] font-bold italic leading-none text-ink-muted hover:border-brand hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [@media(pointer:coarse)]:h-7 [@media(pointer:coarse)]:w-7 [@media(pointer:coarse)]:text-sm">i</span>
      {aperto && (
        <span id={id} role="tooltip" style={fisso === null ? undefined : { position: "fixed", top: fisso, left: 12, right: 12, width: "auto", marginTop: 0 }}
          className={`absolute top-full z-40 mt-2 block w-[min(320px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-left text-sm font-normal normal-case leading-snug tracking-normal text-ink shadow-lg ${aDestra ? "right-0" : "left-0"}`}>
          {children}
        </span>
      )}
    </span>
  );
}

/** Righe "etichetta … valore" dentro un Suggerimento. */
export function RigheSuggerimento({ righe, nota }: { righe: [string, string][]; nota?: string }) {
  return (
    <>
      {righe.map(([a, b]) => <span key={a} className="flex justify-between gap-4"><span>{a}</span><span className="whitespace-nowrap font-mono font-semibold">{b}</span></span>)}
      {nota && <span className="mt-1.5 block text-xs text-ink-muted">{nota}</span>}
    </>
  );
}
