"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { avvisa } from "@/lib/avvisi";
import { erroreSalvando } from "@/lib/erroreClient";
import { quantoVicina } from "@/domain/telematicaVicine";
import { ricalcolaNotti, segnaNotte } from "./actions";
import { fraseNotti } from "./sintesi";

export type Notte = { id: string; giorno: string; station: string; targa: string; luogo: string; metri: number | null; persona: string; autista: string | null; dalle: string | null; alle: string | null; stato: string; nota: string | null };
export type Persona = { persona: string; station: string; notti: number; giustificate: number; n30: number; n90: number; recidivo: boolean; ultima: string; targhe: string; date: string[] };

const it = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const STATO: Record<string, string> = { DA_VERIFICARE: "Da guardare", GIUSTIFICATO: "Giustificata", CONFERMATO: "Confermata" };
const th = "px-2 py-1.5 text-left text-xs font-semibold text-slate-600 border-b border-slate-300 whitespace-nowrap", thn = th + " text-right";
const td = "px-2 py-1.5 border-b border-slate-100 align-top", tdn = td + " text-right tabular-nums";

/** `children` = la regola e le station controllate: stanno sotto i numeri. */
export function NottiClient({ persone, notti, giorno, primoGiorno, oggi, children }: { persone: Persona[]; notti: Notte[]; giorno: string | null; primoGiorno: string | null; oggi: string; children: React.ReactNode }) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<string>(giorno ? `g:${giorno}` : "TUTTE");
  const [lavoro, setLavoro] = useState("");
  // ultimi 30 giorni: stesso confine del conto «30 gg» dei recidivi (giorni dopo oggi − 30)
  const da30 = new Date(Date.parse(oggi + "T12:00:00Z") - 30 * 864e5).toISOString().slice(0, 10);
  const lista = notti.filter((n) => filtro === "TUTTE" || (filtro === "30" ? n.giorno > da30 && n.stato !== "GIUSTIFICATO" : filtro.startsWith("g:") ? n.giorno === filtro.slice(2) : filtro.startsWith("p:") ? n.persona === filtro.slice(2) : n.stato === filtro));
  const vaiNotti = (f: string) => { setFiltro(f); document.getElementById("notti")?.scrollIntoView({ behavior: "smooth" }); };
  // la sezione è chiusa: prima si apre, poi ci si va
  const vaiPersone = () => { const el = document.getElementById("persone"); if (el instanceof HTMLDetailsElement) el.open = true; el?.scrollIntoView({ behavior: "smooth" }); };
  const nRecidivi = persone.filter((p) => p.recidivo).length;
  const nDaVerificare = notti.filter((n) => n.stato === "DA_VERIFICARE").length;
  const n30 = notti.filter((n) => n.giorno > da30 && n.stato !== "GIUSTIFICATO").length;
  const riquadro = (titolo: string, valore: number, onClick: () => void, guida: React.ReactNode, rosso?: boolean) => (
    <div className="card p-4">
      <div className="text-sm font-medium text-ink-muted">{titolo}{guida}</div>
      <button type="button" onClick={onClick} className={`mt-1 text-[28px] font-bold tabular-nums hover:underline ${rosso && valore > 0 ? "text-danger" : ""}`}>{valore}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
    </div>
  );
  const segna = async (n: Notte, stato: "GIUSTIFICATO" | "CONFERMATO" | "DA_VERIFICARE") => {
    const nota = stato === "DA_VERIFICARE" ? "" : window.prompt(stato === "GIUSTIFICATO" ? "Che motivo c'è?" : "Vuoi aggiungere una nota? Puoi lasciarla vuota.", n.nota ?? "");
    if (nota === null) return;
    try { await segnaNotte({ id: n.id, stato, nota }); router.refresh(); } catch (e) { avvisa(erroreSalvando(e), { tipo: "errore" }); }
  };
  const ricalcola = async () => {
    if (!primoGiorno) return;
    const giorni: string[] = [];
    for (let t = Date.parse(primoGiorno + "T12:00:00Z"); t < Date.parse(oggi + "T12:00:00Z"); t += 864e5) giorni.push(new Date(t).toISOString().slice(0, 10));
    let n = 0; const saltati: string[] = [];
    try {
      // due giorni per chiamata e un secondo tentativo: un giorno lento non ferma più tutto il ricalcolo
      for (let i = 0; i < giorni.length; i += 2) {
        const gruppo = giorni.slice(i, i + 2);
        setLavoro(`Ricontrollo ${it(gruppo[0])}… (${i} giorni di ${giorni.length}): non chiudere la pagina`);
        try { n += await ricalcolaNotti(gruppo); } catch { try { n += await ricalcolaNotti(gruppo); } catch { saltati.push(...gruppo); } }
      }
      if (saltati.length) avvisa(`Finito: ${n} notti trovate. Questi giorni non sono riusciti: ${saltati.map(it).join(", ")}. Premi di nuovo per riprovarli.`, { tipo: "errore" });
      else avvisa(`Finito: ${n} notti trovate`, { tipo: "ok" });
      router.refresh();
    } finally { setLavoro(""); }
  };
  const excel = async () => {
    const ExcelJS = (await import("exceljs")).default;
    const { scarica } = await import("@/lib/presenze/excelUtil");
    const wb = new ExcelJS.Workbook();
    const intest = (ws: import("exceljs").Worksheet, col: { h: string; w: number }[]) => { ws.columns = col.map((c) => ({ header: c.h, width: c.w })); ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }]; ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: col.length } }; };
    const wp = wb.addWorksheet("Per persona");
    intest(wp, [{ h: "Persona", w: 28 }, { h: "Station", w: 10 }, { h: "Notti", w: 8 }, { h: "Ultimi 30 gg", w: 12 }, { h: "Ultimi 90 gg", w: 12 }, { h: "Succede spesso", w: 15 }, { h: "Ultima", w: 12 }, { h: "Giustificate", w: 12 }, { h: "Targhe", w: 24 }, { h: "Date", w: 60 }]);
    for (const p of persone) wp.addRow([p.persona, p.station, p.notti, p.n30, p.n90, p.recidivo ? "SI" : "", it(p.ultima), p.giustificate, p.targhe, p.date.map(it).join(", ")]);
    const wn = wb.addWorksheet("Notti");
    intest(wn, [{ h: "Giorno", w: 12 }, { h: "Station", w: 10 }, { h: "Targa", w: 10 }, { h: "Dove", w: 36 }, { h: "Distanza da casa", w: 22 }, { h: "Casa di", w: 28 }, { h: "Guidava", w: 24 }, { h: "Dalle", w: 8 }, { h: "Alle", w: 8 }, { h: "Stato", w: 14 }, { h: "Nota", w: 40 }]);
    for (const n of notti) wn.addRow([it(n.giorno), n.station, n.targa, n.luogo, n.metri != null ? quantoVicina(n.metri) : "stessa via", n.persona, n.autista ?? "", n.dalle ?? "", n.alle ?? "", STATO[n.stato] ?? n.stato, n.nota ?? ""]);
    await scarica(wb, `Furgoni_a_casa_${oggi}.xlsx`);
  };
  return (
    <div className="flex flex-col gap-5">
      <p className="text-[19px] font-bold leading-snug md:text-[22px]">{fraseNotti({ notti: notti.length, daVerificare: nDaVerificare, recidivi: nRecidivi, letta: !!primoGiorno })}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {riquadro("Persone a cui succede spesso", nRecidivi, vaiPersone, <Guida cosa="Quante persone hanno il furgone a casa troppo spesso." da="La telematica dei furgoni, confrontata con le case dei lavoratori." come="Almeno 2 notti in 30 giorni o 3 in 90. Le notti giustificate non contano." perche="Sono quelli da guardare per primi. Il numero apre l'elenco per persona, dove sono in rosso." />, true)}
        {riquadro("Notti da guardare, nell'ultimo anno", nDaVerificare, () => vaiNotti("DA_VERIFICARE"), <Guida cosa="Le notti a casa di cui non hai ancora deciso." da="La telematica dei furgoni, confrontata con le case dei lavoratori." come="Notti dell'ultimo anno con stato «Da guardare»." perche="Ognuna va guardata e segnata. Il numero apre l'elenco già filtrato." />)}
        {riquadro("Notti negli ultimi 30 giorni", n30, () => vaiNotti("30"), <Guida cosa="Quante notti a casa ci sono state negli ultimi 30 giorni." da="La telematica dei furgoni, confrontata con le case dei lavoratori." come="Notti degli ultimi 30 giorni, senza le giustificate." perche="Dice se succede di più o di meno. Il numero apre l'elenco già filtrato." />)}
      </div>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" onClick={excel} disabled={!notti.length}>Scarica in Excel</button>
        <button type="button" className="btn-secondary" onClick={ricalcola} disabled={!!lavoro || !primoGiorno}>Ricontrolla tutti i giorni{primoGiorno ? ` (dal ${it(primoGiorno)})` : ""}</button>
        {lavoro && <span className="text-sm text-ink-muted">{lavoro}</span>}
      </div>
      <Esplodi id="persone" titolo="Per persona: chi, quante volte, quando" aperto={!persone.length}
        riassunto={persone.length ? `${persone.length} ${persone.length === 1 ? "persona" : "persone"} nell'ultimo anno, ${nRecidivi === 1 ? "per una succede spesso" : `per ${nRecidivi} succede spesso`}` : "nessuna notte a casa trovata"}>
        <p className="mb-2 text-sm text-ink-muted">In rosso chi lo fa spesso.<Guida cosa="Una riga per ogni lavoratore nella cui via un furgone ha passato la notte: quante notti, quante negli ultimi 30 e 90 giorni, l'ultima, le targhe e le date. In rosso chi lo fa spesso." da="La telematica dei furgoni, scaricata ogni notte, confrontata con le case dei lavoratori (prese dalle buste o segnate a mano)." come="Si guarda dove il furgone è fermo la sera: se è nella via di un lavoratore, o in una via entro 100 metri, è una notte a casa. Si contano le notti dell'ultimo anno, le giustificate a parte. Spesso = almeno 2 notti in 30 giorni o 3 in 90." perche="Per vedere chi porta a casa il furgone, quante volte e quando." /></p>
        {!persone.length ? <p className="text-sm text-ink-muted">Nessuna notte a casa trovata, tra le case che il sito conosce.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className={th}>Persona (casa)</th><th className={th}>Station</th><th className={thn}>Notti</th><th className={thn}>30 gg</th><th className={thn}>90 gg</th><th className={th}>Ultima</th><th className={th}>Targhe</th><th className={th}>Date</th></tr></thead>
            <tbody>{persone.map((p) => (
              <tr key={p.persona} className={p.recidivo ? "bg-danger-soft" : ""}><td className={td + " font-medium"}><button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => setFiltro(`p:${p.persona}`)}>{p.persona}</button>{p.recidivo && <span className="ml-1 text-xs font-semibold text-danger">succede spesso</span>}</td>
                <td className={td}>{p.station}</td><td className={tdn}>{p.notti}{p.giustificate ? <span className="text-xs text-ink-muted"> (+{p.giustificate} giust.)</span> : null}</td><td className={tdn}>{p.n30}</td><td className={tdn}>{p.n90}</td><td className={td}>{it(p.ultima)}</td><td className={td}>{p.targhe}</td><td className={td + " text-xs"}>{p.date.slice(-8).map(it).join(", ")}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Esplodi>
      <section id="notti" className="card flex flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Le notti<Guida cosa="Una riga per ogni notte: giorno, targa, posto, di chi è la casa, chi guidava e gli orari. Per ogni notte puoi segnare cosa hai deciso." da="La telematica dei furgoni, scaricata ogni notte, confrontata con le case dei lavoratori (prese dalle buste o segnate a mano). Chi guidava lo dice il portale, quando lo sa." come="La targa apre la giornata del furgone: il percorso che mostra dove si è fermato. «Dalle» è l'ora del rientro la sera. «Alle» è l'ora in cui il furgone riparte la mattina dopo dallo stesso posto. Officine e centri autorizzati non contano." perche="Per controllare ogni caso e segnare quelli autorizzati: le notti giustificate non contano in «Succede spesso»." /></h2>
          <select className="input w-auto" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Quali notti">
            <option value="TUTTE">Tutte</option><option value="DA_VERIFICARE">Da guardare</option><option value="CONFERMATO">Confermate</option><option value="GIUSTIFICATO">Giustificate</option><option value="30">Ultimi 30 giorni</option>
            {filtro.startsWith("g:") && <option value={filtro}>Del {it(filtro.slice(2))}</option>}
            {filtro.startsWith("p:") && <option value={filtro}>Di {filtro.slice(2)}</option>}
          </select>
          <span className="text-sm text-ink-muted">{lista.length} {lista.length === 1 ? "notte" : "notti"}</span>
        </div>
        <div className="max-h-[560px] overflow-auto"><table className="w-full text-sm">
          <thead className="sticky top-0 bg-white"><tr><th className={th}>Giorno</th><th className={th}>Targa</th><th className={th}>Dove</th><th className={th}>Casa di</th><th className={th}>Guidava</th><th className={th}>Dalle–alle</th><th className={th}>Stato</th><th className={th} /></tr></thead>
          <tbody>{lista.map((n) => (
            <tr key={n.id}><td className={td}>{it(n.giorno)}<div className="text-xs text-ink-muted">{n.station}</div></td><td className={td + " font-mono"}><Link href={`/telematica/giornata?station=${encodeURIComponent(n.station)}&giorno=${n.giorno}&targa=${encodeURIComponent(n.targa)}`} className="text-brand hover:underline" title="Apri la giornata del furgone">{n.targa}</Link></td><td className={td}>{n.luogo}{n.metri != null && <div className="text-xs text-ink-muted" title="Il furgone non era nella stessa via della casa, ma in una via vicina">via vicina: {quantoVicina(n.metri)}</div>}</td><td className={td}>{n.persona}</td><td className={td}>{n.autista ?? "—"}</td><td className={td}>{n.dalle ?? "?"}–{n.alle ?? "?"}</td>
              <td className={td}>{STATO[n.stato] ?? n.stato}{n.nota && <div className="text-xs text-ink-muted">{n.nota}</div>}</td>
              <td className={td}><div className="flex min-w-44 flex-wrap gap-1">{n.stato !== "GIUSTIFICATO" && <button type="button" className="btn-secondary h-8 px-2 text-xs" onClick={() => segna(n, "GIUSTIFICATO")}>Va bene, c&apos;è un motivo</button>} {n.stato !== "CONFERMATO" && <button type="button" className="btn-secondary h-8 px-2 text-xs" onClick={() => segna(n, "CONFERMATO")}>Confermo: era a casa</button>} {n.stato !== "DA_VERIFICARE" && <button type="button" className="h-8 px-2 text-xs underline" onClick={() => segna(n, "DA_VERIFICARE")}>Rimetti da guardare</button>}</div></td></tr>
          ))}</tbody>
        </table></div>
      </section>
    </div>
  );
}
