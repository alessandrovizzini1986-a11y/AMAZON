"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Map as MappaLeaflet, Polygon } from "leaflet";
import "leaflet/dist/leaflet.css";
import { COLORE_RESA, type ZonaInMappa } from "./mappa";

/** Si apre dove stanno più zone: la metà più vicina al centro di tutte. Da lontano non si leggerebbe niente. */
function nelMezzo(zone: ZonaInMappa[]): [number, number][] {
  const di = (i: 0 | 1) => zone.map((z) => z.centro[i]).sort((a, b) => a - b)[zone.length >> 1], m = [di(0), di(1)], lontano = (c: [number, number]) => Math.hypot((c[0] - m[0]) * 1.4, c[1] - m[1]);
  return zone.map((z) => z.centro).sort((a, b) => lontano(a) - lontano(b)).slice(0, Math.max(2, Math.ceil(zone.length * 0.6)));
}

/** La mappa delle zone di GLS: il codice è scritto sopra, un tocco apre quello che si sa. Alla base si chiedono solo le tessere. */
export function MappaZone({ zone }: { zone: ZonaInMappa[] }) {
  const div = useRef<HTMLDivElement>(null), mappa = useRef<MappaLeaflet | null>(null), forme = useRef(new Map<string, Polygon>()), vista = useRef<{ tutte: () => void; vicino: () => void } | null>(null);
  const [scelta, setScelta] = useState<string | null>(null), [modo, setModo] = useState<"zona" | "resa">("zona"), [errore, setErrore] = useState(false), [pronta, setPronta] = useState(false);
  useEffect(() => {
    let vivo = true; const tenute = forme.current;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!vivo || !div.current) return;
      // la rotella scorre la pagina, non ingrandisce la mappa
      const m = L.map(div.current, { scrollWheelZoom: false }), tutte = L.featureGroup(), scritte: [import("leaflet").Marker, Polygon][] = [];
      mappa.current = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap", opacity: 0.55 }).addTo(m);
      for (const z of zone) {
        const p = L.polygon(z.anelli, { weight: 1.5, color: "#fff", fillOpacity: 0.5 }).addTo(tutte);
        p.on("click", () => setScelta(z.codice)).on("mouseover", () => p.setStyle({ fillOpacity: 0.75 })).on("mouseout", () => p.setStyle({ fillOpacity: 0.5 }));
        const l = L.marker(z.centro, { interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [28, 18], html: `<span style="display:block;text-align:center;font:700 12px/18px system-ui;color:#101828;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff">${z.codice}</span>` }) });
        scritte.push([l, p]);
        tenute.set(z.codice, p);
      }
      tutte.addTo(m);
      // il codice si scrive solo dove ci sta: da lontano si accavallerebbero
      const scrivi = () => { const messi: [number, number][] = []; for (const [l] of scritte) { const q = m.latLngToContainerPoint(l.getLatLng()); if (messi.some(([x, y]) => Math.abs(x - q.x) < 26 && Math.abs(y - q.y) < 16)) l.remove(); else { messi.push([q.x, q.y]); l.addTo(m); } } };
      m.on("zoomend", scrivi);
      vista.current = { tutte: () => m.fitBounds(tutte.getBounds(), { padding: [8, 8] }), vicino: () => m.fitBounds(L.latLngBounds(nelMezzo(zone)), { padding: [30, 30] }) };
      vista.current.vicino(); scrivi();
      setPronta(true);
    })().catch(() => vivo && setErrore(true));
    return () => { vivo = false; mappa.current?.remove(); mappa.current = null; tenute.clear(); setPronta(false); };
  }, [zone]);
  useEffect(() => {
    if (!pronta) return;
    for (const z of zone) { const p = forme.current.get(z.codice), on = z.codice === scelta; p?.setStyle({ fillColor: modo === "resa" ? COLORE_RESA[z.colore].tinta : z.tinta, color: on ? "#101828" : "#fff", weight: on ? 3.5 : 1.5 }); if (on) p?.bringToFront(); }
  }, [zone, scelta, modo, pronta]);
  const scegli = (c: string) => { setScelta(c || null); const p = forme.current.get(c); if (p) mappa.current?.fitBounds(p.getBounds(), { maxZoom: 14, padding: [20, 20] }); };
  const z = zone.find((x) => x.codice === scelta) ?? null;
  const pill = (on: boolean) => `min-h-[40px] rounded-full border px-4 text-[14px] font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised"}`;
  return (
    <div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={pill(modo === "zona")} aria-pressed={modo === "zona"} onClick={() => setModo("zona")}>Un colore per zona</button>
        <button type="button" className={pill(modo === "resa")} aria-pressed={modo === "resa"} onClick={() => setModo("resa")}>Colora per consegnati</button>
        <select aria-label="Scegli una zona" className="input min-h-[40px] w-auto" value={scelta ?? ""} onChange={(e) => scegli(e.target.value)}><option value="">Scegli una zona</option>{zone.map((x) => <option key={x.codice} value={x.codice}>{x.titolo}</option>)}</select>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-[14px] font-semibold text-brand"><button type="button" className="min-h-[36px] underline" onClick={() => vista.current?.vicino()}>Vedi Bologna</button><button type="button" className="min-h-[36px] underline" onClick={() => vista.current?.tutte()}>Vedi tutte le zone</button></div>
      {modo === "resa" && <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">{Object.values(COLORE_RESA).map((c) => <span key={c.nome} className="inline-flex items-center gap-1.5"><i aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: c.tinta }} />{c.nome}</span>)}</p>}
      {errore && <p role="alert" className="mt-3 rounded-control border border-warn bg-warn-soft p-3">La mappa non si apre adesso. Ricarica la pagina.</p>}
      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_300px]">
        <div ref={div} className="z-0 h-[420px] w-full rounded-control border border-line md:h-[560px]" role="application" aria-label="Mappa delle zone di GLS" />
        <div aria-live="polite" className="rounded-control border border-line p-4">
          {!z ? <p className="text-[15px]">Tocca una zona per vedere chi ci va e come va.</p> : <>
            <h3 className="text-[17px] font-semibold">{z.titolo}</h3>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14.5px]">{z.righe.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-muted">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}</dl>
            <Link href={z.href} className="btn-secondary mt-3 inline-flex">Apri la zona {z.codice}</Link>
          </>}
        </div>
      </div>
    </div>
  );
}
