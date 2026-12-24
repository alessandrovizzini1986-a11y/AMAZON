import type { RolExfInScadenza } from "@/lib/personale/rolExf";
import { RolExfAzioni } from "./RolExfAzioni";
import { Guida } from "@/components/Guida";
import Link from "next/link";
import { impacca } from "./pacco";
import { quante } from "@/domain/righeTotale";

/** Righe della tabella per persona mostrate subito: le altre con il collegamento "Mostra tutte". */
const RIGHE_SUBITO = 40;

const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT")} €`;
const it = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const th = "px-2 py-1.5 text-left text-xs font-semibold text-slate-600 border-b border-slate-300 whitespace-nowrap";
const thn = th + " text-right";
const td = "px-2 py-1.5 border-b border-slate-100 whitespace-nowrap";
const tdn = td + " text-right tabular-nums";

/** ROL ed ex festività dell'anno da far godere entro il 31 marzo, altrimenti si pagano nella busta di aprile (LUL di marzo). */
export function RolExf({ d, gls, tutte, hrefTutte }: { d: RolExfInScadenza; gls: boolean; tutte: boolean; hrefTutte: string }) {
  const persone = d.persone.filter((p) => (p.station === "GLS") === gls);
  const usciti = (d.usciti ?? []).filter((p) => (p.station === "GLS") === gls);
  if (!persone.length && !usciti.length) return null;
  const stations = [...new Set(persone.map((p) => p.station))].sort();
  const S = (xs: typeof persone, f: (p: (typeof persone)[number]) => number) => xs.reduce((a, p) => a + f(p), 0);
  const conValore = persone.some((p) => p.valore !== null);
  const mesi = Math.max(1, d.mesiRestanti);
  return (
    <section id="rol-exf" className="card flex flex-col gap-3 p-4 md:p-5">
      <div>
        <h2 className="text-[17px] font-semibold">ROL ed ex festività {d.anno} da far godere entro il {it(d.scadenza)}<Guida {...{ cosa: "Le ore di ROL e di ex festività dell'anno che le persone devono ancora godere, in tutto e per station.", da: "I saldi di ROL ed ex festività delle buste paga caricate ogni mese (LUL). Il valore in euro usa l'anagrafica dei costi.", come: "Fino alla busta di dicembre è il residuo previsto al 31/12; da gennaio è il saldo in busta meno il maturato del nuovo anno. Da programmare al mese = ore diviso i mesi che mancano alla scadenza. Valore = ore per quanto vale un'ora di ogni persona.", perche: "Quello che resta alla scadenza va pagato in busta: meglio farlo godere prima." }} /></h2>
        <p className="text-sm text-ink-muted">
          <b>{persone.length} persone</b> hanno ancora <b>{n1(S(persone, (p) => p.rol))} h di ROL</b> e <b>{n1(S(persone, (p) => p.exfest))} h di ex festività</b>
          {conValore && <> (valore {eur(S(persone, (p) => p.valore ?? 0))})</>}. Quello che resta al 31/03 si paga nella busta di aprile (paga del 27 aprile, LUL di marzo).
          Fino alla busta di dicembre è il residuo previsto al 31/12; da gennaio è il saldo in busta meno il maturato del nuovo anno (il goduto si scala prima dal residuo vecchio).
        </p>
      </div>
      <RolExfAzioni persone={impacca(persone, ["station", "gruppo", "codice", "nome", "qualifica", "rol", "exfest", "fonte", "valore"])} anno={d.anno} scadenza={d.scadenza} mesiRestanti={d.mesiRestanti} gls={gls} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Station</th><th className={thn}>Persone</th><th className={thn}>ROL (h)</th><th className={thn}>Ex fest. (h)</th><th className={thn}>Totale (h)</th><th className={thn}>Da programmare al mese (h)</th>{conValore && <th className={thn}>Valore</th>}</tr></thead>
          <tbody>{stations.map((s) => { const xs = persone.filter((p) => p.station === s), t = S(xs, (p) => p.rol + p.exfest); return (
            <tr key={s}><td className={td + " font-medium"}>{s}</td><td className={tdn}>{xs.length}</td><td className={tdn}>{n1(S(xs, (p) => p.rol))}</td><td className={tdn}>{n1(S(xs, (p) => p.exfest))}</td><td className={tdn + " font-semibold"}>{n1(t)}</td><td className={tdn}>{n1(t / mesi)}</td>{conValore && <td className={tdn}>{eur(S(xs, (p) => p.valore ?? 0))}</td>}</tr>); })}</tbody>
          {stations.length > 1 && <tfoot><tr className="font-semibold"><td className={td}>Totale</td><td className={tdn}>{persone.length}</td><td className={tdn}>{n1(S(persone, (p) => p.rol))}</td><td className={tdn}>{n1(S(persone, (p) => p.exfest))}</td><td className={tdn}>{n1(S(persone, (p) => p.rol + p.exfest))}</td><td className={tdn}>{n1(S(persone, (p) => p.rol + p.exfest) / mesi)}</td>{conValore && <td className={tdn}>{eur(S(persone, (p) => p.valore ?? 0))}</td>}</tr></tfoot>}
        </table>
      </div>
      <details open={tutte}>
        <summary className="cursor-pointer text-sm font-semibold">Persona per persona, da chi ne ha di più ({persone.length})<Guida {...{ cosa: "Le persone una per una, da chi ha più ore da godere, con la busta da cui viene il dato. Il nome apre i suoi cedolini nell'archivio dei cedolini. È chiuso perché fino alla busta di dicembre ROL ed ex festività al 31/12 sono già nella tabella per persona qui sopra; da gennaio qui conta il saldo meno il maturato del nuovo anno, che in quella tabella non c'è. In più c'è quanto programmare al mese fino a marzo.", da: "I saldi di ROL ed ex festività delle buste paga caricate ogni mese (LUL). Il valore in euro usa l'anagrafica dei costi.", come: "Totale = ROL più ex festività. Al mese = totale diviso i mesi che mancano alla scadenza.", perche: "Per programmare i permessi persona per persona." }} /></summary>
        <div className="mt-2 max-h-[520px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white"><tr><th className={th}>Persona</th><th className={th}>Station</th><th className={th}>Qualifica</th><th className={thn}>ROL (h)</th><th className={thn}>Ex fest. (h)</th><th className={thn}>Totale (h)</th><th className={thn}>Al mese fino a marzo (h)</th>{conValore && <th className={thn}>Valore</th>}<th className={th}>Da</th></tr></thead>
            <tbody>{(tutte ? persone : persone.slice(0, RIGHE_SUBITO)).map((p) => (
              <tr key={p.station + p.codice}><td className={td + " font-medium"}>{gls || !p.codice ? p.nome : <Link className="text-brand underline" href={`/personale-buste/archivio?${new URLSearchParams({ codice: p.codice, gruppo: p.gruppo })}`}>{p.nome}</Link>}</td><td className={td}>{p.station}</td><td className={td}>{p.qualifica}</td><td className={tdn}>{n1(p.rol)}</td><td className={tdn}>{n1(p.exfest)}</td><td className={tdn + " font-semibold"}>{n1(p.rol + p.exfest)}</td><td className={tdn}>{n1((p.rol + p.exfest) / mesi)}</td>{conValore && <td className={tdn}>{p.valore === null ? "—" : eur(p.valore)}</td>}<td className={td + " text-xs text-ink-muted"}>{p.fonte}</td></tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold"><td className={td}>Totale</td><td className={td}></td><td className={td}>{quante(persone.length, "persona", "persone")}</td><td className={tdn}>{n1(S(persone, (p) => p.rol))}</td><td className={tdn}>{n1(S(persone, (p) => p.exfest))}</td><td className={tdn}>{n1(S(persone, (p) => p.rol + p.exfest))}</td><td className={tdn}>{n1(S(persone, (p) => p.rol + p.exfest) / mesi)}</td>{conValore && <td className={tdn}>{eur(S(persone, (p) => p.valore ?? 0))}</td>}<td className={td}></td></tr></tfoot>
          </table>
        </div>
        {!tutte && persone.length > RIGHE_SUBITO && <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-muted">Vedi le prime {RIGHE_SUBITO} di {persone.length}, da chi ne ha di più. I totali qui sopra e l&apos;Excel contano tutte le persone. <Link className="btn-secondary" href={hrefTutte} scroll={false}>Mostra tutte le {persone.length} righe</Link></p>}
      </details>
      {usciti.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Già usciti: fuori dalla lista ({usciti.length})<Guida {...{ cosa: "Persone che nell'ultima busta avevano ancora ROL o ex festività, ma sono già uscite: non si fanno godere, le ore si pagano con la busta di uscita.", da: "Le stesse buste; la data di uscita dal file HR più recente o, per chi non c'è (GLS), dall'ultimo cedolino.", come: "Uscito = data di cessazione già passata. Non contano nei totali qui sopra né nel Cruscotto.", perche: "Restano in archivio, con la data di uscita, per controllare che le ore siano state pagate in uscita (titolare 15/12/2026)." }} /></summary>
          <table className="mt-2 w-full text-sm">
            <thead><tr><th className={th}>Persona</th><th className={th}>Station</th><th className={th}>Uscito il</th><th className={thn}>ROL (h)</th><th className={thn}>Ex fest. (h)</th></tr></thead>
            <tbody>{usciti.map((p) => <tr key={p.station + p.codice}><td className={td + " font-medium"}>{p.nome}</td><td className={td}>{p.station}</td><td className={td}>{it(p.uscitoIl)}</td><td className={tdn}>{n1(p.rol)}</td><td className={tdn}>{n1(p.exfest)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td className={td}>Totale</td><td className={td}></td><td className={td}>{quante(usciti.length, "persona", "persone")}</td><td className={tdn}>{n1(usciti.reduce((a, p) => a + p.rol, 0))}</td><td className={tdn}>{n1(usciti.reduce((a, p) => a + p.exfest, 0))}</td></tr></tfoot>
          </table>
        </details>
      )}
    </section>
  );
}
