"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { dentroZona } from "@/domain/gls/mappaZone";
import { Legenda, Mappa } from "./MappaBase";
import { COLORE_RESA, COLORE_RISERVE, VISTE, fraseVista, legendaVista, puntiVista, type Vista, type ZonaInMappa } from "./mappa";

const COME = { zona: "Un colore per zona", resa: "Pacchi consegnati", riserve: "Chi può sostituire" } as const;
type Come = keyof typeof COME;
const pill = (on: boolean) => `min-h-[40px] rounded-full border px-3.5 text-[14px] font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised"}`;

/**
 * Le zone di GLS sulla mappa. Toccandone una la mappa ci va sopra e mostra cosa c'è dentro: dove si consegna di più, dove si torna
 * indietro, se sono privati o aziende. Con `fissa` è già aperta su quella zona (la scheda della zona).
 */
export function MappaZone({ zone, privati, fissa }: { zone: ZonaInMappa[]; /** quota a privati in tutte le zone */ privati: number | null; fissa?: string }) {
  const [toccata, setToccata] = useState<string | null>(null), [come, setCome] = useState<Come>("zona"), [vista, setVista] = useState<Vista>("quante"), [largo, setLargo] = useState<"mezzo" | "tutte">("mezzo"), [punto, setPunto] = useState<string | null>(null), testa = useRef<HTMLDivElement>(null);
  const scelta = fissa ?? toccata, z = zone.find((x) => x.codice === scelta) ?? null, vicina = fissa && toccata !== fissa ? zone.find((x) => x.codice === toccata) : undefined;
  const dentro = useMemo(() => (z?.dentro ? dentroZona(z.dentro, z.giorniMappa) : null), [z]), punti = useMemo(() => (z ? (dentro ? puntiVista(dentro, vista) : []) : null), [z, dentro, vista]);
  const conRiserve = zone.some((x) => x.riserve), forme = useMemo(() => zone.map((x) => ({ ...x, tinta: come === "resa" ? COLORE_RESA[x.colore].tinta : come === "riserve" && x.riserve ? COLORE_RISERVE[x.riserve].tinta : x.tinta })), [zone, come]);
  const scegli = useCallback((c: string | null) => {
    setToccata(c); setPunto(null);
    // sul telefono titolo, scelta e mappa devono stare insieme nello schermo; sul computer ci si muove solo se il titolo è uscito
    if (!fissa) requestAnimationFrame(() => { const t = testa.current; if (t && (window.innerWidth < 768 || t.getBoundingClientRect().top < 70)) t.scrollIntoView({ block: "start" }); });
  }, [fissa]);
  const chiPrima = (k: Come) => (k === "resa" ? Object.entries(COLORE_RESA).map(([n, c]) => ({ ...c, quanti: zone.filter((x) => x.colore === n).length })) : Object.entries(COLORE_RISERVE).map(([n, c]) => ({ ...c, quanti: zone.filter((x) => x.riserve === n).length }))).filter((c) => c.quanti);
  return (
    <div ref={testa} className="mt-3 flex scroll-mt-20 flex-col gap-3">
      {!z ? <>
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(COME) as Come[]).filter((k) => k !== "riserve" || conRiserve).map((k) => <button key={k} type="button" className={pill(come === k)} aria-pressed={come === k} onClick={() => setCome(k)}>{COME[k]}</button>)}
          <select aria-label="Scegli una zona" className="input min-h-[40px] w-auto" value="" onChange={(e) => e.target.value && scegli(e.target.value)}><option value="">Scegli una zona</option>{zone.map((x) => <option key={x.codice} value={x.codice}>{x.titolo}</option>)}</select>
        </div>
        {come !== "zona" && <Legenda voci={chiPrima(come)} />}
      </> : <>
        {!fissa && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><h3 className="text-[19px] font-semibold">{z.titolo}</h3><button type="button" className="btn-secondary min-h-[40px]" onClick={() => scegli(null)}>‹ Tutte le zone</button></div>}
        {dentro ? <>
          <div className="flex flex-wrap gap-2">{(Object.keys(VISTE) as Vista[]).map((k) => <button key={k} type="button" className={pill(vista === k)} aria-pressed={vista === k} onClick={() => { setVista(k); setPunto(null); }}>{VISTE[k]}</button>)}</div>
          <p className="text-[16px] font-semibold leading-snug">{fraseVista(dentro, vista, privati)}</p>
        </> : <p className="text-[15px]">Cosa c&apos;è dentro questa zona non lo so ancora: si riempie con i prossimi giri di Bettermile.</p>}
      </>}
      <div className={z && !fissa ? "grid gap-3 lg:grid-cols-[1fr_300px]" : ""}>
        <div className="flex flex-col gap-2">
          <Mappa forme={forme} scelta={scelta} punti={punti} vista={largo} onScegli={fissa ? setToccata : scegli} onPunto={setPunto} />
          {!z ? <div className="flex flex-wrap items-center justify-between gap-x-4"><p className="text-[15px]">Tocca una zona per vedere cosa c&apos;è dentro.</p><button type="button" className="min-h-[40px] text-[14px] font-semibold text-brand underline" onClick={() => setLargo(largo === "mezzo" ? "tutte" : "mezzo")}>{largo === "mezzo" ? "Vedi tutte le zone" : "Vedi Bologna"}</button></div>
            : <>{dentro && <Legenda voci={legendaVista(dentro, vista)} />}<p aria-live="polite" className="text-[15px]">{vicina ? <><b>{vicina.titolo}</b> è qui accanto. <Link href={vicina.href} className="font-semibold text-brand underline">Apri la zona</Link></> : punto ?? (dentro ? "Tocca un punto per i suoi numeri, o una zona accanto." : "Tocca una zona accanto per passare a quella.")}</p></>}
        </div>
        {z && !fissa && <div className="rounded-control border border-line p-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14.5px]">{z.righe.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-muted">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}</dl>
          <Link href={z.href} className="btn-secondary mt-3 inline-flex">Apri la zona {z.codice}</Link>
        </div>}
      </div>
    </div>
  );
}
