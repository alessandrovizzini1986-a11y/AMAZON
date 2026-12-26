"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { nomeLinea, STATI_RICORSO, type StatoRicorso } from "@/domain/incentivi/stati";
import { erroreSalvando } from "@/lib/erroreClient";
import { salvaCorrezione, salvaCr, salvaRegole, segnaRicorso } from "./actions";

function useSalva() {
  const router = useRouter();
  const [inCorso, start] = useTransition();
  const [msg, setMsg] = useState("");
  const salva = (f: () => Promise<unknown>, ok: string) => start(async () => {
    try { await f(); setMsg(ok); router.refresh(); } catch (e) { setMsg(erroreSalvando(e)); }
  });
  return { inCorso, msg, salva };
}

/** A che punto è il ricorso di una settimana per una station: titolare e chi fa il giro del portale. */
export function FormRicorso({ inizio, ds, stato, note }: { inizio: string; ds: string; stato: StatoRicorso | null; note: string }) {
  const { inCorso, msg, salva } = useSalva();
  const [s, setS] = useState<StatoRicorso>(stato ?? "aperta");
  const [n, setN] = useState(note);
  const [recuperato, setRecuperato] = useState("");
  return (
    <details className="text-xs">
      <summary className="cursor-pointer underline">{stato ? STATI_RICORSO[stato] : "Segna"}</summary>
      <div className="mt-1 flex flex-col gap-1">
        <select className="input text-xs" value={s} onChange={(e) => setS(e.target.value as StatoRicorso)}>
          {Object.entries(STATI_RICORSO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {s === "chiusa_ok" && <input className="input text-xs" inputMode="decimal" placeholder="Quanto abbiamo recuperato (€)" value={recuperato} onChange={(e) => setRecuperato(e.target.value)} />}
        <input className="input text-xs" placeholder="Nota (facoltativa)" value={n} onChange={(e) => setN(e.target.value)} />
        <button type="button" className="btn-secondary text-xs" disabled={inCorso} onClick={() => salva(() => segnaRicorso({ inizio, ds, stato: s, note: n, importoRecuperato: recuperato ? Number(recuperato.replace(",", ".")) : null }), "Salvato ✓")}>Salva il ricorso</button>
        {msg && <span className="text-ink-muted">{msg}</span>}
      </div>
    </details>
  );
}

const DS = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1", "DVN5", "DVN6", "DLZ3"];

/** CR di un giorno e correzione delle rotte (solo super admin). */
export function FormCrCorrezione() {
  const { inCorso, msg, salva } = useSalva();
  const [data, setData] = useState(""), [ds, setDs] = useState("DER1"), [linea, setLinea] = useState("ND");
  const [cr100, setCr100] = useState(false), [nota, setNota] = useState(""), [rotte, setRotte] = useState("");
  const campi = (
    <div className="flex flex-wrap gap-2">
      <input type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} />
      <select className="input" value={ds} onChange={(e) => setDs(e.target.value)}>{DS.map((d) => <option key={d}>{d}</option>)}</select>
      <select className="input" value={linea} onChange={(e) => setLinea(e.target.value)}><option value="ND">Next day</option><option value="SD">Same day</option></select>
    </div>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">Affidabilità (CR, Capacity Reliability) di un giorno</h3>
        {campi}
        <label className="flex items-center gap-2"><input type="checkbox" checked={cr100} onChange={(e) => setCr100(e.target.checked)} /> Al 100% (togli la spunta se è sotto)</label>
        <input className="input" placeholder="Nota, per esempio: dal portale" value={nota} onChange={(e) => setNota(e.target.value)} />
        <button type="button" className="btn-primary" disabled={inCorso || !data} onClick={() => salva(() => salvaCr({ data, ds, linea, cr100, nota }), "Salvata ✓")}>Salva l&apos;affidabilità del giorno</button>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">Correggi le rotte di un giorno</h3>
        {campi}
        <input className="input" inputMode="numeric" placeholder="Rotte giuste del giorno" value={rotte} onChange={(e) => setRotte(e.target.value)} />
        <input className="input" placeholder="Motivo (obbligatorio)" value={nota} onChange={(e) => setNota(e.target.value)} />
        <button type="button" className="btn-primary" disabled={inCorso || !data || rotte === "" || nota.length < 3} onClick={() => salva(() => salvaCorrezione({ data, ds, linea, rotte: Number(rotte), motivo: nota }), "Salvata ✓ Vale al posto di fatture e rotte previste.")}>Salva la correzione</button>
      </div>
      {msg && <p className="text-sm md:col-span-2">{msg}</p>}
    </div>
  );
}

/** Regole della stagione che aspettano la conferma di Amazon, soglia e rotte di partenza (solo super admin). */
export function FormRegole({ p2Fine, regolaCrP1, arrotondamento, soglia, baseline }: { p2Fine: string; regolaCrP1: string; arrotondamento: string; soglia: number; baseline: Record<string, number> }) {
  const { inCorso, msg, salva } = useSalva();
  const [fine, setFine] = useState(p2Fine), [regola, setRegola] = useState(regolaCrP1), [arr, setArr] = useState(arrotondamento), [sg, setSg] = useState(String(soglia));
  const [base, setBase] = useState<Record<string, string>>(Object.fromEntries(Object.entries(baseline).map(([k, v]) => [k, String(v)])));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col text-xs">Fine del P2<input type="date" className="input" value={fine} onChange={(e) => setFine(e.target.value)} /></label>
        <label className="flex flex-col text-xs">Affidabilità (CR) del P1<select className="input" value={regola} onChange={(e) => setRegola(e.target.value)}><option value="giornaliera">giornaliera</option><option value="settimanale">settimanale</option></select></label>
        <label className="flex flex-col text-xs">Arrotondamento del fattore<select className="input" value={arr} onChange={(e) => setArr(e.target.value)}><option value="eccesso">per eccesso</option><option value="difetto">per difetto</option><option value="matematico">matematico</option></select></label>
        <label className="flex flex-col text-xs">Soglia «OK» (€)<input className="input" inputMode="numeric" value={sg} onChange={(e) => setSg(e.target.value)} /></label>
      </div>
      <p className="text-xs font-semibold">Rotte di partenza (baseline) al giorno</p>
      <div className="flex flex-wrap gap-2">
        {Object.keys(base).sort().map((k) => (
          <label key={k} className="flex flex-col text-xs">{nomeLinea(k)}<input className="input w-20" inputMode="numeric" value={base[k]} onChange={(e) => setBase({ ...base, [k]: e.target.value })} /></label>
        ))}
      </div>
      <button type="button" className="btn-primary self-start" disabled={inCorso} onClick={() => salva(() => salvaRegole({
        p2Fine: fine, regolaCrP1: regola, arrotondamento: arr, sogliaEsitoEuro: Number(sg),
        baseline: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v.trim() === "" ? null : Number(v)])),
      }), "Regole salvate ✓")}>Salva le regole</button>
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}
