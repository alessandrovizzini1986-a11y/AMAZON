"use client";

import { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as MappaLeaflet, Marker, Polygon } from "leaflet";
import "leaflet/dist/leaflet.css";
import { vertici, type Cella, type Punto } from "@/domain/gls/mappaZone";

export type FormaMappa = { codice: string; titolo: string; anelli: Punto[][]; centro: Punto; tinta: string; /** fa da sfondo */ spenta?: boolean };
export type PuntoMappa = { c: Cella; tinta: string; testo: string; /** da tenere nell'inquadratura */ conta: boolean };

/** Si apre dove stanno più zone: la metà più vicina al centro di tutte. Da lontano non si leggerebbe niente. */
function nelMezzo(zone: readonly FormaMappa[]): Punto[] {
  const di = (i: 0 | 1) => zone.map((z) => z.centro[i]).sort((a, b) => a - b)[zone.length >> 1], m = [di(0), di(1)], lontano = (c: Punto) => Math.hypot((c[0] - m[0]) * 1.4, c[1] - m[1]);
  return zone.map((z) => z.centro).sort((a, b) => lontano(a) - lontano(b)).slice(0, Math.max(2, Math.ceil(zone.length * 0.6)));
}

/**
 * La mappa di base delle zone di GLS, una sola per tutte le pagine. Con `punti` la zona scelta si apre: la mappa ci va sopra, le altre
 * si schiariscono e dentro compaiono i suoi punti. Alla base si chiedono solo le tessere.
 */
export function Mappa({ forme, scelta, punti, vista, attorno, onScegli, onPunto }: { forme: readonly FormaMappa[]; scelta: string | null; punti?: readonly PuntoMappa[] | null; /** cosa si vede quando nessuna zona è aperta */ vista: "mezzo" | "tutte"; /** le zone attorno a cui aprirsi, al posto del centro di tutte */ attorno?: readonly string[]; onScegli: (codice: string) => void; onPunto?: (testo: string) => void }) {
  const div = useRef<HTMLDivElement>(null), mappa = useRef<MappaLeaflet | null>(null), poligoni = useRef(new Map<string, Polygon>()), scritte = useRef(new Map<string, Marker>()), strato = useRef<LayerGroup | null>(null), L = useRef<typeof import("leaflet") | null>(null);
  const [pronta, setPronta] = useState(false), [errore, setErrore] = useState(false), ora = useRef({ forme, punti, attorno, onScegli, onPunto }), scrivi = useRef<() => void>(() => {});
  useEffect(() => { ora.current = { forme, punti, attorno, onScegli, onPunto }; });
  const quali = forme.map((z) => z.codice).join(), aperta = punti ? scelta : null;

  useEffect(() => {
    let vivo = true; const tenuti = poligoni.current, nomi = scritte.current;
    (async () => {
      const l = (await import("leaflet")).default;
      if (!vivo || !div.current) return;
      const fermo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // la rotella scorre la pagina, non ingrandisce la mappa
      const m = l.map(div.current, { scrollWheelZoom: false, zoomAnimation: !fermo, fadeAnimation: !fermo });
      L.current = l; mappa.current = m;
      l.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap", opacity: 0.6 }).addTo(m);
      for (const z of ora.current.forme) {
        const p = l.polygon(z.anelli, { weight: 1.5, color: "#fff", fillOpacity: 0.5 });
        p.on("click", () => ora.current.onScegli(z.codice));
        if (window.matchMedia("(hover: hover)").matches) p.bindTooltip(z.titolo, { sticky: true });
        tenuti.set(z.codice, p);
        nomi.set(z.codice, l.marker(z.centro, { interactive: false, keyboard: false, icon: l.divIcon({ className: "", iconSize: [28, 18], html: `<span style="display:block;text-align:center;font:700 12px/18px system-ui;color:#101828;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff">${z.codice}</span>` }) }));
      }
      // il codice si scrive solo dove ci sta: da lontano si accavallerebbero. Quello della zona aperta è già nel titolo
      scrivi.current = () => { const messi: [number, number][] = []; for (const [k, x] of nomi) { const q = m.latLngToContainerPoint(x.getLatLng()); if ((div.current?.dataset.aperta ?? "") === k || messi.some(([a, b]) => Math.abs(a - q.x) < 26 && Math.abs(b - q.y) < 16)) x.remove(); else { messi.push([q.x, q.y]); x.addTo(m); } } };
      m.on("zoomend", () => scrivi.current());
      m.setView([44.5, 11.34], 11, { animate: false });
      for (const p of tenuti.values()) p.addTo(m);
      strato.current = l.layerGroup().addTo(m);
      setPronta(true);
    })().catch(() => vivo && setErrore(true));
    return () => { vivo = false; mappa.current?.remove(); mappa.current = null; strato.current = null; tenuti.clear(); nomi.clear(); setPronta(false); };
  }, [quali]);

  useEffect(() => {
    if (!pronta) return;
    for (const z of forme) {
      const p = poligoni.current.get(z.codice), on = z.codice === scelta;
      p?.setStyle({ fillColor: z.tinta, color: on ? "#101828" : "#fff", weight: on ? 3 : 1.5, fillOpacity: aperta ? (on ? 0 : 0.14) : z.spenta ? 0.18 : 0.55 });
      if (on) p?.bringToFront();
    }
  }, [forme, scelta, aperta, pronta]);

  useEffect(() => {
    const m = mappa.current, l = L.current;
    if (!pronta || !m || !l) return;
    if (div.current) div.current.dataset.aperta = aperta ?? "";
    const p = aperta ? poligoni.current.get(aperta) : null, f = ora.current.forme, sue = f.filter((z) => ora.current.attorno?.includes(z.codice));
    if (p) m.fitBounds((ora.current.punti ?? []).filter((x) => x.conta).reduce((b, x) => b.extend(l.latLngBounds(vertici(x.c))), l.latLngBounds(p.getBounds().getSouthWest(), p.getBounds().getNorthEast())), { maxZoom: 15, padding: [14, 14] });
    else if (vista === "mezzo" && sue.length) m.fitBounds(l.latLngBounds(sue.flatMap((z) => z.anelli.flat())), { maxZoom: 13, padding: [30, 30] });
    else if (f.length) m.fitBounds(l.latLngBounds(vista === "mezzo" ? nelMezzo(f) : f.flatMap((z) => z.anelli.flat())), { padding: vista === "mezzo" ? [30, 30] : [8, 8] });
    scrivi.current();
  }, [aperta, vista, pronta]);

  useEffect(() => {
    const s = strato.current, l = L.current;
    if (!pronta || !s || !l) return;
    s.clearLayers();
    for (const x of punti ?? []) l.polygon(vertici(x.c), { stroke: true, color: "#fff", weight: 0.7, fillColor: x.tinta, fillOpacity: 0.72 }).on("click", () => ora.current.onPunto?.(x.testo)).addTo(s);
    // il bordo della zona sta sopra i suoi punti, e lascia passare il tocco
    const z = aperta && punti?.length ? ora.current.forme.find((x) => x.codice === aperta) : null;
    if (z) l.polygon(z.anelli, { fill: false, interactive: false, color: "#101828", weight: 2.5 }).addTo(s);
  }, [punti, aperta, pronta]);

  if (errore) return <p role="alert" className="rounded-control border border-warn bg-warn-soft p-3">La mappa non si apre adesso. Ricarica la pagina.</p>;
  return <div ref={div} className="z-0 h-[380px] w-full rounded-control border border-line md:h-[560px]" role="application" aria-label="Mappa delle zone di GLS" />;
}

/** I colori con il loro nome e quante zone o punti ne hanno: il colore non basta mai da solo. */
export const Legenda = ({ voci }: { voci: readonly { nome: string; tinta: string; quanti?: number }[] }) => <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">{voci.map((c) => <span key={c.nome} className="inline-flex items-center gap-1.5"><i aria-hidden className="inline-block h-3 w-3 rounded-sm border border-line" style={{ background: c.tinta }} />{c.nome}{c.quanti !== undefined && <b className="tabular-nums">{c.quanti}</b>}</span>)}</p>;
