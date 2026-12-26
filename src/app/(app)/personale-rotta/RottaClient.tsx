"use client";

import { BadgeDato } from "@/components/BadgeDato";

import { useMemo, useState } from "react";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { perPersona, type RigaRotta } from "@/domain/personale/costoRotta";
import { espandi, type RigheCompatte } from "./compatta";
import { fraseRotta, infoRotta } from "./sintesi";

const eur = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" });
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const th = "px-2 py-1.5 text-left text-xs font-semibold text-slate-600 border-b border-slate-300 whitespace-nowrap", thn = th + " text-right";
const td = "px-2 py-1.5 border-b border-slate-100", tdn = td + " text-right tabular-nums";
const mediana = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const unDecimale = (n: number) => Math.round(n * 10) / 10;
type Ordine = "costoRotta" | "costoAssenze" | "rotte" | "ggAssenze" | "senzaAssenze";
type Tipo = "" | "FT" | "PT";
const NOME_ORDINE: Record<Ordine, string> = { costoRotta: "costo per rotta più alto", costoAssenze: "costo delle assenze più alto", ggAssenze: "più giorni di assenza", rotte: "meno rotte", senzaAssenze: "costo per rotta senza assenze più alto" };
const scorri = () => document.getElementById("driver")?.scrollIntoView({ behavior: "smooth", block: "start" });
/** Righe dell'elenco degli autisti mostrate subito: il resto si apre con un pulsante o si trova con la ricerca. */
const RIGHE_SUBITO = 60;
type TestoGuida = { cosa: string; da: string; come?: string; perche?: string };
/** Fatturato Amazon e rotte fatturate (contaRotte) per «AAAA-MM|DS»: la base delle percentuali (docs/ux-guida/PROMPT_percentuali.md). */
export type FattRotte = Record<string, { fatturato: number; rotte: number }>;
const PER_ROTTA = "del fatturato per rotta";

export function RottaClient({ compatte, mesi, mesiPayroll, mesiBuste, esclusi, fatt = {} }: { compatte: RigheCompatte; mesi: string[]; mesiPayroll: string[]; mesiBuste: string[]; esclusi: number; fatt?: FattRotte }) {
  const [mese, setMese] = useState(mesi[mesi.length - 1] ?? "");
  const [station, setStation] = useState("");
  const [ordine, setOrdine] = useState<Ordine>("costoRotta");
  const [cerca, setCerca] = useState("");
  // le mediane in alto aprono l'elenco dei soli full time o part-time (i numeri in alto restano su tutti i driver in elenco)
  const [tipo, setTipo] = useState<Tipo>("");
  // elenco lungo: prima le prime righe, il resto a richiesta. Numeri in alto, tabella per station, ricerca ed Excel lavorano sempre su tutti i driver
  const [tutte, setTutte] = useState(false);
  const righe = useMemo(() => espandi(compatte), [compatte]);
  const delPeriodo = useMemo(() => (mese === "TUTTI" ? perPersona(righe) : righe.filter((r) => r.mese === mese)), [righe, mese]);
  const stations = useMemo(() => [...new Set(delPeriodo.map((r) => r.station).filter(Boolean))].sort(), [delPeriodo]);
  const filtrate = useMemo(() => delPeriodo.filter((r) => (!station || r.station === station) && (!cerca || r.nome.toLowerCase().includes(cerca.toLowerCase()))), [delPeriodo, station, cerca]);
  const ordinate = useMemo(() => [...filtrate].sort((a, b) =>
    ordine === "costoAssenze" ? b.costoAssenze - a.costoAssenze : ordine === "senzaAssenze" ? (b.costoRottaSenzaAssenze ?? -1) - (a.costoRottaSenzaAssenze ?? -1) : ordine === "rotte" ? a.rotte - b.rotte : ordine === "ggAssenze" ? b.ggAssenze - a.ggAssenze
      : (b.costoRotta ?? Infinity) - (a.costoRotta ?? Infinity)), [filtrate, ordine]);
  const somma = (l: RigaRotta[]) => {
    const costo = l.reduce((s, r) => s + r.costo, 0), rotte = l.reduce((s, r) => s + r.rotte, 0), gg = l.reduce((s, r) => s + r.ggAssenze, 0), ass = l.reduce((s, r) => s + r.costoAssenze, 0);
    return { driver: l.length, costo, rotte, gg, ass, costoRotta: rotte ? costo / rotte : null, senza: rotte + gg ? costo / (rotte + gg) : null, perse: rotte + gg ? gg / (rotte + gg) : 0 };
  };
  const tot = somma(filtrate);
  // Fatturato e rotte fatturate dello stesso perimetro: i mesi scelti e la DS (DLZ3 in DLZ2, DVN5 e DVN6 in DVN1) o, per tutte
  // le station, tutte le DS fatturate. Se un mese non è fatturato (per la DS, o del tutto) la base manca: niente percentuale.
  const mesiSel = mese === "TUTTI" ? mesi : [mese];
  const base = (st: string) => {
    let f = 0, r = 0;
    for (const m of mesiSel) {
      const chiavi = st ? [`${m}|${dsAmazon(st)}`] : Object.keys(fatt).filter((k) => k.startsWith(`${m}|`));
      if (!chiavi.length || chiavi.some((k) => !fatt[k]?.rotte)) return null;
      for (const k of chiavi) { f += fatt[k].fatturato; r += fatt[k].rotte; }
    }
    return { fatturato: f, perRotta: f / r };
  };
  const baseTot = base(station);
  const pesoRotta = (v: number | null | undefined, b = baseTot) => fmtQuota(quota(v, b?.perRotta), PER_ROTTA);
  const medFT = mediana(filtrate.filter((r) => !r.pctPt && r.costoRotta != null).map((r) => r.costoRotta!));
  const medPT = mediana(filtrate.filter((r) => r.pctPt && r.costoRotta != null).map((r) => r.costoRotta!));
  // chi non ha una station ha una riga sua, in fondo: così il totale della tabella è lo stesso dei numeri in testa
  const perStation = useMemo(() => [...stations, ...(delPeriodo.some((r) => !r.station) ? [""] : [])].map((s) => ({ s, ...somma(delPeriodo.filter((r) => (r.station || "") === s)) })).sort((a, b) => Number(!a.s) - Number(!b.s) || (b.costoRotta ?? 0) - (a.costoRotta ?? 0)), [delPeriodo, stations]);
  const totStation = somma(delPeriodo);
  const stimate = filtrate.filter((r) => r.rotteStimate).length;
  const inTabella = tipo ? ordinate.filter((r) => (tipo === "PT" ? !!r.pctPt : !r.pctPt)) : ordinate;
  const totTabella = somma(inTabella);
  const apri = (o: Ordine, t: Tipo = "") => { setOrdine(o); setTipo(t); setTutte(false); requestAnimationFrame(scorri); };
  const primi = (l: RigaRotta[], f: (r: RigaRotta) => number | null, n = 5): [string, string][] =>
    l.filter((r) => (f(r) ?? 0) > 0).sort((a, b) => (f(b) ?? 0) - (f(a) ?? 0)).slice(0, n).map((r) => [r.nome, eur(f(r)!)]);
  const ft = filtrate.filter((r) => !r.pctPt && r.costoRotta != null), pt = filtrate.filter((r) => r.pctPt && r.costoRotta != null);
  // vicino alla mediana: i driver con il costo per rotta più vicino a quello in mezzo
  const vicini = (l: RigaRotta[], m: number | null): [string, string][] => (m == null ? [] : [...l].sort((a, b) => Math.abs(a.costoRotta! - m) - Math.abs(b.costoRotta! - m)).slice(0, 5).map((r) => [r.nome, eur(r.costoRotta!)]));

  const excel = async () => {
    const ExcelJS = (await import("exceljs")).default;
    const { tabella, scarica } = await import("@/lib/presenze/excelUtil");
    const wb = new ExcelJS.Workbook();
    const e = "#,##0.00";
    tabella(wb.addWorksheet("Driver"), "Driver", [
      { name: "Nome", width: 30 }, { name: "Matricola" }, { name: "Station" }, { name: "Fonte del costo" }, { name: "Part-time %" }, { name: "Mesi" }, { name: "Costo €", numFmt: e }, { name: "Rotte" }, { name: "Rotte stimate" },
      { name: "Gg malattia" }, { name: "Gg infortunio" }, { name: "Gg altre assenze" }, { name: "Gg ferie e ROL" }, { name: "Costo per rotta €", numFmt: e }, { name: "Costo per rotta senza assenze €", numFmt: e }, { name: "Costo delle assenze €", numFmt: e },
    ], ordinate.map((r) => [r.nome, r.matr, r.station, r.fonte === "payroll" ? "payroll" : r.fonte === "buste" ? "buste (stima)" : "payroll + buste", r.pctPt || 100, r.mese, r.costo, r.rotte, r.rotteStimate ? "SI" : "", r.ggMalattia, r.ggInfortunio, r.ggAltre, r.ggFerieRol, r.costoRotta, r.costoRottaSenzaAssenze, r.costoAssenze]));
    tabella(wb.addWorksheet("Station"), "Station", [
      { name: "Station" }, { name: "Driver" }, { name: "Costo €", numFmt: e }, { name: "Rotte" }, { name: "Costo per rotta €", numFmt: e }, { name: "Senza assenze €", numFmt: e }, { name: "Costo delle assenze €", numFmt: e }, { name: "Rotte perse %", numFmt: "0.0%" },
    ], perStation.map((s) => [s.s || "Senza station", s.driver, s.costo, s.rotte, s.costoRotta, s.senza, s.ass, s.perse]));
    await scarica(wb, `Costo_per_rotta_${mese === "TUTTI" ? "tutti" : mese}${station ? `_${station}` : ""}.xlsx`);
  };

  if (!mesi.length) return <p className="card p-4 text-sm text-slate-600">Non c&apos;è ancora nessun mese completo: servono le paghe, o le buste, di un mese e di quello dopo. Paghe caricate: {mesiPayroll.map(nomeMese).join(", ") || "nessuna"}.</p>;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-[17px] font-semibold leading-snug">{fraseRotta({ mesi: mesiSel, station, cerca: !!cerca, driver: tot.driver, costoRotta: tot.costoRotta, senza: tot.senza, assenze: tot.ass })}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ink-muted"><BadgeDato info={infoRotta(mesiSel, filtrate.length ? filtrate : delPeriodo)} /> Dispatcher e impiegati non contano.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {([
          ["Costo per rotta", tot.costoRotta != null ? eur(tot.costoRotta) : "—", `${tot.rotte.toLocaleString("it-IT", { useGrouping: "always" })} rotte, ${tot.driver} autisti`, { cosa: "Quanto costa in media una rotta fatta da un autista dipendente, nel mese e nella station scelti.", da: "Il costo viene dal file delle paghe (payroll) e, nei mesi in cui manca, dalle buste paga. Rotte e assenze vengono dal calendario delle buste.", come: "Costo di tutti gli autisti in elenco diviso le rotte che hanno fatto. Una rotta è una giornata lavorata (più di 4 ore). Il Cruscotto divide invece il costo di tutto il personale per le rotte fatturate: per questo i due numeri sono diversi. In piccolo, quanto pesa sul fatturato per rotta degli stessi mesi.", perche: "È il numero da confrontare con quanto ci paga il cliente per rotta." }],
          ["Il tempo pieno tipico", medFT != null ? eur(medFT) : "—", "costo per rotta", { cosa: "Il costo per rotta dell'autista a tempo pieno che sta a metà: metà costa di più, metà di meno (mediana).", da: "Il costo viene dal file delle paghe (payroll) e, nei mesi in cui manca, dalle buste paga. Rotte e assenze vengono dal calendario delle buste.", come: "Si mettono in ordine i costi per rotta degli autisti a tempo pieno e si prende quello in mezzo. In piccolo, quanto pesa sul fatturato per rotta degli stessi mesi.", perche: "A differenza della media non si fa spostare da pochi casi estremi (chi ha fatto pochissime rotte)." }],
          ["Il part-time tipico", medPT != null ? eur(medPT) : "—", "costo per rotta", { cosa: "Il costo per rotta dell'autista part-time che sta a metà: metà costa di più, metà di meno (mediana).", da: "Il costo viene dal file delle paghe (payroll) e, nei mesi in cui manca, dalle buste paga. Rotte e assenze vengono dal calendario delle buste.", come: "Si mettono in ordine i costi per rotta degli autisti part-time e si prende quello in mezzo. In piccolo, quanto pesa sul fatturato per rotta degli stessi mesi.", perche: "Per confrontare part-time e tempo pieno senza farsi ingannare dai casi estremi." }],
          ["Costo delle assenze", eur(tot.ass), `${Math.round(tot.perse * 100)}% delle rotte perse`, { cosa: "Quanto si è pagato per rotte non fatte per malattia, infortunio e altre assenze. Sotto, la quota di rotte perse.", da: "Il costo viene dal file delle paghe (payroll) e, nei mesi in cui manca, dalle buste paga. Rotte e assenze vengono dal calendario delle buste.", come: "Per ogni autista: costo meno (costo diviso rotte più giorni di assenza) per le rotte fatte. Rotte perse = giorni di assenza diviso rotte più giorni di assenza. Ferie e ROL non contano come assenze. In piccolo, quanto pesa sul fatturato Amazon degli stessi mesi e sul costo degli autisti in elenco.", perche: "Dice quanti soldi vanno via per le assenze." }],
          ["Senza assenze", tot.senza != null ? eur(tot.senza) : "—", "a rotta, se avessero lavorato", { cosa: "Quanto costerebbe una rotta se i giorni di assenza fossero stati lavorati.", da: "Il costo viene dal file delle paghe (payroll) e, nei mesi in cui manca, dalle buste paga. Rotte e assenze vengono dal calendario delle buste.", come: "Costo di tutti gli autisti in elenco diviso le rotte fatte più i giorni di assenza. In piccolo, quanto pesa sul fatturato per rotta degli stessi mesi.", perche: "La differenza con il costo per rotta vero è quello che le assenze aggiungono a ogni rotta." }],
        ] as [string, string, string, TestoGuida][]).map(([t, v, s, gu], i) => {
          // il peso di ogni numero: costi per rotta sul fatturato per rotta, il costo delle assenze sul fatturato e sul costo
          const peso = [pesoRotta(tot.costoRotta), pesoRotta(medFT), pesoRotta(medPT), [fmtQuota(quota(tot.ass, baseTot?.fatturato)), fmtQuota(quota(tot.ass, tot.costo), "del costo")].filter(Boolean).join(" · "), pesoRotta(tot.senza)][i];
          // dove porta ogni numero: ordine o filtro dell'elenco «Autisti», più l'anteprima delle prime righe
          const dove = [
            { attivo: ordine === "costoRotta" && !tipo, vai: () => apri("costoRotta"), righe: primi(filtrate, (r) => r.costoRotta), nota: "i più cari per rotta" },
            { attivo: tipo === "FT", vai: () => apri("costoRotta", "FT"), righe: vicini(ft, medFT), nota: `${ft.length} a tempo pieno: quelli vicini al tipico` },
            { attivo: tipo === "PT", vai: () => apri("costoRotta", "PT"), righe: vicini(pt, medPT), nota: `${pt.length} part-time: quelli vicini al tipico` },
            { attivo: ordine === "costoAssenze" && !tipo, vai: () => apri("costoAssenze"), righe: primi(filtrate, (r) => r.costoAssenze), nota: `${filtrate.filter((r) => r.costoAssenze > 0).length} autisti con un costo delle assenze` },
            { attivo: ordine === "senzaAssenze" && !tipo, vai: () => apri("senzaAssenze"), righe: primi(filtrate, (r) => r.costoRottaSenzaAssenze), nota: "i più cari senza assenze" },
          ][i];
          return (
            <div key={t} className={`group card relative p-4 transition-colors ${dove.attivo ? "border-brand ring-2 ring-brand/30" : "hover:border-brand"}`}>
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t}<Guida {...gu} /></div>
              <button type="button" onClick={dove.vai} className="mt-1 block text-left text-2xl font-bold tabular-nums hover:underline" aria-label={`${t}: ${v}. Apri l'elenco degli autisti`}>{v}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
              {peso && <div className="text-xs text-ink-muted">{peso}</div>}
              <div className="text-xs text-ink-faint">{s}</div>
              {dove.righe.length > 0 && (
                <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
                  <span className="mb-1 block text-xs text-ink-muted">{dove.nota}</span>
                  {dove.righe.map(([a, b], j) => <span key={`${a}|${j}`} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
                  <span className="mt-1 block text-xs text-ink-muted">tocca il numero per l&apos;elenco completo</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={mese} onChange={(e) => setMese(e.target.value)} aria-label="Mese">
          {mesi.map((m) => <option key={m} value={m}>{nomeMese(m)}</option>)}
          {mesi.length > 1 && <option value="TUTTI">Tutti i mesi completi</option>}
        </select>
        <select className="input w-auto" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station"><option value="">Tutte le station</option>{stations.map((s) => <option key={s}>{s}</option>)}</select>
        <button type="button" className="btn-secondary ml-auto" onClick={excel}>Scarica in Excel</button>
      </div>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-base font-semibold">Per station<Guida {...{ cosa: "Costo, rotte e costo per rotta degli autisti dipendenti, dalla station più cara. Tocca una riga per vedere solo i suoi autisti.", da: "Il costo viene dal file delle paghe (payroll) e, nei mesi in cui manca, dalle buste paga. Rotte e assenze vengono dal calendario delle buste.", come: "Costo per rotta = costo degli autisti della station diviso le loro rotte. Senza assenze = costo diviso rotte più giorni di assenza. Rotte perse = giorni di assenza diviso rotte più giorni di assenza. In piccolo, quanto pesa sul fatturato della station negli stessi mesi; se un mese non è ancora fatturato la percentuale non c'è. Chi nel file delle paghe non ha una station è nella riga «Senza station».", perche: "Dice in quali station una rotta costa di più e quanto dipende dalle assenze." }} /></h2>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr><th className={th}>Station</th><th className={thn}>Autisti</th><th className={thn}>Costo</th><th className={thn}>Rotte</th><th className={thn}>Costo per rotta</th><th className={thn}>Senza assenze</th><th className={thn}>Costo delle assenze</th><th className={thn}>Rotte perse</th></tr></thead>
          <tbody>{perStation.map((s) => (
            <tr key={s.s} className={s.s ? `cursor-pointer hover:bg-slate-50 ${station === s.s ? "bg-brand-light" : ""}` : ""} onClick={s.s ? () => setStation(station === s.s ? "" : s.s) : undefined}>
              <td className={td + " font-medium"}>{s.s || "Senza station"}</td><td className={tdn}>{s.driver}</td><td className={tdn}>{eur(s.costo)}<Quota valore={s.costo} base={s.s ? base(s.s)?.fatturato : null} su="del fatturato" className="block" /></td><td className={tdn}>{s.rotte}</td>
              <td className={tdn + " font-semibold"}>{s.costoRotta != null ? eur(s.costoRotta) : "—"}<Quota valore={s.costoRotta} base={s.s ? base(s.s)?.perRotta : null} su="del fatturato per rotta" className="block" /></td><td className={tdn}>{s.senza != null ? eur(s.senza) : "—"}<Quota valore={s.senza} base={s.s ? base(s.s)?.perRotta : null} su="del fatturato per rotta" className="block" /></td><td className={tdn}>{eur(s.ass)}<Quota valore={s.ass || null} base={s.costo} su="del costo" className="block" /></td><td className={tdn}>{Math.round(s.perse * 100)}%</td>
            </tr>
          ))}</tbody>
          <tfoot><tr className="font-semibold">
            <td className={td}>Totale</td><td className={tdn}>{totStation.driver}</td><td className={tdn}>{eur(totStation.costo)}<Quota valore={totStation.costo} base={base("")?.fatturato} su="del fatturato" className="block" /></td><td className={tdn}>{totStation.rotte}</td>
            <td className={tdn}>{totStation.costoRotta != null ? eur(totStation.costoRotta) : "—"}<Quota valore={totStation.costoRotta} base={base("")?.perRotta} su="del fatturato per rotta" className="block" /></td><td className={tdn}>{totStation.senza != null ? eur(totStation.senza) : "—"}<Quota valore={totStation.senza} base={base("")?.perRotta} su="del fatturato per rotta" className="block" /></td><td className={tdn}>{eur(totStation.ass)}<Quota valore={totStation.ass || null} base={totStation.costo} su="del costo" className="block" /></td><td className={tdn}>{Math.round(totStation.perse * 100)}%</td>
          </tr></tfoot>
        </table></div>
      </section>

      <section id="driver" className="card flex scroll-mt-4 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-base font-semibold">Autisti<Guida {...{ cosa: "Gli autisti dipendenti uno per uno: costo, rotte fatte, giorni di assenza, ferie e ROL, costo per rotta e costo delle assenze.", da: "Il costo viene dal file delle paghe (payroll) e, nei mesi in cui manca, dalle buste paga. Rotte e assenze vengono dal calendario delle buste.", come: "Costo per rotta = costo del mese diviso le rotte fatte. Senza assenze = costo diviso rotte più giorni di assenza. Costo assenze = la differenza tra i due, per le rotte fatte. Con l'asterisco le rotte sono stimate dalle ore lavorate; con il cerchietto il costo è stimato dalle buste. In piccolo, quanto pesa sul fatturato per rotta della sua station; il costo delle assenze, sul costo della persona.", perche: "Per vedere chi costa molto per ogni rotta che fa davvero, e se dipende dalle assenze." }} /></h2>
          <select className="input w-auto" value={ordine} onChange={(e) => setOrdine(e.target.value as Ordine)} aria-label="Ordina per">
            <option value="costoRotta">Costo per rotta più alto</option><option value="senzaAssenze">Costo senza assenze più alto</option><option value="costoAssenze">Costo delle assenze più alto</option><option value="ggAssenze">Più giorni di assenza</option><option value="rotte">Meno rotte</option>
          </select>
          <select className="input w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)} aria-label="Orario"><option value="">Tempo pieno e part-time</option><option value="FT">Solo tempo pieno</option><option value="PT">Solo part-time</option></select>
          <input className="input w-48" placeholder="Cerca nome" value={cerca} onChange={(e) => setCerca(e.target.value)} aria-label="Cerca nome" />
        </div>
        <p className="text-sm font-semibold">{inTabella.length} autisti · {NOME_ORDINE[ordine]}{tipo === "FT" ? " · solo tempo pieno" : tipo === "PT" ? " · solo part-time" : ""}{station ? ` · ${station}` : ""}
          {(tipo || station || cerca) && <button type="button" className="ml-3 text-sm font-normal text-brand underline" onClick={() => { setTipo(""); setStation(""); setCerca(""); }}>togli i filtri</button>}</p>
        <div className="max-h-[640px] overflow-auto"><table className="w-full text-sm">
          <thead className="sticky top-0 bg-white"><tr>
            <th className={th}>#</th><th className={th}>Autista</th><th className={th}>Station</th><th className={thn}>Orario</th><th className={thn}>Costo</th><th className={thn}>Rotte</th>
            <th className={thn} title="malattia + infortunio + altre assenze">Giorni di assenza</th><th className={thn}>Ferie e ROL</th><th className={thn}>Costo per rotta</th><th className={thn}>Senza assenze</th><th className={thn}>Costo assenze</th>
          </tr></thead>
          <tbody>{(tutte ? inTabella : inTabella.slice(0, RIGHE_SUBITO)).map((r, i) => (
            <tr key={r.matr + r.mese}>
              <td className={td + " text-ink-muted"}>{i + 1}</td><td className={td + " font-medium"}>{r.nome}</td><td className={td}>{r.station}</td><td className={tdn}>{r.pctPt ? `${Math.round(r.pctPt)}%` : "pieno"}</td>
              <td className={tdn} title={r.fonte === "payroll" ? "dal file delle paghe" : r.fonte === "buste" ? "stimato dalle buste" : "in parte dal file delle paghe, in parte dalle buste"}>{eur(r.costo)}{r.fonte !== "payroll" && <span className="text-ink-faint">°</span>}</td><td className={tdn}>{r.rotte}{r.rotteStimate && <span className="text-ink-faint" title="stimate dalle ore lavorate">*</span>}</td>
              <td className={tdn} title={`malattia ${r.ggMalattia}, infortunio ${r.ggInfortunio}, altre ${r.ggAltre}`}>{r.ggAssenze || ""}</td><td className={tdn}>{r.ggFerieRol || ""}</td>
              <td className={tdn + " font-semibold"}>{r.costoRotta != null ? eur(r.costoRotta) : <span className="text-danger">nessuna rotta</span>}<Quota valore={r.costoRotta} base={r.station ? base(r.station)?.perRotta : null} su="del fatturato per rotta" className="block" /></td>
              <td className={tdn}>{r.costoRottaSenzaAssenze != null ? eur(r.costoRottaSenzaAssenze) : "—"}<Quota valore={r.costoRottaSenzaAssenze} base={r.station ? base(r.station)?.perRotta : null} su="del fatturato per rotta" className="block" /></td><td className={tdn}>{r.costoAssenze ? eur(r.costoAssenze) : ""}<Quota valore={r.costoAssenze || null} base={r.costo} su="del costo" className="block" /></td>
            </tr>
          ))}</tbody>
          <tfoot><tr className="font-semibold">
            <td className={td}>Totale</td><td className={td}>{inTabella.length} autisti</td><td className={td}></td><td className={tdn}></td><td className={tdn}>{eur(totTabella.costo)}</td><td className={tdn}>{totTabella.rotte}</td><td className={tdn}>{unDecimale(totTabella.gg)}</td><td className={tdn}>{unDecimale(inTabella.reduce((x, r) => x + r.ggFerieRol, 0))}</td>
            <td className={tdn}>{totTabella.costoRotta != null ? eur(totTabella.costoRotta) : "—"}<Quota valore={totTabella.costoRotta} base={baseTot?.perRotta} su="del fatturato per rotta" className="block" /></td><td className={tdn}>{totTabella.senza != null ? eur(totTabella.senza) : "—"}<Quota valore={totTabella.senza} base={baseTot?.perRotta} su="del fatturato per rotta" className="block" /></td><td className={tdn}>{eur(totTabella.ass)}<Quota valore={totTabella.ass || null} base={totTabella.costo} su="del costo" className="block" /></td>
          </tr></tfoot>
        </table></div>
        {inTabella.length > RIGHE_SUBITO && (tutte
          ? <p className="flex flex-wrap items-center gap-3 text-sm text-ink-muted"><button type="button" className="btn-secondary" onClick={() => setTutte(false)}>Mostra solo le prime {RIGHE_SUBITO}</button></p>
          : <p className="flex flex-wrap items-center gap-3 text-sm text-ink-muted">I primi {RIGHE_SUBITO} di {inTabella.length}.
            <button type="button" className="btn-secondary" onClick={() => setTutte(true)}>Mostra tutte le {inTabella.length} righe</button></p>)}
        <p className="text-xs text-ink-muted">* rotte stimate dalle ore lavorate · ° costo stimato dalle buste, manca il file delle paghe.</p>
      </section>

      <Esplodi id="come-si-calcola" titolo="Come si calcola" riassunto="Costo del mese diviso le giornate lavorate. Dove manca il file delle paghe: buste × 1,3.">
        <div className="text-sm text-slate-700">
          <p>Il costo di un mese = la parte fissa delle paghe di quel mese (paga base, ratei di 13ª e 14ª, ferie, TFR, indennità fisse) + la parte variabile di quelle del mese dopo (trasferte, straordinari, festività, malattia, assenze trattenute), con gli oneri. Rotte = giornate lavorate (più di 4 ore) dal calendario delle buste.</p>
          <p className="mt-1"><b>Costo delle assenze</b> = quanto si è pagato per le rotte non fatte per malattia, infortunio e tutte le altre assenze. Ferie e ROL restano dentro il costo per rotta, ma non nel costo delle assenze. &quot;Senza assenze&quot; = quanto costerebbe la rotta se quei giorni li avesse lavorati.</p>
          <p className="mt-1"><b>Dove manca il file delle paghe</b> il costo viene dalle buste: (competenze + quota TFR) × 1,3, un coefficiente ricavato dalle paghe vere (contributi, INAIL e ratei compresi).</p>
          <p className="mt-1 text-slate-500">Mesi completi: {mesi.map(nomeMese).join(", ")}. Costo dal file delle paghe: {mesiPayroll.map(nomeMese).join(", ") || "nessun mese"}; dalle buste: {mesiBuste.map(nomeMese).join(", ") || "nessun mese"} (per ogni mese servono quel mese e il dopo). {esclusi} dispatcher e impiegati non contati.{stimate ? ` Per ${stimate} autisti le rotte sono stimate dalle ore lavorate: in busta non c'è il conteggio delle giornate.` : ""}</p>
        </div>
      </Esplodi>
    </div>
  );
}
