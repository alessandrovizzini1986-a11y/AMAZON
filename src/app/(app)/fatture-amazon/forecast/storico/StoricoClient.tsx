"use client";

import { Guida } from "@/components/Guida";
import Link from "next/link";
import { useMemo, useState } from "react";
import type ExcelJS from "exceljs";
import { scarica, tabella } from "@/lib/presenze/excelUtil";
import { addGiorni, numeroSettimana } from "@/domain/forecast/settimane";
import type { PuntoVersione, Precisione } from "@/domain/forecast/storico";
import type { DatiStorico } from "./dati";
import { Spiega } from "@/components/Spiega";
import { Aiuto } from "@/components/Aiuto";
import { espandi, type PuntiCompatti } from "./compatta";
import { storicoCompleto } from "./actions";
import { SETTIMANE_ROTTA_MAX, capacitaInsieme } from "@/domain/flotta/capacita";
import { furgoniDisponibili } from "@/domain/flotta/stati";
import { Esplodi } from "@/components/Esplodi";
import { fraseErrore, fraseFiltri, riassuntoFurgoni } from "./sintesi";

/** `punti` e `reale` arrivano solo per le settimane recenti e future (`completo` = non c'è altro): il resto si chiede con `storicoCompleto`. */
type Props = Omit<DatiStorico, "punti"> & { n: number; punti: PuntiCompatti; primaSettimana: string; completo: boolean };
type Tutto = { per: PuntiCompatti; punti: PuntoVersione[]; reale: DatiStorico["reale"] };
type Misura = "eur" | "rotte" | "picco";
type Periodo = "12" | "26" | "ytd";
type Linea = "TUTTE" | "ND" | "SD";

// colori validati (dataviz): serie 1 blu, serie 2 arancio; sequenziale per l'anticipo
const BLU = "#2a78d6", ARANCIO = "#eb6834", SEQ = ["#2a78d6", "#7fb0ea", "#b5d0f3", "#dde9fa"];
const it = (x: number, d = 0) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtM = (x: number, m: Misura) => (m === "eur" ? `${it(x / 1000, 1)} k€` : m === "picco" ? `${it(x)} rotte in un giorno` : `${it(x)} rotte`);
const GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
/** giorno più alto della settimana: "mer 25/11" */
const giornoDi = (w: string, i: number) => { const d = addGiorni(w, i); return `${GIORNI[i]} ${d.slice(8)}/${d.slice(5, 7)}`; };
const iMax = (g: number[]) => g.reduce((b, x, i) => (x > g[b] ? i : b), 0);
const wk = (s: string) => `wk ${numeroSettimana(s)}`;
const colDelta = (p: number | null) => (p === null ? "" : Math.abs(p) <= 5 ? "" : Math.abs(p) <= 15 ? "bg-warn-soft text-warn" : "bg-danger-soft text-danger");

type Agg = { settimana: string; versione: string; anticipo: number; v: number; parziale: boolean; swa: number; g: number[] };

export function StoricoClient(p0: Props) {
  // storico intero, chiesto al sito la prima volta che serve; vale finché la pagina non manda dati nuovi
  const [tuttoStato, setTutto] = useState<Tutto | null>(null);
  const [carico, setCarico] = useState(false);
  const [errore, setErrore] = useState(false);
  const iniziali = useMemo(() => espandi(p0.punti), [p0.punti]);
  const tutto = tuttoStato && tuttoStato.per === p0.punti ? tuttoStato : null;
  const p = { ...p0, punti: tutto?.punti ?? iniziali, reale: tutto?.reale ?? p0.reale };
  /** Dà tutto lo storico, leggendolo dal sito se in pagina ci sono solo le settimane recenti. null = non è riuscito. */
  const serveTutto = async (): Promise<{ punti: PuntoVersione[]; reale: DatiStorico["reale"] } | null> => {
    if (p0.completo || tutto) return { punti: p.punti, reale: p.reale };
    setCarico(true); setErrore(false);
    try {
      const r = await storicoCompleto(p0.n, p0.oggi);
      const t: Tutto = { per: p0.punti, punti: espandi(r.punti), reale: r.reale };
      setTutto(t);
      return t;
    } catch {
      setErrore(true);
      return null;
    } finally {
      setCarico(false);
    }
  };
  const [ds, setDs] = useState("TUTTE");
  const [linea, setLinea] = useState<Linea>("TUTTE");
  const [misura, setMisura] = useState<Misura>("eur");
  const S = p.settimanaCorrente;
  const [periodo, setPeriodo] = useState<Periodo>("12");
  const [sposta, setSposta] = useState(0); // settimane di spostamento all'indietro (solo 12 e 26 settimane)
  // se la pagina manda dati nuovi lo storico intero letto prima non vale più: si torna al periodo che i dati in pagina coprono,
  // invece di mostrare un periodo lungo con le sole settimane recenti
  if (!p0.completo && !tutto && (periodo !== "12" || sposta !== 0)) { setPeriodo("12"); setSposta(0); }
  const primaSett = p0.primaSettimana;
  const cambiaPeriodo = async (v: Periodo) => { if (v !== "12" && !(await serveTutto())) return; setPeriodo(v); setSposta(0); };
  const indietro = async () => { if (!(await serveTutto())) return; setSposta((x) => x + (periodo === "26" ? 13 : 4)); };
  const finestra = useMemo(() => {
    if (periodo === "ytd") { let w = S; for (let i = 0; i < 60 && numeroSettimana(w) !== 1; i++) w = addGiorni(w, -7); const n = Math.round((Date.parse(S) - Date.parse(w)) / (7 * 864e5)) + 3; return Array.from({ length: n }, (_, i) => addGiorni(w, 7 * i)); }
    const n = Number(periodo);
    return Array.from({ length: n }, (_, i) => addGiorni(S, 7 * (i - (n - 3) - sposta)));
  }, [S, periodo, sposta]);
  const fitta = finestra.length > 16;
  // settimana iniziale per l'evoluzione: quella della finestra con più versioni (a parità la più recente)
  const [sel, setSel] = useState<string>(() => {
    const n = (w: string) => new Set(p.punti.filter((x) => x.settimana === w).map((x) => x.versione)).size;
    const f = Array.from({ length: 12 }, (_, i) => addGiorni(S, 7 * (i - 9)));
    return [...f].reverse().reduce((b, w) => (n(w) > n(b) ? w : b), f[f.length - 1]);
  });

  /** Toccando una settimana (sul grafico o tra i pulsanti) si apre la sua evoluzione: chiusa, il tocco sembrerebbe non fare niente. */
  const scegliSettimana = (w: string) => {
    setSel(w);
    const e = document.getElementById("evoluzione");
    if (!(e instanceof HTMLDetailsElement)) return;
    e.open = true;
    e.scrollIntoView({ block: "nearest" });
  };

  const gLinea = (nd: number[], sd: number[]) => nd.map((x, i) => (linea === "SD" ? 0 : x) + (linea === "ND" ? 0 : sd[i]));
  const valore = (x: PuntoVersione) => (misura === "eur" ? (linea === "ND" ? x.eurND : linea === "SD" ? x.eurSD : x.eur) : linea === "ND" ? x.rotteND : linea === "SD" ? x.rotteSD : x.rotte);
  const agg: Agg[] = useMemo(() => {
    const m = new Map<string, Agg>(), rotteLinea = new Map<string, number>();
    for (const x of p.punti) {
      if (ds !== "TUTTE" && x.station !== ds) continue;
      const k = `${x.settimana}|${x.versione}`;
      const a = m.get(k) ?? { settimana: x.settimana, versione: x.versione, anticipo: x.anticipo, v: 0, parziale: false, swa: 0, g: Array<number>(7).fill(0) };
      const gg = gLinea(x.giorniND, x.giorniSD); a.g = a.g.map((y, i) => y + gg[i]);
      a.v += valore(x); a.parziale ||= x.parziale; a.swa += x.swaSimulate;
      rotteLinea.set(k, (rotteLinea.get(k) ?? 0) + (linea === "ND" ? x.rotteND : linea === "SD" ? x.rotteSD : x.rotte));
      m.set(k, a);
    }
    // con una sola linea scelta: se in quella versione la linea non ha forecast per la settimana (nessun file la copre)
    // il punto manca, non vale zero
    return [...m.entries()].filter(([k]) => linea === "TUTTE" || (rotteLinea.get(k) ?? 0) > 0).map(([, a]) => (misura === "picco" ? { ...a, v: Math.max(...a.g) } : a));
  }, [p.punti, ds, linea, misura]); // eslint-disable-line react-hooks/exhaustive-deps
  const perSett = (w: string) => agg.filter((a) => a.settimana === w).sort((a, b) => a.versione.localeCompare(b.versione));
  const ultimo = (w: string) => perSett(w).at(-1) ?? null;
  /** rotte fatturate per giorno (domenica–sabato) sommate sulle DS scelte: la rotta massima è il giorno più alto del totale */
  const realeG = (w: string): number[] | null => {
    const xs = (ds === "TUTTE" ? p.stations : [ds]).map((s) => p.reale[`${s}|${w}`]).filter(Boolean);
    return xs.length ? xs.reduce((t, r) => { const g = gLinea(r.giorniND, r.giorniSD); return t.map((y, i) => y + g[i]); }, Array<number>(7).fill(0)) : null;
  };
  const reale = (w: string): number | null => {
    const st = ds === "TUTTE" ? p.stations : [ds];
    const xs = st.map((s) => p.reale[`${s}|${w}`]).filter(Boolean);
    if (!xs.length) return null;
    if (misura === "picco") return Math.max(...realeG(w)!);
    // stessa linea e stessa logica di conteggio del forecast (same day: A + max(B, C) al giorno)
    return xs.reduce((t, r) => t + (misura === "eur" ? (linea === "ND" ? r.eurND : linea === "SD" ? r.eurSD : r.eur) : linea === "ND" ? r.rotteND : linea === "SD" ? r.rotteSD : r.rotte), 0);
  };

  // KPI
  const prossime = [S, addGiorni(S, 7), addGiorni(S, 14)];
  const unisci = (t: number, x: number) => (misura === "picco" ? Math.max(t, x) : t + x);
  const totUltimo = prossime.reduce((t, w) => unisci(t, ultimo(w)?.v ?? 0), 0);
  const totPrima = prossime.reduce((t, w) => { const xs = perSett(w); return unisci(t, xs.length > 1 ? xs[xs.length - 2].v : xs[0]?.v ?? 0); }, 0);
  // riepilogo del periodo scelto: solo settimane che hanno sia forecast sia fatturato
  const conf = finestra.map((w) => ({ w, u: ultimo(w), r: reale(w) })).filter((x) => x.u && x.r !== null) as { w: string; u: Agg; r: number }[];
  const sPrev = conf.reduce((t, x) => unisci(t, x.u.v), 0), sReal = conf.reduce((t, x) => unisci(t, x.r), 0);
  const piccoPrev = finestra.map((w) => ultimo(w)).filter(Boolean).reduce<Agg | null>((b, a) => (!b || a!.v > b.v ? a! : b), null);
  const prec = (a: number) => p.precisione.find((x) => x.station === ds && x.anticipo === a) ?? null;

  // grafico tendenza
  const W = 1280, H = 340, L = 64, R = 1256, T = 16, B = 304;
  const tutti = finestra.flatMap((w) => [...perSett(w).map((a) => a.v), ...(reale(w) !== null ? [reale(w)!] : [])]);
  const valori = tutti.filter((x) => x > 0);
  const maxV = valori.length ? Math.max(...valori) : 1, minV = valori.length ? Math.min(...valori) : 0;
  // con valori a zero la scala parte da 0 (niente punti sotto l'asse); con un solo valore, ±10 %
  let lo = tutti.some((x) => x <= 0) ? 0 : Math.max(0, minV - (maxV - minV) * 0.15), hi = maxV + (maxV - minV) * 0.1;
  if (hi - lo < 1e-9) { lo = Math.max(0, maxV * 0.9); hi = maxV * 1.1 || 1; }
  const step = (R - L) / finestra.length;
  const X = (i: number) => L + step * (i + 0.5);
  const Y = (v: number) => B - ((B - T) * (v - lo)) / (hi - lo || 1);
  const tick = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const lastPath = finestra.map((w, i) => (ultimo(w) ? `${X(i)},${Y(ultimo(w)!.v)}` : null)).filter(Boolean).map((s, i) => `${i ? "L" : "M"}${s}`).join(" ");
  const realPath = finestra.map((w, i) => (reale(w) !== null ? `${X(i)},${Y(reale(w)!)}` : null)).filter(Boolean).map((s, i) => `${i ? "L" : "M"}${s}`).join(" ");
  const iCorr = finestra.indexOf(S);

  // evoluzione settimana selezionata
  const evo = perSett(sel);
  const evoMax = Math.max(1, ...evo.map((a) => a.v), reale(sel) ?? 0), evoMin = Math.min(...evo.map((a) => a.v), reale(sel) ?? Infinity);
  const elo = Math.max(0, evoMin - (evoMax - evoMin) * 0.3 - 1), ehi = evoMax + (evoMax - evoMin) * 0.2 + 1;
  const ey = (v: number) => 240 - (220 * (v - elo)) / (ehi - elo || 1);
  const ex = (i: number) => (evo.length <= 1 ? 330 : 84 + (i * 512) / (evo.length - 1));
  const ogniEvo = Math.ceil(evo.length / 14);

  // pivot settimana × versione (ultime 5 versioni che riguardano il periodo scelto)
  const versioni = [...new Set(agg.filter((a) => finestra.includes(a.settimana)).map((a) => a.versione))].sort().slice(-5);

  // furgoni: prossime settimane (ultima versione per station)
  const ult = useMemo(() => {
    const m = new Map<string, PuntoVersione>();
    for (const x of p.punti) { const k = `${x.station}|${x.settimana}`; const y = m.get(k); if (!y || x.versione > y.versione) m.set(k, x); }
    return m;
  }, [p.punti]);
  const settFut = [...new Set([...ult.values()].map((x) => x.settimana).filter((w) => w >= S))].sort().slice(0, 13);
  const nomeMisura = misura === "eur" ? "euro previsti" : misura === "picco" ? "rotte del giorno più carico" : "rotte";
  const nomeLinea = linea === "TUTTE" ? "next day e same day" : linea === "ND" ? "solo next day" : "solo same day";
  const flottaDisp = (s: string) => furgoniDisponibili(p.flotta[s] ?? { attivi: 0, officina: 0, sostitutivi: 0 });

  /** Furgoni che servono nel giorno più pieno della settimana; di quella in corso, da oggi in avanti (null = le next del forecast finiscono prima). Con i ritiri SWA stimati. */
  const servono = (x: PuntoVersione): number | null => (x.settimana === S ? p.daOggi[x.station] ?? null : x.piccoStessoGiorno);
  const massimoDs = (s: string) => Math.max(0, ...settFut.map((w) => { const x = ult.get(`${s}|${w}`); return x && !x.parziale ? servono(x) ?? 0 : 0; }));
  // «Ne servono» = adesso: il conto del Cruscotto, fatto dal server senza i ritiri stimati; più avanti guardano le altre colonne
  const adesso = (s: string) => p.servono[s] ?? null;
  const insieme = capacitaInsieme(p.stations.map((s) => ({ disponibili: flottaDisp(s), servono: adesso(s)?.picco ?? null })));
  // lo stesso su tutte le settimane in tabella
  const insiemeTutte = capacitaInsieme(p.stations.map((s) => ({ disponibili: flottaDisp(s), servono: massimoDs(s) || null })));
  const colonnaMax = `Max ${settFut.length} sett.`;

  const excel = async () => {
    const t = await serveTutto();
    if (!t) return;
    const wb = new (await import("exceljs")).default.Workbook(); wb.creator = "FleetDSP";
    tabella(wb.addWorksheet("Tendenza"), "Tendenza", [{ name: "Settimana" }, { name: "Week" }, { name: "Versione" }, { name: "Versione wk" }, { name: "Anticipo" }, { name: "DS" }, { name: "Rotte" }, { name: "Rotte ND" }, { name: "Rotte SD" }, { name: "€ previsti", numFmt: "#,##0.00" }, { name: "€ ND", numFmt: "#,##0.00" }, { name: "€ SD", numFmt: "#,##0.00" }, { name: "Rotta max in un giorno" }, { name: "Furgoni" }, { name: "SWA simulate" }, { name: "Parziale" }, { name: "Fatturato €", numFmt: "#,##0.00" }],
      t.punti.map((x) => [x.settimana, x.week, x.versione, x.versioneWeek, x.anticipo, x.station, x.rotte, x.rotteND, x.rotteSD, x.eur, x.eurND, x.eurSD, Math.max(...x.giorniND.map((y, i) => y + x.giorniSD[i])), x.piccoStessoGiorno, x.swaSimulate, x.parziale ? "sì" : "", t.reale[`${x.station}|${x.settimana}`]?.eur ?? null]));
    tabella(wb.addWorksheet("Precisione"), "Precisione", [{ name: "DS" }, { name: "Anticipo (settimane)" }, { name: "Errore medio %" }, { name: "Settimane" }], p.precisione.map((x) => [x.station, x.anticipo === 3 ? "3+" : x.anticipo, x.errore, x.settimane]));
    tabella(wb.addWorksheet("Furgoni"), "Furgoni", [{ name: "DS" }, { name: "Settimana" }, { name: "Week" }, { name: "Picco next" }, { name: "Picco same A/B/C" }, { name: "Furgoni necessari" }, { name: "Picco stesso giorno" }, { name: "Flotta disponibile" }, { name: "In officina" }, { name: "Delta" }, { name: "Parziale" }],
      p.stations.flatMap((s) => settFut.map((w) => { const x = ult.get(`${s}|${w}`); const n = x ? servono(x) : null; return [s, w, numeroSettimana(w), x?.piccoND ?? null, x?.piccoSD ?? null, n, x?.piccoStessoGiorno ?? null, flottaDisp(s), p.flotta[s]?.officina ?? 0, n === null ? null : flottaDisp(s) - n, x?.parziale ? "sì" : ""]; })));
    await scarica(wb, `storico_forecast_${p.oggi}.xlsx`);
  };

  const seg = <T extends string>(val: T, set: (v: T) => void, opts: [T, string][], label: string) => (
    // sul telefono ogni filtro è una riga che scorre di lato, non un blocco di pulsanti
    <div className="flex min-w-0 max-w-full flex-col gap-1 text-xs font-semibold text-ink-muted">{label}
      <div role="group" aria-label={label} className="flex overflow-x-auto rounded-control border border-[#d5dbe3] [scrollbar-width:none] max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden">
        {opts.map(([v, l], i) => <button key={v} type="button" aria-pressed={val === v} onClick={() => set(v)} className={`h-10 shrink-0 whitespace-nowrap px-4 text-sm ${i ? "border-l border-[#d5dbe3]" : ""} ${val === v ? "bg-brand font-semibold text-white" : "bg-surface-raised text-ink"}`}>{l}</button>)}
      </div>
    </div>
  );
  // ogni numero porta alla tabella da cui viene; col mouse sopra (o con il fuoco) l'anteprima delle righe, se sono poche
  const kpi = (l: string, v: string, s: string, { href, anteprima }: { href: string; anteprima?: [string, string][] }, k: string) => (
    <div className="group card relative flex flex-col gap-1 p-4 hover:border-brand"><div className="text-sm font-medium text-ink-muted">{l}<Spiega k={k} /></div>
      <a href={href} className="font-mono text-2xl font-bold hover:underline" aria-label={`${l}: ${v}. Apri la tabella`}>{v}<span aria-hidden className="ml-1 font-sans text-sm font-normal text-ink-muted">›</span></a><div className="text-sm text-ink-muted">{s}</div>
      {anteprima && anteprima.length > 0 && anteprima.length <= 15 && (
        <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
          {anteprima.map(([a, b]) => <span key={a} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
        </div>
      )}
    </div>
  );
  const precDs = (a: number): [string, string][] => p.stations.map((st) => { const x = p.precisione.find((y) => y.station === st && y.anticipo === a); return [st, x ? `${it(x.errore, 1)} % · ${x.settimane} sett.` : "—"]; });
  const d = totPrima ? ((totUltimo - totPrima) / totPrima) * 100 : null;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-base font-semibold">{fraseErrore(prec(2)?.errore ?? null, prec(0)?.errore ?? null, ds === "TUTTE" ? null : ds)}</p>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-4" aria-label="Sintesi">
        {kpi("Versione in uso", p.versioneInUso.nd?.split(" · ")[0] ?? "—", `ND ${p.versioneInUso.nd?.split(" · ")[1] ?? "—"} · SD ${p.versioneInUso.sd?.split(" · ")[1] ?? "—"}`, { href: "#settimana-versione" }, "forecast.versione")}
        {kpi(`${misura === "picco" ? "Rotte del giorno più carico" : "Previsto"} ${wk(S)}–${wk(addGiorni(S, 14))}`, misura === "picco" ? `${it(totUltimo)} rotte` : fmtM(totUltimo, misura), d === null ? "—" : `${d >= 0 ? "+" : ""}${it(d, 1)} % sulla versione precedente`, { href: "#settimana-versione", anteprima: prossime.map((w): [string, string] => [wk(w), ultimo(w) ? fmtM(ultimo(w)!.v, misura) : "—"]) }, "forecast.previsto")}
        {kpi("Errore medio, forecast della settimana", prec(0) ? `${it(prec(0)!.errore, 1)} %` : "—", prec(0) ? `${prec(0)!.settimane} settimane chiuse · ${ds === "TUTTE" ? "tutte le DS" : ds}` : "servono settimane chiuse con forecast", { href: "#precisione", anteprima: precDs(0) }, "forecast.errore0")}
        {kpi("Errore medio, forecast 2 settimane prima", prec(2) ? `${it(prec(2)!.errore, 1)} %` : "—", prec(2) ? `${prec(2)!.settimane} settimane chiuse` : "servono più versioni", { href: "#precisione", anteprima: precDs(2) }, "forecast.errore2")}
      </section>

      <section className="card flex flex-wrap items-end gap-4 p-4" aria-label="Filtri">
        <p className="w-full text-sm text-ink-muted">{fraseFiltri(ds === "TUTTE" ? null : ds, nomeLinea, nomeMisura)} Qui sotto scegli cosa guardare.</p>
        {seg(ds, setDs, [["TUTTE", "Tutte"], ...p.stations.map((s) => [s, s] as [string, string])], "DS")}
        {seg(linea, setLinea, [["TUTTE", "ND + SD"], ["ND", "ND"], ["SD", "SD"]], "Linea")}
        {seg(misura, setMisura, [["eur", "€ previsti"], ["rotte", "Rotte"], ["picco", "Rotte del giorno più carico"]], "Misura")}
        {seg(periodo, (v: Periodo) => { void cambiaPeriodo(v); }, [["12", "12 settimane"], ["26", "6 mesi"], ["ytd", "Da inizio anno"]], "Periodo")}
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-secondary h-10 px-3" aria-label="Periodo precedente" disabled={carico || periodo === "ytd" || finestra[0] <= primaSett} onClick={() => { void indietro(); }}>‹</button>
          <span className="min-w-28 text-center text-sm text-ink-muted">{wk(finestra[0])} – {wk(finestra.at(-1)!)}</span>
          <button type="button" className="btn-secondary h-10 px-3" aria-label="Periodo successivo" disabled={periodo === "ytd" || sposta === 0} onClick={() => setSposta((x) => Math.max(0, x - (periodo === "26" ? 13 : 4)))}>›</button>
        </div>
        {carico && <span className="text-sm text-ink-muted" role="status">Leggo tutto lo storico…</span>}
        {errore && <span className="text-sm text-danger" role="alert">Non sono riuscito a leggere lo storico: riprova.</span>}
        <button type="button" className="btn-secondary ml-auto h-10" onClick={excel} disabled={carico}>Scarica Excel</button> <Aiuto k="forecast.storico.excel" />
      </section>

      <section className="card flex flex-col gap-3 p-4 md:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[19px] font-semibold">Tendenza: ultima versione, versioni precedenti e fatturato<Guida cosa={"Per ogni settimana l'ultimo forecast, i forecast fatti 1, 2 e 3 settimane prima e, quando c'è, il fatturato."} da={"tutte le versioni del file di forecast di Amazon caricate e le fatture Amazon"} come={"La percentuale sopra il punto arancione è il fatturato contro l'ultimo forecast: + vuol dire che abbiamo fatto più del previsto."} perche={"Per vedere se il forecast cresce o cala avvicinandosi alla settimana e di quanto sbaglia alla fine."} /></h2>
          <span className="text-xs text-ink-muted">{ds === "TUTTE" ? "Tutte le DS" : ds} · {linea === "TUTTE" ? "ND + SD" : linea} · {misura === "eur" ? "k€" : misura === "picco" ? "rotte nel giorno più alto" : "rotte"} · scegli una settimana per l&apos;evoluzione{misura === "picco" && <Spiega k="forecast.picco" />}</span>
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-5" style={{ background: BLU }} />Ultima versione</span>
          <span className="flex items-center gap-1"><span className="rounded-full bg-ok-soft px-1.5 text-xs font-semibold text-ok">± %</span>fatto rispetto al previsto<Spiega k="forecast.scarto" /></span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-5" style={{ background: ARANCIO }} />Fatturato{linea === "ND" ? " next" : linea === "SD" ? " same day" : ""} (settimane fatturate)</span>
          {["1 sett. prima", "2 sett. prima", "3+ sett. prima"].map((l, i) => <span key={l} className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border" style={{ background: SEQ[i + 1], borderColor: BLU }} />{l}</span>)}
        </div>
        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[760px]" role="img" aria-label={`Tendenza del forecast ${wk(finestra[0])}–${wk(finestra.at(-1)!)}`}>
            {tick.map((t, i) => <g key={i}><line x1={L} x2={R} y1={Y(t)} y2={Y(t)} stroke="#e7e9ee" /><text x={L - 8} y={Y(t) + 4} textAnchor="end" fontSize="11" fill="#5b6778">{misura === "eur" ? `${it(t / 1000)} k€` : it(t)}</text></g>)}
            {iCorr >= 0 && <><rect x={X(iCorr) - step / 2} y={T} width={R - (X(iCorr) - step / 2)} height={B - T} fill="#f0f2f5" /><text x={X(iCorr) - step / 2 + 8} y={T + 14} fontSize="11" fill="#5b6778">settimana in corso e prossime</text></>}
            {finestra.map((w, i) => <rect key={`c-${w}`} x={X(i) - step / 2} y={T} width={step} height={B - T + 30} fill="transparent" style={{ cursor: "pointer" }} onClick={() => scegliSettimana(w)}><title>{`${wk(w)}: clicca per vedere l'evoluzione`}</title></rect>)}
            {finestra.map((w, i) => { const xs = perSett(w).map((a) => a.v); return xs.length > 1 ? <rect key={w} x={X(i) - (fitta ? 3 : 6)} y={Y(Math.max(...xs))} width={fitta ? 6 : 12} pointerEvents="none" height={Math.max(1, Y(Math.min(...xs)) - Y(Math.max(...xs)))} fill={BLU} fillOpacity={0.1} rx={6} /> : null; })}
            {realPath && <path d={realPath} fill="none" stroke={ARANCIO} strokeWidth={2.5} strokeLinejoin="round" />}
            {lastPath && <path d={lastPath} fill="none" stroke={BLU} strokeWidth={2.5} strokeLinejoin="round" />}
            {finestra.map((w, i) => perSett(w).map((a, j, arr) => {
              const last = j === arr.length - 1;
              return <circle key={a.versione} cx={X(i)} cy={Y(a.v)} r={fitta ? (last ? 3.5 : 2.5) : last ? 4.5 : 4} fill={last ? BLU : SEQ[Math.min(3, Math.max(1, a.anticipo))]} stroke={BLU} style={{ cursor: "pointer" }} onClick={() => scegliSettimana(w)}><title>{`${wk(w)} · versione ${wk(a.versione)} · anticipo ${a.anticipo} sett. · ${fmtM(a.v, misura)}${misura === "eur" ? "" : ` · giorno più alto ${giornoDi(w, iMax(a.g))}: ${it(Math.max(...a.g))} rotte`}${a.parziale ? " · parziale (senza next)" : ""}${a.swa ? ` · ${it(a.swa)} rotte SWA simulate` : ""}`}</title></circle>;
            }))}
            {finestra.map((w, i) => reale(w) !== null && <circle key={w} cx={X(i)} cy={Y(reale(w)!)} r={fitta ? 3 : 4} fill={ARANCIO} style={{ cursor: "pointer" }} onClick={() => scegliSettimana(w)}><title>{`${wk(w)} · fatturato ${fmtM(reale(w)!, misura)}${misura === "eur" ? "" : ` · giorno più alto ${giornoDi(w, iMax(realeG(w)!))}: ${it(Math.max(...realeG(w)!))} rotte`}${ultimo(w)?.v ? ` · ${reale(w)! >= ultimo(w)!.v ? "+" : "−"}${it(Math.abs((reale(w)! - ultimo(w)!.v) / ultimo(w)!.v) * 100, 1)} % sul previsto` : ""}`}</title></circle>)}
            {finestra.map((w, i) => {
              // fatturato contro ultima versione del forecast: + = fatto più del previsto
              const r = reale(w), u = ultimo(w)?.v;
              if (fitta || r === null || !u) return null;
              const pct = ((r - u) / u) * 100;
              const sopra = Math.max(T + 18, Math.min(Y(r), Y(u)) - 10);
              return (
                <g key={`pct-${w}`}>
                  <rect x={X(i) - 30} y={sopra - 15} width={60} height={20} rx={10} fill={pct >= 0 ? "#e6f4ea" : "#fdecea"} />
                  <text x={X(i)} y={sopra} textAnchor="middle" fontSize="12" fontWeight={700} fill={pct >= 0 ? "#1e7b3c" : "#b42318"}>
                    {`${pct >= 0 ? "+" : "−"}${it(Math.abs(pct), 1)} %`}
                    <title>{`${wk(w)}: fatturato ${fmtM(r, misura)} contro ultimo forecast ${fmtM(u, misura)}`}</title>
                  </text>
                </g>
              );
            })}
            {finestra.map((w, i) => (!fitta || w === sel || (i % Math.ceil(finestra.length / 14) === 0 && Math.abs(i - finestra.indexOf(sel)) > 1)) && <text key={w} x={X(i)} y={326} textAnchor="middle" fontSize="11" fontWeight={w === sel ? 700 : 400} fill="#5b6778" pointerEvents="none">{fitta && w !== sel ? numeroSettimana(w) : wk(w)}</text>)}
            {finestra.includes(sel) && <rect pointerEvents="none" x={X(finestra.indexOf(sel)) - step / 2 + (fitta ? 1 : 6)} y={T} width={step - (fitta ? 2 : 12)} height={B - T} fill="none" stroke="#123e73" strokeWidth={1.5} strokeDasharray="4 3" rx={4} />}
          </svg>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-control bg-surface-sunken px-3 py-2 text-sm">
          <span className="font-semibold">Nel periodo {wk(finestra[0])} – {wk(finestra.at(-1)!)}</span>
          {misura === "picco" ? (
            <>
              {piccoPrev && <span>Giorno più alto previsto: <b className="font-mono">{it(piccoPrev.v)}</b> rotte ({giornoDi(piccoPrev.settimana, iMax(piccoPrev.g))}, {wk(piccoPrev.settimana)})</span>}
              {conf.length > 0 && <span>Giorno più alto fatturato: <b className="font-mono">{it(sReal)}</b> rotte</span>}
              <span className="text-ink-muted">Qui si contano le rotte, cargo bike comprese, per confrontarle con quelle fatturate. I furgoni che servono (senza cargo bike, next e same day dello stesso giorno) sono in <a className="underline" href="#furgoni">Furgoni necessari</a> qui sotto e nel Cruscotto.</span>
            </>
          ) : conf.length === 0 ? <span className="text-ink-muted">nessuna settimana con forecast e fatturato insieme</span> : (
            <>
              <span>Previsto: <b className="font-mono">{fmtM(sPrev, misura)}</b></span>
              <span>Fatturato: <b className="font-mono">{fmtM(sReal, misura)}</b></span>
              <span>Scarto: <b className={`font-mono ${sReal >= sPrev ? "text-ok" : "text-danger"}`}>{sReal >= sPrev ? "+" : "−"}{it(Math.abs((sReal - sPrev) / sPrev) * 100, 1)} %</b></span>
              <span className="text-ink-muted">su {conf.length} settimane con forecast e fatturato</span>
            </>
          )}
        </div>
        {fitta ? <p className="text-xs font-semibold text-ink-muted">Clicca una settimana sul grafico per vederne l&apos;evoluzione qui sotto. Passa il mouse sui punti per i valori.</p> : (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Settimana per l'evoluzione">
            {finestra.map((w) => <button key={w} type="button" aria-pressed={w === sel} onClick={() => scegliSettimana(w)} className={`h-9 rounded-full border px-3 text-xs ${w === sel ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised"}`}>{wk(w)}</button>)}
          </div>
        )}
        <Esplodi dentro titolo="Come si legge il grafico">
        <p className="text-sm text-ink-muted">I punti chiari sono i forecast fatti 1, 2, 3 settimane prima: se stanno sotto la linea blu il forecast è cresciuto avvicinandosi alla settimana; la distanza dalla linea arancione è l&apos;errore finale: la percentuale sopra il punto arancione è il fatturato contro l&apos;ultimo forecast (+ = abbiamo fatto più del previsto). Le rotte SWA/MFN pickup oltre le 3 settimane del next sono simulate. Le rotte fatturate si contano come nel forecast: next tutte (SWA/MFN comprese), same day ogni giorno A + il maggiore tra B e C. Con <b>Rotta massima</b> vedi, per ogni settimana, il giorno più carico: rotte next di quel giorno più il giro same day più grande (il maggiore tra A, B e C, non la somma).</p>
        </Esplodi>
      </section>

      <Esplodi id="evoluzione" titolo={`Evoluzione della ${wk(sel)}`} riassunto={evo.length === 0 ? "Nessuna versione di forecast per questa settimana" : evo.length === 1 ? `Una versione sola: ${fmtM(evo[0].v, misura)}` : `Da ${fmtM(evo[0].v, misura)} a ${fmtM(evo.at(-1)!.v, misura)} in ${evo.length} versioni`}>
        <div className="flex max-w-3xl flex-col gap-3">
          <p className="text-sm text-ink-muted">Tocca una settimana sul grafico qui sopra per cambiarla.<Guida cosa={"Come è cambiata la previsione di questa settimana da un forecast all'altro."} da={"tutte le versioni del file di forecast di Amazon che coprono la settimana"} perche={"Per capire se Amazon sta alzando o abbassando i volumi di quella settimana."} /></p>
          {evo.length === 0 ? <p className="text-sm text-ink-muted">Nessuna versione di forecast per questa settimana.</p> : (
            <svg viewBox="0 0 640 296" className="block w-full" role="img" aria-label={`${wk(sel)}: da ${fmtM(evo[0].v, misura)} a ${fmtM(evo.at(-1)!.v, misura)}`}>
              {[0, 1, 2, 3].map((i) => { const t = elo + ((ehi - elo) * i) / 3; return <g key={i}><line x1={56} x2={620} y1={ey(t)} y2={ey(t)} stroke="#e7e9ee" /><text x={48} y={ey(t) + 4} textAnchor="end" fontSize="11" fill="#5b6778">{misura === "eur" ? it(t / 1000) : it(t)}</text></g>; })}
              {reale(sel) !== null && <><line x1={56} x2={620} y1={ey(reale(sel)!)} y2={ey(reale(sel)!)} stroke={ARANCIO} strokeWidth={2} strokeDasharray="5 3" /><text x={618} y={ey(reale(sel)!) - 6} textAnchor="end" fontSize="11" fill="#a8481a">fatturato {fmtM(reale(sel)!, misura)}</text></>}
              <path d={evo.map((a, i) => `${i ? "L" : "M"}${ex(i)},${ey(a.v)}`).join(" ")} fill="none" stroke={BLU} strokeWidth={2.5} />
              {evo.map((a, i) => <g key={a.versione}><circle cx={ex(i)} cy={ey(a.v)} r={5} fill={BLU}><title>{`versione ${wk(a.versione)}: ${fmtM(a.v, misura)}`}</title></circle>
                {(i === evo.length - 1 || (i % ogniEvo === 0 && evo.length - 1 - i >= ogniEvo)) && <>
                  <text x={ex(i)} y={ey(a.v) - 12} textAnchor="middle" fontSize="12" fontWeight={600} fill="#10213a">{misura === "eur" ? it(a.v / 1000, 1) : it(a.v)}</text>
                  <text x={ex(i)} y={264} textAnchor="middle" fontSize="12" fontWeight={i === evo.length - 1 ? 700 : 400} fill={i === evo.length - 1 ? "#10213a" : "#5b6778"}>{`wk ${numeroSettimana(a.versione)}`}</text>
                  {i === evo.length - 1 && <text x={ex(i)} y={280} textAnchor="middle" fontSize="11" fontWeight={700} fill="#10213a">in uso</text>}
                </>}</g>)}
            </svg>
          )}
          {evo.length > 0 && <p className="text-xs text-ink-muted">Sotto ogni punto c&apos;è la settimana in cui Amazon ha emesso quel forecast. {misura === "eur" ? "Valori in k€." : misura === "picco" ? `Valori: rotte del giorno più carico. Nell'ultimo forecast è ${giornoDi(sel, iMax(evo.at(-1)!.g))}.` : "Valori in rotte."}</p>}
        </div>
      </Esplodi>

      <Esplodi id="precisione" titolo="Precisione per anticipo" riassunto={["stessa settimana", "1 prima", "2 prima", "3 o più prima"].map((l, a) => `${l} ${prec(a) ? `${it(prec(a)!.errore, 1)} %` : "—"}`).join(" · ")}>
        <div className="flex max-w-3xl flex-col gap-3">
          <p className="text-sm text-ink-muted">Errore medio |previsto − fatturato| / fatturato, in euro, sulle settimane chiuse, secondo quanto tempo prima è stato fatto il forecast. Il giudizio sul mese è in <Link className="underline" href="/fatture-amazon/forecast#affidabilita">Rotte previste → Quanto ci si può fidare del forecast</Link>.<Guida cosa={"Di quanto sbaglia in media il forecast, a seconda di quante settimane prima è stato fatto."} da={"le versioni del file di forecast di Amazon e le fatture Amazon delle settimane chiuse"} come={"Errore medio = differenza tra previsto e fatturato (senza segno) ÷ fatturato, in euro. Gli errori medi in alto (forecast della settimana e 2 settimane prima) si aprono qui: tocca il numero per arrivare a questa tabella."} perche={"Per sapere quanto fidarsi di un forecast fatto con 1, 2 o 3 settimane di anticipo."} /></p>
          <TabellaPrecisione prec={p.precisione} stations={p.stations} />
        </div>
      </Esplodi>

      <Esplodi id="settimana-versione" titolo="Settimana × versione" riassunto={`${finestra.length} settimane, le ultime ${versioni.length} versioni del forecast e il fatturato`}>
        <div className="flex flex-col gap-3">
          <p className="text-xs text-ink-muted">{misura === "eur" ? "k€ previsti" : misura === "picco" ? "rotte nel giorno più alto" : "rotte"} · in grassetto la versione in uso · tra parentesi la variazione sulla versione prima<Guida cosa={"Per ogni settimana il valore previsto da ciascuna versione del forecast e, quando c'è, il fatturato."} da={"tutte le versioni del file di forecast di Amazon caricate e le fatture Amazon"} come={"Tra parentesi la variazione sulla versione prima: fino a ±5 % neutra, fino a 15 % gialla, oltre rossa. Il fatturato compare quando le fatture coprono tutti e 7 i giorni. «Versione in uso» e «Previsto» in alto si aprono qui: tocca il numero per arrivare a questa tabella."} perche={"Per vedere i numeri esatti dietro ai grafici."} /></p>
        <div className="overflow-x-auto"><table className="table-base min-w-[820px] text-sm">
          <thead><tr><th>Settimana target</th>{versioni.map((v) => <th key={v} className="text-right">versione {numeroSettimana(v)}</th>)}{<><th className="text-right">Fatturato</th><th className="text-right">Errore</th></>}</tr></thead>
          <tbody>{finestra.map((w) => {
            const xs = perSett(w); const u = xs.at(-1); const r = reale(w); let prev: number | null = null;
            const err = u && r ? ((u.v - r) / r) * 100 : null;
            return <tr key={w}><td className="font-semibold">{wk(w)}{w >= S ? " (aperta)" : ""}</td>
              {versioni.map((v) => { const a = xs.find((x) => x.versione === v); if (!a) return <td key={v} />; const dd = prev ? ((a.v - prev) / prev) * 100 : null; prev = a.v;
                return <td key={v} className={`text-right font-mono ${a === u ? "font-bold" : ""} ${colDelta(dd)}`}>{misura === "eur" ? it(a.v / 1000, 1) : it(a.v)}{dd === null ? "" : ` (${dd >= 0 ? "+" : ""}${it(dd, 1)} %)`}{a.parziale ? "*" : ""}</td>; })}
              {<><td className="text-right font-mono text-[#a8481a]">{r === null ? "—" : misura === "eur" ? it(r / 1000, 1) : it(r)}</td><td className={`text-right font-mono ${colDelta(err)}`}>{err === null ? "—" : `${err >= 0 ? "+" : ""}${it(err, 1)} %`}</td></>}</tr>;
          })}</tbody>
        </table></div>
        <p className="text-xs text-ink-muted">* parziale: settimana oltre l&apos;orizzonte del next (solo same day e SWA simulate). Variazione entro ±5 % neutra, fino a 15 % gialla, oltre rossa. Il fatturato compare appena le fatture coprono tutti e 7 i giorni della settimana (al più tardi 14 giorni dopo il sabato).</p>
        </div>
      </Esplodi>

      <Esplodi id="furgoni" titolo="Furgoni necessari nelle prossime settimane" riassunto={riassuntoFurgoni(p.stations.map((s) => ({ ds: s, flotta: flottaDisp(s), max: massimoDs(s) })), { settimane: settFut.length, ultima: settFut.length ? wk(settFut[settFut.length - 1]) : "" })}>
        <div className="flex flex-col gap-3">
          <p className="text-xs text-ink-muted">nel giorno più carico: next (senza cargo bike) + il giro same day più grande dello stesso giorno · flotta = mezzi in servizio (i sostitutivi coprono i guasti, non si sommano)<Guida cosa={"Quanti furgoni servono nel giorno più carico di ogni settimana, station per station, contro la flotta che hai."} da={"il file di forecast di Amazon e l'elenco dei mezzi del sito"} come={"Per ogni giorno: next con furgone (senza cargo bike) + il giro same day più grande tra A, B e C dello stesso giorno; si prende il giorno più alto della settimana. Di questa settimana contano solo i giorni da oggi in avanti. «Ne servono» è il giorno più pieno di questa settimana e delle due dopo: è il numero del Cruscotto e di «Come va», con le sole rotte scritte da Amazon. Le colonne settimana per settimana, «Max» e «Delta al max» contano anche i ritiri SWA che Amazon non ha ancora scritto, stimati dalle settimane prima; «Max» e «Delta al max» guardano poi tutte le settimane della tabella: per questo possono essere più alti. Nel totale sono la somma del giorno più pieno di ogni station. Il picco del next e quello del same day non si sommano se cadono in giorni diversi. Flotta = Furgoni disponibili = in servizio, più i sostitutivi solo se coprono un mezzo segnato in officina: il sostitutivo prende il posto di un furgone guasto, non si somma (81 in servizio e 15 sostitutivi = 81)."} perche={"In rosso le settimane in cui i furgoni non bastano: così li cerchi per tempo."} /></p>
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr><th>DS</th><th className="text-right">Flotta</th><th className="text-right">In officina</th><th className="text-right">Ne servono, {SETTIMANE_ROTTA_MAX} sett.</th>{settFut.map((w) => <th key={w} className="text-right">{wk(w)}{w === S ? ", da oggi" : ""}</th>)}<th className="text-right">{colonnaMax}</th><th className="text-right">Delta al max</th></tr></thead>
          <tbody>
            {p.stations.map((s) => {
              const xs = settFut.map((w) => ult.get(`${s}|${w}`) ?? null);
              const max = massimoDs(s);
              const fl = flottaDisp(s), dmax = fl - max, ora = adesso(s);
              return <tr key={s}><td className="font-semibold">{s}</td><td className="text-right font-mono">{fl}</td><td className="text-right font-mono text-ink-muted">{p.flotta[s]?.officina ?? 0}</td>
                <td className={`text-right font-mono font-semibold ${ora && ora.picco > fl ? "bg-danger-soft text-danger" : ""}`}>{ora ? `${ora.picco}${ora.parziale ? "*" : ""}` : "—"}</td>
                {xs.map((x, i) => { if (!x) return <td key={i} className="text-right text-ink-faint">—</td>; const n = servono(x); if (n === null) return <td key={i} className="text-right text-ink-faint" title="nel forecast di questa station le next finiscono prima di oggi: non si sa">—</td>; const dl = fl - n, inCorso = x.settimana === S;
                  return <td key={i} className={`text-right font-mono ${x.parziale ? "text-ink-muted" : dl < 0 ? "bg-danger-soft text-danger" : ""}`} title={`giorno più carico${inCorso ? " da oggi in avanti" : ""}: next + same day dello stesso giorno = ${n}${inCorso && n !== x.piccoStessoGiorno ? `, su tutta la settimana ${x.piccoStessoGiorno}` : ""} (il next più alto della settimana da solo è ${x.piccoND}, il giro same day più grande da solo ${x.piccoSD}: se cadono in giorni diversi non escono insieme e non si sommano)${x.swaSimulate ? ` · SWA simulate ${x.swaSimulate}` : ""}${x.parziale ? " · parziale: next non ancora in forecast" : ""} · delta ${dl >= 0 ? "+" : ""}${dl}`}>{n}{x.parziale ? "*" : ""}</td>; })}
                <td className="text-right font-mono font-semibold">{max || "—"}</td>
                <td className={`text-right font-mono font-semibold ${max && dmax < 0 ? "bg-danger-soft text-danger" : max ? "bg-ok-soft text-ok" : ""}`}>{max ? `${dmax >= 0 ? "+" : ""}${dmax}` : "—"}</td></tr>;
            })}
            <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{insieme.disponibili ?? "—"}</td><td className="text-right font-mono">{p.stations.reduce((t, s) => t + (p.flotta[s]?.officina ?? 0), 0)}</td><td className="text-right font-mono">{insieme.servono ?? "—"}{insieme.servono !== null && p.stations.some((s) => adesso(s)?.parziale) ? "*" : ""}</td>
              {settFut.map((w) => { const xs = p.stations.map((s) => ult.get(`${s}|${w}`)).filter(Boolean) as PuntoVersione[]; return <td key={w} className="text-right font-mono">{xs.length && xs.every((x) => servono(x) !== null) ? xs.reduce((t, x) => t + (servono(x) ?? 0), 0) : "—"}{xs.some((x) => x.parziale) ? "*" : ""}</td>; })}<td className="text-right font-mono">{insiemeTutte.servono ?? "—"}</td><td className={`text-right font-mono ${insiemeTutte.liberi !== null && insiemeTutte.liberi < 0 ? "bg-danger-soft text-danger" : ""}`}>{insiemeTutte.liberi === null ? "—" : `${insiemeTutte.liberi >= 0 ? "+" : ""}${insiemeTutte.liberi}`}</td></tr>
          </tbody>
        </table></div>
        <p className="text-xs text-ink-muted">Rosso: mancano furgoni rispetto alla flotta della station. * parziale: settimana senza next nel forecast (solo same day e SWA simulate), esclusa dal massimo. Passa il mouse su una cella per il dettaglio.</p>
        </div>
      </Esplodi>
    </div>
  );
}

function TabellaPrecisione({ prec, stations }: { prec: Precisione[]; stations: string[] }) {
  const tot = [0, 1, 2, 3].map((a) => prec.find((x) => x.station === "TUTTE" && x.anticipo === a) ?? null);
  const max = Math.max(5, ...tot.map((x) => x?.errore ?? 0)) * 1.2;
  const y = (v: number) => 220 - (200 * v) / max;
  const lab = ["stessa settimana", "1 sett. prima", "2 sett. prima", "3+ sett. prima"];
  const c = (e: number | undefined) => (e === undefined ? "" : e <= 5 ? "" : e <= 15 ? "bg-warn-soft text-warn" : "bg-danger-soft text-danger");
  return (
    <>
      {tot.some(Boolean) ? (
        <svg viewBox="0 0 640 260" className="block w-full" role="img" aria-label={`Errore medio sul totale: ${tot.map((x, i) => `${lab[i]} ${x ? `${x.errore} %` : "n.d."}`).join(", ")}`}>
          {[0, 0.5, 1].map((f) => <g key={f}><line x1={56} x2={620} y1={y(max * f)} y2={y(max * f)} stroke="#e7e9ee" /><text x={48} y={y(max * f) + 4} textAnchor="end" fontSize="11" fill="#5b6778">{(max * f).toLocaleString("it-IT", { maximumFractionDigits: 0 })} %</text></g>)}
          {tot.map((x, i) => { const cx = 130 + i * 140; if (!x) return <text key={i} x={cx} y={y(0) - 6} textAnchor="middle" fontSize="11" fill="#8a95a5">n.d.</text>; const top = y(x.errore);
            return <g key={i}><path d={`M${cx - 32},${y(0)} V${top + 4} q0,-4 4,-4 h56 q4,0 4,4 V${y(0)} Z`} fill="#2a78d6"><title>{`${lab[i]}: ${x.errore} % su ${x.settimane} settimane`}</title></path><text x={cx} y={top - 8} textAnchor="middle" fontSize="13" fontWeight={600} fill="#10213a">{x.errore.toLocaleString("it-IT")} %</text></g>; })}
          {lab.map((l, i) => <text key={l} x={130 + i * 140} y={246} textAnchor="middle" fontSize="12" fill="#5b6778">{l}</text>)}
        </svg>
      ) : <p className="text-sm text-ink-muted">Servono settimane chiuse con forecast e fatture caricate.</p>}
      <div className="overflow-x-auto"><table className="table-base text-sm">
        <thead><tr><th>DS</th>{lab.map((l) => <th key={l} className="text-right">{l}</th>)}</tr></thead>
        <tbody>{stations.map((s) => <tr key={s}><td className="font-semibold">{s}</td>{[0, 1, 2, 3].map((a) => { const x = prec.find((p) => p.station === s && p.anticipo === a); return <td key={a} className={`text-right font-mono ${c(x?.errore)}`} title={x ? `${x.settimane} settimane` : ""}>{x ? `${x.errore.toLocaleString("it-IT")} %` : "—"}</td>; })}</tr>)}</tbody>
      </table></div>
    </>
  );
}
