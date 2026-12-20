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
    <div className={`mb-3 rounded-control border px-3 py-2 text-sm ${casi ? "border-warn/40 bg-warn-soft" : "border-line bg-ok-soft"}`} role="status">
      <b>Malattie e certificati del mese.</b>{" "}
      {casi ? (<>
        Prima di chiudere il mese guarda: {s.senzaCertificato} {s.senzaCertificato === 1 ? "persona" : "persone"} con giorni di malattia senza certificato ({s.giorniSenza} giorni),{" "}
        {s.lavoro} con giorni lavorati durante un certificato ({s.giorniLavoro}), {s.altra} con ferie o permesso al posto della malattia ({s.giorniAltra}).
      </>) : <>Tutti i {s.giorniMalattia} giorni di malattia del tracking hanno il loro certificato, e nessuno risulta al lavoro con un certificato in corso.</>}
      {s.nonGiudicabili > 0 && <> {s.nonGiudicabili} giorni di malattia non si possono ancora giudicare: il registro dei certificati non arriva fin lì.</>}
      {s.stationSenzaTracking.length > 0 && <> Manca il tracking di {s.stationSenzaTracking.join(", ")}.</>}{" "}
      <Link className="font-semibold underline" href={`/personale-assenze/certificati?mese=${mese}#tracking`}>Vedi persona per persona</Link>
    </div>
  );
}
