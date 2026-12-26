"use client";

import { useState } from "react";

/**
 * L'export genera un Excel (furgoni + riepilogo per station) lato server (può richiedere qualche
 * secondo su cluster grandi): usiamo fetch+blob invece di un semplice <a href>
 * così il bottone riflette il tempo reale di generazione, non solo il click.
 */
export function ExportExcelButton({ stationId }: { stationId: string | null }) {
  const [loading, setLoading] = useState(false), [errore, setErrore] = useState(false);

  const handleClick = async () => {
    setLoading(true); setErrore(false);
    try {
      const url = `/api/export/monthly${stationId ? `?station=${stationId}` : ""}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Export fallito (${res.status})`);
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? "fleetdsp_flotta.xlsx";

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setErrore(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
    <button
      onClick={handleClick}
      disabled={loading}
      className="btn-primary h-11 whitespace-nowrap px-[18px] text-[15px] disabled:opacity-60 disabled:cursor-wait"
    >
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden />
          Preparo il file…
        </span>
      ) : (
        "Scarica in Excel"
      )}
    </button>
    {errore && <p role="alert" className="mt-1 text-sm font-semibold text-danger">Non sono riuscito a preparare il file: riprova.</p>}
    </div>
  );
}
