"use client";

import { useEffect, useState } from "react";
import { CHIAVE_PUPAZZO, CHIAVE_SPENTA, dataDiProva, faseNeve, stagioneDi, type Fase, type StatoPupazzo } from "./neve/fase";

const leggiStato = (): StatoPupazzo | null => { try { return JSON.parse(localStorage.getItem(CHIAVE_PUPAZZO) ?? "null"); } catch { return null; } };

/**
 * Neve di dicembre nella pagina di accesso. Fuori stagione non scarica niente: il motore arriva solo quando serve.
 * In stagione c'è un pulsante per fermarla (WCAG 2.2.2): la scelta resta sul computer e, a neve ferma, il motore non si scarica.
 */
export function Neve() {
  // calendario letto dopo il primo disegno (sul server non c'è localStorage: niente differenze di idratazione)
  const [giorno, setGiorno] = useState<{ fase: Fase; oggi: Date } | null>(null);
  const [accesa, setAccesa] = useState(true);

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
    if (!giorno || !accesa) return;
    const { fase, oggi } = giorno, stagione = stagioneDi(oggi), stato = leggiStato();
    let ferma: (() => void) | null = null, annullato = false;
    void import("./neve/motore").then(({ avviaNeve }) => {
      if (annullato) return;
      ferma = avviaNeve({
        fase, oggi, vivo: !!stato && stato.stagione === stagione && stato.vivo,
        salva: (s) => { try { localStorage.setItem(CHIAVE_PUPAZZO, JSON.stringify({ stagione, vivo: s.vivo, volato: s.volato })); } catch { /* niente */ } },
      });
    });
    return () => { annullato = true; ferma?.(); };
  }, [giorno, accesa]);

  if (!giorno) return null;
  const cambia = () => {
    const ora = !accesa;
    try { if (ora) localStorage.removeItem(CHIAVE_SPENTA); else localStorage.setItem(CHIAVE_SPENTA, "1"); } catch { /* niente */ }
    setAccesa(ora);
  };
  // in alto a sinistra (in basso ci sono la pillola e il pupazzo), sotto il riquadro del login (z-9 < z-10): non copre mai i campi; nel tab viene dopo il modulo
  return (
    <button type="button" onClick={cambia} className="fixed left-3 top-3 z-[9] rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/30 transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white print:hidden">
      {accesa ? "❄ Ferma la neve" : "❄ Fai nevicare"}
    </button>
  );
}
