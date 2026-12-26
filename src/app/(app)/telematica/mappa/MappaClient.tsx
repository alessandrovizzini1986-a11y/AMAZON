"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CircleMarker, Map as MappaLeaflet } from "leaflet";
import "leaflet/dist/leaflet.css";
import { Guida } from "@/components/Guida";
import { inMovimento, muto } from "@/domain/telematicaLive";

type Posizione = { fonte: "TARGA" | "FLOTTAWEB"; targa: string; nome: string; lat: number; lon: number; velocita: number; quando: string | null; stato: string; station: string | null; autista: string | null };
type Esito = { posizioni: Posizione[]; errori: { fonte: string; messaggio: string; passo?: string | null }[]; lettoIl: string };

const FONTE = { TARGA: "Targa", FLOTTAWEB: "FlottaWeb" } as const;
const ora = (iso: string | null) => (iso ? new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
/** in movimento = verde, fermo = grigio, senza segnale da più di un giorno = rosso (regola unica in src/domain/telematicaLive.ts) */
const vecchio = (p: Posizione) => muto(p);
const colore = (p: Posizione) => (vecchio(p) ? "#dc2626" : p.velocita > 3 ? "#059669" : "#64748b");
const testo = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

export function MappaClient({ flotta, iniziale = "TUTTE", superAdmin = false }: { flotta: { targa: string; station: string }[]; iniziale?: string; /** utente e password dei portali GPS li cambia solo lui */ superAdmin?: boolean }) {
  const [dati, setDati] = useState<Esito | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [station, setStation] = useState(iniziale);
  const [cerca, setCerca] = useState("");
  const div = useRef<HTMLDivElement>(null);
  const mappa = useRef<MappaLeaflet | null>(null);
  const segni = useRef<Map<string, CircleMarker>>(new Map());
  const inquadrata = useRef("");

  const carica = useCallback(async () => {
    try {
      const r = await fetch("/api/telematica/posizioni", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setDati(await r.json()); setErrore(null);
    } catch { setErrore("Non riesco a leggere le posizioni: riprovo tra un minuto."); }
  }, []);
  // si aggiorna solo mentre la scheda è in vista: una mappa dimenticata aperta non consuma niente
  useEffect(() => {
    carica();
    const t = setInterval(() => { if (document.visibilityState === "visible") carica(); }, 60000);
    const torna = () => { if (document.visibilityState === "visible") carica(); };
    document.addEventListener("visibilitychange", torna);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", torna); };
  }, [carica]);

  const stations = useMemo(() => [...new Set((dati?.posizioni ?? []).map((p) => p.station ?? "Senza station"))].sort(), [dati]);
  const visibili = useMemo(() => {
    const q = cerca.trim().toUpperCase();
    return (dati?.posizioni ?? []).filter((p) => (station === "TUTTE" || (p.station ?? "Senza station") === station) && (!q || p.targa.includes(q) || p.nome.toUpperCase().includes(q)));
  }, [dati, station, cerca]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!vivo || !div.current) return;
      if (!mappa.current) {
        mappa.current = L.map(div.current).setView([44.5, 11.3], 8);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(mappa.current);
      }
      const m = mappa.current, tenuti = new Set<string>();
      for (const p of visibili) {
        const k = `${p.fonte}|${p.targa}`; tenuti.add(k);
        const scheda = `<b>${testo(p.targa)}</b>${p.station ? ` · ${testo(p.station)}` : ""}<br>${p.velocita > 3 ? `In movimento, ${Math.round(p.velocita)} km/h` : "Fermo"}<br>Ultimo segnale: ${ora(p.quando)}${p.autista ? `<br>Autista: ${testo(p.autista)}` : ""}<br><span style="color:#64748b">${FONTE[p.fonte]}</span><br><a href="https://www.google.com/maps?q=${p.lat},${p.lon}" target="_blank" rel="noreferrer">Apri in Google Maps</a>`;
        const s = segni.current.get(k);
        if (s) { s.setLatLng([p.lat, p.lon]).setStyle({ fillColor: colore(p) }).setPopupContent(scheda).setTooltipContent(p.targa); }
        else segni.current.set(k, L.circleMarker([p.lat, p.lon], { radius: 8, color: "#fff", weight: 2, fillColor: colore(p), fillOpacity: 1 }).bindPopup(scheda).bindTooltip(p.targa, { direction: "top", offset: [0, -6] }).addTo(m));
      }
      for (const [k, s] of segni.current) if (!tenuti.has(k)) { s.remove(); segni.current.delete(k); }
      // inquadro i mezzi solo quando cambia il filtro, non a ogni aggiornamento (altrimenti la mappa salta mentre la guardi)
      const chiave = `${station}|${cerca}|${visibili.length > 0}`;
      if (visibili.length && inquadrata.current !== chiave) { inquadrata.current = chiave; m.fitBounds(L.latLngBounds(visibili.map((p) => [p.lat, p.lon] as [number, number])).pad(0.15), { maxZoom: 15 }); }
    })();
    return () => { vivo = false; };
  }, [visibili, station, cerca]);
  useEffect(() => () => { mappa.current?.remove(); mappa.current = null; }, []);

  const vai = (p: Posizione) => { mappa.current?.setView([p.lat, p.lon], 16); segni.current.get(`${p.fonte}|${p.targa}`)?.openPopup(); };
  const inMoto = visibili.filter((p) => inMovimento(p)).length, muti = visibili.filter(vecchio).length;
  // copertura: quanti mezzi della flotta (della station scelta) la telematica vede; gli altri non sono sulla mappa
  const copertura = useMemo(() => {
    if (!dati) return null;
    const viste = new Set(dati.posizioni.map((p) => p.targa.toUpperCase()));
    const mie = flotta.filter((v) => station === "TUTTE" || v.station === station);
    const fuori = mie.filter((v) => !viste.has(v.targa)).map((v) => v.targa).sort();
    return { flotta: mie.length, viste: mie.length - fuori.length, fuori };
  }, [dati, flotta, station]);

  // i portali che adesso non rispondono: dei loro furgoni non si dice «non trasmettono», non lo si sa
  const nonLetti = [...new Set((dati?.errori ?? []).map((e) => FONTE[e.fonte as keyof typeof FONTE] ?? e.fonte))].join(" e ");
  return (
    <div className="flex flex-col gap-3">
      {errore && <p className="text-sm text-red-700">{errore}</p>}
      {dati?.errori.map((e) => <p key={e.fonte} className="text-sm text-amber-700">Portale {FONTE[e.fonte as keyof typeof FONTE] ?? e.fonte}: {e.messaggio}{superAdmin && e.passo === "credenziali" && <> <Link href="/portali" className="font-semibold text-brand underline">Apri Portali fornitori</Link></>}</p>)}
      {copertura && copertura.flotta > 0 && (
        <details className={`rounded-control px-3 py-2 text-sm ${copertura.fuori.length ? "bg-warn-soft" : "bg-ok-soft"}`}>
          <summary className="cursor-pointer">
            <b>Sulla mappa ci sono {copertura.viste} furgoni su {copertura.flotta}{station === "TUTTE" ? "" : ` di ${station}`} ({Math.round((copertura.viste / copertura.flotta) * 100)}%)</b>
            {copertura.fuori.length ? (nonLetti ? `: gli altri ${copertura.fuori.length} non li vedo, perché adesso non riesco a leggere ${nonLetti}. Tocca per l'elenco.` : `: gli altri ${copertura.fuori.length} non trasmettono a Targa né a FlottaWeb. Tocca per l'elenco.`) : ": il GPS li vede tutti."}
            <Guida cosa="Quanti dei nostri furgoni la mappa vede davvero." da="L'elenco dei furgoni del sito (senza dismessi e sostitutivi) e le posizioni lette adesso da Targa e FlottaWeb." come="I furgoni in elenco di cui c'è una posizione, diviso tutti i furgoni in elenco (della station scelta)." perche="Pochi furgoni sulla mappa non vuol dire pochi furgoni in strada: quelli senza GPS qui non ci sono." />
          </summary>
          {copertura.fuori.length > 0 && <p className="mt-2 font-mono text-xs">{copertura.fuori.join(" · ")}</p>}
        </details>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="input w-auto" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station">
          <option value="TUTTE">Tutte le station</option>
          {stations.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input className="input w-40" placeholder="Cerca una targa" value={cerca} onChange={(e) => setCerca(e.target.value)} aria-label="Cerca targa" />
        <span className="text-slate-600">{!dati ? "Carico le posizioni…" : <>{visibili.length} furgoni · <span className="text-emerald-700">{inMoto} in movimento</span> · {visibili.length - inMoto - muti} fermi{muti ? <> · <span className="text-red-700">{muti} senza segnale da oltre un giorno</span></> : null}<Guida cosa="Quanti furgoni ci sono sulla mappa: in movimento (verdi), fermi (grigi), senza segnale da più di un giorno (rossi). Tocca una riga dell'elenco per trovare il furgone." da="I portali Targa e FlottaWeb, letti in questo momento. La station viene dall'elenco dei furgoni." come="In movimento = sopra i 3 km/h. Senza segnale = l'ultima posizione ha più di 24 ore. Tutti gli altri sono fermi." perche="Per vedere subito dove sono i furgoni e quali non trasmettono più." /></>}</span>
        <span className="ml-auto text-slate-500">{dati ? `Aggiornata alle ${new Date(dati.lettoIl).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })}` : "Carico…"}</span>
        <button className="btn-secondary" onClick={carica}>Aggiorna</button>
      </div>
      <div className="grid gap-3 lg:grid-cols-[1fr_20rem]">
        <div ref={div} className="h-[60vh] min-h-[22rem] w-full overflow-hidden rounded-lg border border-slate-200 lg:h-[72vh]" />
        <div className="card max-h-[40vh] overflow-y-auto p-0 lg:max-h-[72vh]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white"><tr className="text-left text-slate-500"><th className="px-3 py-2">Targa</th><th className="px-2 py-2">Station</th><th className="px-2 py-2">Stato</th></tr></thead>
            <tbody>
              {visibili.map((p) => (
                <tr key={`${p.fonte}|${p.targa}`} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => vai(p)}>
                  <td className="px-3 py-1.5 font-medium">{p.targa}</td>
                  <td className="px-2 py-1.5">{p.station ?? "—"}</td>
                  <td className="px-2 py-1.5" style={{ color: colore(p) }}>{vecchio(p) ? `Nessun segnale dal ${ora(p.quando)}` : p.velocita > 3 ? `${Math.round(p.velocita)} km/h` : "Fermo"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
