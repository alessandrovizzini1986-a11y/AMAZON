"use client";

import { useState } from "react";
import Link from "next/link";
import type { Proposta } from "@/domain/gls/proposta";
import { parametriDelFile, provaProposta, type Copre, type Parametri } from "@/domain/gls/provaProposta";
import { euro, n } from "../sintesi";
import { fraseResta, leggiNumero } from "./sintesi";

type PerPeriodo = "responsabili" | "giorni" | "assenze" | "perRotta" | "prezzo";
type Solo = "spedizioni" | "cassonati" | "quotaPremio" | "fissa";
const RIGHE: { k: PerPeriodo; nome: string; dec: number; per?: number; max: number; min: number }[] = [
  { k: "responsabili", nome: "Responsabili che escono a consegnare", dec: 0, min: 0, max: 20 },
  { k: "giorni", nome: "Per quanti giorni al mese, ognuno", dec: 0, min: 0, max: 26 },
  { k: "assenze", nome: "Malattie, infortuni e congedi su 100 giornate", dec: 1, per: 100, min: 0, max: 60 },
  { k: "perRotta", nome: "Spedizioni affidate per rotta", dec: 1, min: 20, max: 150 },
  { k: "prezzo", nome: "Prezzo a rotta, €", dec: 0, min: 100, max: 900 },
];
const SOLI: { k: Solo; nome: string; dec: number; per?: number; min: number; max: number }[] = [
  { k: "spedizioni", nome: "Spedizioni al mese", dec: 0, min: 10000, max: 300000 },
  { k: "cassonati", nome: "Cassonati che posso restituire", dec: 0, min: 0, max: 20 },
  { k: "quotaPremio", nome: "Premio di risultato pagato, %", dec: 0, per: 100, min: 0, max: 100 },
];
const COPRE: { v: Copre; nome: string }[] = [{ v: "Giugno", nome: "Solo lo scatto di giugno" }, { v: "Contratto", nome: "Tutti e due gli scatti" }, { v: "Tutto", nome: "Scatti e premio" }, { v: "Fissa", nome: "Una percentuale fissa" }, { v: "Niente", nome: "Niente" }];
const scritto = (v: number, dec: number, per = 1) => String(Math.round(v * per * 10 ** dec) / 10 ** dec).replace(".", ",");

/** I parametri gialli dell'Excel, da muovere qui: stesse formule del foglio I CONTI. Non salva niente e non cambia la proposta. */
export function EseCambio({ p, corti }: { p: Proposta; corti: string[] }) {
  const file = parametriDelFile(p), prima = provaProposta(p, file);
  const [x, setX] = useState<Parametri>(file), [testi, setTesti] = useState<Record<string, string>>({});
  const e = provaProposta(p, x), cambiato = JSON.stringify(x) !== JSON.stringify(file) || Object.keys(testi).length > 0;
  const scrivi = (id: string, t: string, r: { min: number; max: number; per?: number }, metti: (v: number) => void) => {
    setTesti((m) => ({ ...m, [id]: t }));
    const v = leggiNumero(t);
    if (v !== null && v >= r.min && v <= r.max) metti(v / (r.per ?? 1));
  };
  const casella = (id: string, valore: number, r: { nome: string; dec: number; per?: number; min: number; max: number }, metti: (v: number) => void, dove = "") => {
    const t = testi[id] ?? scritto(valore, r.dec, r.per), v = leggiNumero(t), male = v === null || v < r.min || v > r.max;
    return <input className={`input h-11 w-full px-2 text-right tabular-nums ${male ? "border-danger bg-danger-soft" : ""}`} inputMode="decimal" aria-label={`${r.nome}${dove}`} aria-invalid={male} title={male ? `Da ${n(r.min)} a ${n(r.max)}` : undefined} value={t} onChange={(ev) => scrivi(id, ev.target.value, r, metti)} />;
  };
  const fuori = [...RIGHE.flatMap((r) => corti.map((_, i) => ({ id: `${r.k}${i}`, r }))), ...SOLI.map((r) => ({ id: r.k, r })), { id: "fissa", r: { nome: "Percentuale", min: 0, max: 30 } }].filter(({ id, r }) => { const t = testi[id]; if (t === undefined) return false; const v = leggiNumero(t); return v === null || v < r.min || v > r.max; });
  const riga = (nome: string, v: number[], f: (x: number) => string) => <tr key={nome}><td className="min-w-[8rem]">{nome}</td>{v.map((t, i) => <td key={i} className={`whitespace-nowrap text-right tabular-nums ${t < 0 ? "text-danger" : ""}`}>{f(t)}</td>)}</tr>;
  const segno = (d: number) => (Math.abs(d) < 0.5 ? "come nel file" : `${d > 0 ? "+" : "-"}${euro(Math.abs(d))} rispetto al file`);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-4 gap-2 whitespace-nowrap text-right text-xs font-semibold tracking-tight text-ink-muted" aria-hidden>{corti.map((c) => <span key={c}>{c}</span>)}</div>
        {RIGHE.map((r) => (
          <fieldset key={r.k}><legend className="mb-1 text-sm font-semibold">{r.nome}{r.k === "assenze" && !!p.base.ferie && <span className="block text-[13px] font-normal text-ink-muted">Ferie e ROL non sono qui: sono {n(p.base.ferie * 100)} su 100, un diritto, e il conto le copre sempre. <Link className="font-semibold text-brand underline" href="/personale-assenze?cliente=gls">Vedi malattie e infortuni mese per mese</Link></span>}</legend>
            <div className="grid grid-cols-4 gap-2">{corti.map((c, i) => <div key={c}>{casella(`${r.k}${i}`, x[r.k][i], r, (v) => setX((y) => ({ ...y, [r.k]: y[r.k].map((z, j) => (j === i ? v : z)) })), `, ${p.periodi[i]}`)}</div>)}</div>
          </fieldset>
        ))}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {SOLI.map((r) => <label key={r.k} className="flex flex-col justify-end gap-1 text-sm font-semibold">{r.nome}<span className="font-normal">{casella(r.k, x[r.k], r, (v) => setX((y) => ({ ...y, [r.k]: v })))}</span></label>)}
          <label className="flex flex-col justify-end gap-1 text-sm font-semibold">Esodo<select className="input h-11 font-normal" value={x.esodo ? "si" : "no"} onChange={(ev) => setX({ ...x, esodo: ev.target.value === "si" })}><option value="si">Dentro il prezzo</option><option value="no">Lo paga GLS a parte</option></select></label>
          <label className="flex flex-col justify-end gap-1 text-sm font-semibold">Cosa copre GLS degli aumenti<select className="input h-11 font-normal" value={x.copre} onChange={(ev) => setX({ ...x, copre: ev.target.value as Copre })}>{COPRE.map((c) => <option key={c.v} value={c.v}>{c.nome}</option>)}</select></label>
          {x.copre === "Fissa" && <label className="flex flex-col justify-end gap-1 text-sm font-semibold">Quale percentuale<span className="font-normal">{casella("fissa", x.fissa, { nome: "Percentuale", dec: 1, per: 100, min: 0, max: 30 }, (v) => setX((y) => ({ ...y, fissa: v })))}</span></label>}
        </div>
      </div>
      <div className="rounded-control bg-surface-sunken p-3">
        <div aria-live="polite">
          {fuori.length > 0 ? <p className="font-semibold text-danger">Controlla la casella rossa: {fuori[0].r.nome.toLowerCase()}, da {n(fuori[0].r.min)} a {n(fuori[0].r.max)}. Il conto usa ancora il numero di prima.</p>
            : <p className="font-semibold">{cambiato ? fraseResta(e.map((q) => q.resta), p.periodi, "con i tuoi numeri") : "Sono i numeri del file: cambiane uno e il conto si rifà."}</p>}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">{e.map((q, i) => <div key={corti[i]} className="rounded-control border border-line bg-surface-raised p-3"><dt className="text-[13px] font-semibold text-ink-muted">Ci resta al mese, {corti[i]}</dt><dd className={`text-[20px] font-bold tabular-nums ${q.resta < 0 ? "text-danger" : ""}`}>{euro(q.resta)}</dd><dd className="text-[13px] text-ink-muted">{segno(q.resta - prima[i].resta)}</dd></div>)}</dl>
        <div className="mt-3 overflow-x-auto"><table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2" data-tabella="larga" data-tabella-intera>
          <thead><tr><th scope="col">Voce</th>{corti.map((c) => <th key={c} scope="col" className="whitespace-nowrap !text-right">{c}</th>)}</tr></thead>
          <tbody>
            {riga("Autisti, senza motricisti", e.map((q) => q.autisti), (v) => n(v, 1))}
            {riga("Ancora da far uscire", e.map((q) => q.daUscire), (v) => n(v, 1))}
            {riga("Costo di una rotta", e.map((q) => q.costoRotta), (v) => euro(v))}
            {riga("Prezzo minimo a rotta", e.map((q) => q.minimo), (v) => euro(v))}
            {riga(x.copre === "Giugno" ? "Tariffa a spedizione, da giugno 2027" : "Tariffa a spedizione, con l'aumento", e.map((q) => q.tariffaSpedizione), (v) => euro(v, 2))}
          </tbody>
        </table></div>
        <button type="button" className="btn-secondary mt-3 h-11" disabled={!cambiato} onClick={() => { setX(file); setTesti({}); }}>Torna ai numeri del file</button>
      </div>
    </div>
  );
}
