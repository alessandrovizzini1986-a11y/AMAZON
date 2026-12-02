"use client";

import { useEffect, useState } from "react";

const rtf = typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat("it-IT", { numeric: "auto" }) : null;
const completo = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

/** "5 minuti fa", "ieri", "3 giorni fa": quanto è vecchio un dato. */
export function tempoFa(iso: string, adesso = Date.now()): string {
  const s = Math.round((Date.parse(iso) - adesso) / 1000);
  const a = Math.abs(s);
  if (!rtf) return completo(iso);
  if (a < 60) return "adesso";
  if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (a < 86400 * 30) return rtf.format(Math.round(s / 86400), "day");
  if (a < 86400 * 365) return rtf.format(Math.round(s / (86400 * 30)), "month");
  return rtf.format(Math.round(s / (86400 * 365)), "year");
}

/**
 * Quanto è vecchio un dato arrivato da un file: «aggiornato 5 minuti fa», con data e ora complete al passaggio del mouse.
 * Oltre `vecchioDopo` giorni diventa arancio. Si aggiorna da solo ogni minuto.
 */
export function Aggiornato({ il, prefisso = "aggiornato", vecchioDopo }: { il: string | null | undefined; prefisso?: string; vecchioDopo?: number }) {
  const [ora, setOra] = useState<number | null>(null);
  useEffect(() => { setOra(Date.now()); const t = setInterval(() => setOra(Date.now()), 60000); return () => clearInterval(t); }, []);
  if (!il) return <span className="text-ink-muted">{prefisso} mai</span>;
  const vecchio = vecchioDopo !== undefined && ora !== null && ora - Date.parse(il) > vecchioDopo * 86400000;
  return (
    <time dateTime={il} title={completo(il)} className={vecchio ? "font-semibold text-warn" : undefined}>
      {prefisso} {ora === null ? `il ${completo(il)}` : tempoFa(il, ora)}{vecchio ? " ⚠" : ""}
    </time>
  );
}
