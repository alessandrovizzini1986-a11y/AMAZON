"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { giorniMandati } from "@/lib/presenze/carica";
import type { SintesiGiorni } from "@/lib/personale/certificati";
import { malattieDelMese } from "./giorniTracking";

/**
 * Tracking contro certificati di malattia, subito dopo il controllo del mese (solo per il super admin: per gli altri il
 * sito non risponde e il riquadro non c'è). Aspetta che il browser abbia mandato al sito i giorni del tracking appena letto.
 * `quando` cambia a ogni controllo: il riquadro si rilegge.
 */
export function MalattieMese({ mese, quando }: { mese: string; quando: number }) {
  const [s, setS] = useState<SintesiGiorni | null>(null);
  useEffect(() => {
    let vivo = true;
    setS(null);
    giorniMandati().then(() => malattieDelMese(mese)).then((x) => { if (vivo) setS(x); }).catch(() => {});
    return () => { vivo = false; };
  }, [mese, quando]);
  if (!s) return null;
  const casi = s.senzaCertificato + s.lavoro + s.altra;
  return (
    <div className={`mb-3 rounded-control border px-3 py-2 text-sm ${casi ? "border-warn/40 bg-warn-soft" : s.giorniMalattia > s.nonGiudicabili ? "border-line bg-ok-soft" : "border-line bg-surface"}`} role="status">
      <b>Malattie e certificati del mese.</b>{" "}
      {casi ? (<>
        Da guardare prima di chiudere il mese: {[
          s.senzaCertificato && `${s.senzaCertificato === 1 ? "1 persona" : `${s.senzaCertificato} persone`} in malattia senza certificato (${s.giorniSenza === 1 ? "1 giorno" : `${s.giorniSenza} giorni`})`,
          s.lavoro && `${s.lavoro} al lavoro con un certificato in corso (${s.giorniLavoro === 1 ? "1 giorno" : `${s.giorniLavoro} giorni`})`,
          s.altra && `${s.altra} con ferie o permesso al posto della malattia (${s.giorniAltra === 1 ? "1 giorno" : `${s.giorniAltra} giorni`})`,
        ].filter(Boolean).join(", ")}.
      </>) : <>{!s.giorniMalattia ? "Nei tracking letti non c'è nessun giorno di malattia." : s.giorniMalattia === s.nonGiudicabili ? "" : "✓ Nei giorni che ho potuto controllare la malattia ha il suo certificato, e nessuno era al lavoro con un certificato in corso."}</>}
      {s.nonGiudicabili > 0 && <> {s.nonGiudicabili === 1 ? "Un giorno di malattia non si può" : `${s.nonGiudicabili} giorni di malattia non si possono`} ancora controllare: i certificati non arrivano fin lì.</>}
      {s.stationSenzaTracking.length > 0 && <> Manca il tracking di {s.stationSenzaTracking.join(", ")}.</>}{" "}
      <Link className="font-semibold underline" href={`/personale-assenze/certificati?mese=${mese}#tracking`}>Vedi persona per persona</Link>
    </div>
  );
}
