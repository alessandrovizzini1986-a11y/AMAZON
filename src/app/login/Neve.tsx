"use client";

import { useEffect, useRef, useState } from "react";
import { CHIAVE_PUPAZZO, CHIAVE_SPENTA, dataDiProva, faseNeve, stagioneDi, type Fase, type StatoPupazzo } from "./neve/fase";

const leggiStato = (): StatoPupazzo | null => { try { return JSON.parse(localStorage.getItem(CHIAVE_PUPAZZO) ?? "null"); } catch { return null; } };

/**
 * Neve di dicembre nella pagina di accesso. Fuori stagione non scarica niente: il motore arriva solo quando serve.
 * In stagione c'è un pulsante per fermarla (WCAG 2.2.2): la scelta resta sul computer e, a neve ferma, il motore non si scarica.
 * Quando il pupazzo è vivo compare anche "Gioca": il mini gioco (./neve/consegna) si scarica solo se lo premi
 * (o con un doppio tocco sul pupazzo); mentre giochi la neve si ferma.
 */
export function Neve() {
  // calendario letto dopo il primo disegno (sul server non c'è localStorage: niente differenze di idratazione)
  const [giorno, setGiorno] = useState<{ fase: Fase; oggi: Date } | null>(null);
  const [accesa, setAccesa] = useState(true);
  const [vivo, setVivo] = useState(false);
  const [giocando, setGiocando] = useState(false);
  const chiudiGioco = useRef<(() => void) | null>(null);

  useEffect(() => {
    const prova = new URLSearchParams(location.search).get("neve");
    if (prova === "ricomincia") try { localStorage.removeItem(CHIAVE_PUPAZZO); } catch { /* niente */ }
    const oggi = dataDiProva(prova, new Date()) ?? new Date();
    const fase = faseNeve(oggi, leggiStato());
    if (!fase) return;
    try { setAccesa(localStorage.getItem(CHIAVE_SPENTA) !== "1"); } catch { /* niente */ }
    setGiorno({ fase, oggi });
  }, []);

  useEffect(() => {
    if (!giorno || !accesa || giocando) return;
    const { fase, oggi } = giorno, stagione = stagioneDi(oggi), stato = leggiStato();
    let ferma: (() => void) | null = null, annullato = false;
    void import("./neve/motore").then(({ avviaNeve }) => {
      if (annullato) return;
      ferma = avviaNeve({
        fase, oggi, vivo: !!stato && stato.stagione === stagione && stato.vivo,
        salva: (s) => { try { localStorage.setItem(CHIAVE_PUPAZZO, JSON.stringify({ stagione, vivo: s.vivo, volato: s.volato })); } catch { /* niente */ } },
        quandoVivo: () => { if (fase !== "vola") setVivo(true); },
        gioca: () => setGiocando(true),
      });
    });
    return () => { annullato = true; ferma?.(); };
  }, [giorno, accesa, giocando]);

  // il mini gioco: si scarica solo adesso
  useEffect(() => {
    if (!giocando) return;
    let annullato = false;
    void import("./neve/consegna").then(({ apriGioco }) => {
      if (annullato) return;
      chiudiGioco.current = apriGioco({ ridotto: matchMedia("(prefers-reduced-motion: reduce)").matches, chiudi: () => { chiudiGioco.current = null; setGiocando(false); } });
    });
    return () => { annullato = true; chiudiGioco.current?.(); };
  }, [giocando]);

  if (!giorno) return null;
  const cambia = () => {
    const ora = !accesa;
    try { if (ora) localStorage.removeItem(CHIAVE_SPENTA); else localStorage.setItem(CHIAVE_SPENTA, "1"); } catch { /* niente */ }
    setAccesa(ora);
  };
  const stilePulsante = "rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/30 transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  // in alto a sinistra (in basso ci sono la pillola e il pupazzo), sotto il riquadro del login (z-9 < z-10): non copre mai i campi; nel tab viene dopo il modulo
  return (
    <div className="fixed left-3 top-3 z-[9] flex gap-2 print:hidden">
      <button type="button" onClick={cambia} className={stilePulsante}>{accesa ? "❄ Ferma la neve" : "❄ Fai nevicare"}</button>
      {accesa && vivo && <button type="button" onClick={() => setGiocando(true)} className={stilePulsante}>🎮 Gioca con Fiocco</button>}
    </div>
  );
}
