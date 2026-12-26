"use client";

import { fmtDateTime } from "@/lib/format";
import { useMemo, useState } from "react";
import Link from "next/link";
import { controlloSettimanale, righePerDriver, type Categoria, type EsitoSettimanale } from "@/domain/presenze/controlloSettimanale";
import { domenicheStation, riepilogoStation, type DomenicaRigaSett } from "@/domain/presenze/vistaSettimanale";
import { daysBetween, GG, weekday } from "@/domain/presenze/grid";
import { ddmm } from "@/domain/presenze/messaggi";
import { STATIONS, type Station } from "@/domain/presenze/regole";
import { caricaDatiMese } from "@/lib/presenze/carica";
import { MalattieMese } from "../MalattieMese";
import { scarica } from "@/lib/presenze/excelUtil";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { PASSO } from "@/domain/percorsi/percorso";
import { BloccoMog } from "../BloccoMog";
import { ConCollegamento } from "../ConCollegamento";
import { erroreLeggendo } from "@/lib/erroreClient";
import { meseScritto } from "@/lib/mesi";
import { quante, sommaDi } from "@/domain/righeTotale";
import type { TrackingInput } from "@/domain/presenze/controlloSettimanale";

export type RunSalvata = { id: string; station: string | null; da: string; a: string; nAlert: number; eseguitoDa: string; eseguitoIl: string; aperti: number };

const SIMBOLO_CLASS: Record<string, string> = {
  "+1": "bg-[#fbe9e7] text-danger font-bold",
  "-1": "bg-[#fdf1dc] text-warn font-bold",
  H: "bg-[#e5f0f7] text-info font-bold",
  A: "bg-[#efe7f7] text-[#5b2a86] font-bold",
  ORE: "bg-[#fbe9e7] text-[#8a1c0a] font-bold ring-1 ring-inset ring-danger",
  ACC: "bg-[#fff4cc] text-[#7a5a00] font-bold",
  ok: "text-ok",
  "?": "bg-surface-sunken text-ink-muted",
  "": "",
};

const oggiIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function periodoDefault() {
  const oggi = oggiIso();
  const ieri = new Date(oggi + "T00:00:00Z");
  ieri.setUTCDate(ieri.getUTCDate() - 1);
  const a = ieri.toISOString().slice(0, 10);
  return { da: a.slice(0, 8) + "01", a };
}

export function SettimanaleClient({ utente, giustificativi, dispatcher, mezzi, runs, canRun }: {
  utente: string; giustificativi: string[]; dispatcher: string[]; mezzi: string[]; /** i controlli salvati quando le risposte si segnavano anche qui (fino al 24/12/2026); null = non si leggono adesso */ runs: RunSalvata[] | null; canRun: boolean;
}) {
  const [p, setP] = useState(periodoDefault);
  const [station, setStation] = useState<"TUTTE" | Station>("TUTTE");
  const [stato, setStato] = useState("");
  const [errori, setErrori] = useState<string[]>([]);
  const [esiti, setEsiti] = useState<EsitoSettimanale[]>([]);
  const [dom, setDom] = useState<DomenicaRigaSett[]>([]);
  const [lavoro, setLavoro] = useState(false);
  const [filtroSt, setFiltroSt] = useState("TUTTE");
  const [filtroEsito, setFiltroEsito] = useState("ALERT");
  const [vistaDom, setVistaDom] = useState<"" | "consec" | "6dom">("");
  const [mogIn, setMogIn] = useState<{ mese: string; finoA: string; tracking: TrackingInput[] } | null>(null);
  /** mese dell'ultimo controllo fatto e quanti ne sono stati fatti: il riquadro delle malattie si rilegge a ogni controllo */
  const [giro, setGiro] = useState<{ mese: string; n: number } | null>(null);

  const esegui = async () => {
    if (p.da > p.a) { setErrori(["La data di inizio è dopo quella di fine."]); return; }
    if (p.da.slice(0, 7) !== p.a.slice(0, 7)) { setErrori(["Scegli due date dello stesso mese: i tracking sono mensili."]); return; }
    setLavoro(true); setErrori([]); setEsiti([]); setDom([]);
    try {
      const dati = await caricaDatiMese(p.a.slice(0, 7), setStato);
      setMogIn({ mese: p.a.slice(0, 7), finoA: p.a, tracking: dati.tracking.filter((t) => t.tipo === "STD") });
      const err = [...dati.avvisi];
      if (!dati.flex.length) err.push("Mancano i pacchi di Amazon di questo mese: senza, non so chi ha lavorato davvero. Arrivano con il giro del portale.");
      const stations = station === "TUTTE" ? STATIONS.filter((s) => dati.tracking.some((t) => t.station === s) || dati.flex.some((f) => f.station === s)) : [station];
      if (!stations.length) err.push(`Mancano i tracking di ${meseScritto(p.a.slice(0, 7))}: caricali in Archivio file.`);
      const out: EsitoSettimanale[] = [];
      const doms: DomenicaRigaSett[] = [];
      for (const st of stations) {
        setStato(`Controllo ${st}…`);
        await new Promise((r) => setTimeout(r, 0));
        const mancano = (["SIC", "STD"] as const).filter((t) => !dati.tracking.some((x) => x.station === st && x.tipo === t));
        if (mancano.length) { err.push(`${st}: manca il tracking ${mancano.map((t) => (t === "SIC" ? "dei dipendenti" : "dei somministrati")).join(" e ")}. Caricalo in Archivio file.`); continue; }
        try {
          out.push(controlloSettimanale(dati.tracking.filter((t) => t.station === st), dati.flex, { station: st, da: p.da, a: p.a, giustificativi, dispatcher, addettiMezzi: mezzi, senzaAccordoDomenica: true, idRigoroso: true }, dati.tracking));
          doms.push(...domenicheStation(st, dati.tracking, p.da, p.a));
        } catch (e) {
          err.push(`${st}: ${erroreLeggendo(e)}`);
        }
      }
      setEsiti(out); setDom(doms); setErrori(err); setStato(""); setGiro((x) => ({ mese: p.a.slice(0, 7), n: (x?.n ?? 0) + 1 }));
    } catch (e) {
      setErrori([erroreLeggendo(e)]);
    } finally {
      setLavoro(false);
    }
  };

  const giorni = useMemo(() => (esiti.length ? daysBetween(esiti[0].da, esiti[0].a) : []), [esiti]);
  const righe = useMemo(() => esiti.flatMap(righePerDriver), [esiti]);
  const visibili = righe.filter((r) =>
    (filtroSt === "TUTTE" || r.station === filtroSt) &&
    (filtroEsito === "TUTTI" || (filtroEsito === "ALERT" ? r.piu1 + r.meno1 + r.h + r.a + r.ore + r.acc > 0 : filtroEsito === "+1" ? r.piu1 > 0 : filtroEsito === "-1" ? r.meno1 > 0 : filtroEsito === "H" ? r.h > 0 : filtroEsito === "ORE" ? r.ore > 0 : filtroEsito === "ACC" ? r.acc > 0 : r.a > 0)));
  const riep = esiti.map(riepilogoStation);
  const nOre = riep.reduce((s, r) => s + r.ore, 0);
  const nConsec = dom.filter((d) => d.oltre6).length;
  const nSeiDom = dom.reduce((s, d) => s + d.seiPiuDom.length, 0);
  const domVisibili = dom.filter((d) => (vistaDom === "consec" ? d.oltre6 : vistaDom === "6dom" ? d.seiPiuDom.length > 0 : d.oltre6 || d.seiPiuDom.length > 0));

  const excel = async () => {
    await scarica((await import("@/lib/presenze/excelSettimanale")).excelSettimanale(esiti, dom, { da: p.da, a: p.a, utente, giustificativi, dispatcher: dispatcher.length }), `Controllo_settimanale_${p.da}_${p.a}.xlsx`);
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm">Le richieste alle station si segnano nella Verifica: <Link className="font-semibold text-brand underline" href={PASSO.verifica(p.a.slice(0, 7)).href}>apri la Verifica tracking</Link>.</p>
      <section className="card flex flex-wrap items-end gap-3 p-4 md:p-5">
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Dal
          <input type="date" className="input h-11 w-44" value={p.da} onChange={(e) => setP({ ...p, da: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Al
          <input type="date" className="input h-11 w-44" value={p.a} onChange={(e) => setP({ ...p, a: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Station
          <select className="input h-11 w-40" value={station} onChange={(e) => setStation(e.target.value as "TUTTE" | Station)}>
            <option value="TUTTE">Tutte</option>
            {STATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <div className="text-xs text-ink-muted">Conto una rotta se ha più di 10 pacchi, una trasferta se ci sono più di 4 ore.</div>
        <button type="button" className="btn-primary ml-auto h-11" onClick={esegui} disabled={lavoro}>{lavoro ? "Controllo in corso…" : "Fai il controllo"}</button> <Aiuto k="presenze.settimanale.esegui" />
        {stato && <p className="w-full text-sm text-ink-muted">{stato}</p>}
      </section>
      {giro && !lavoro && <MalattieMese mese={giro.mese} quando={giro.n} />}

      {errori.length > 0 && (
        <ul className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">
          {errori.map((e, i) => <li key={i}>• <ConCollegamento testo={e} /></li>)}
        </ul>
      )}

      {esiti.length > 0 && (
        <>
          {/* blocco alert sempre visibile */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button type="button" onClick={() => setVistaDom(vistaDom === "consec" ? "" : "consec")} className={`card p-4 text-left ${nConsec > 0 ? "border-danger bg-danger-soft" : ""}`}>
              <div className="text-sm font-medium text-ink-muted">Autisti con più di 6 giorni di fila nel mese<Guida cosa="Quanti hanno lavorato 7 o più giorni di fila." da="I tracking caricati in Archivio file." come="Conto i giorni di fila con ore di lavoro, su tutto il mese e non solo nel periodo scelto." perche="Più di 6 giorni di fila non si può: va sistemato subito con la station." /></div>
              <div className={`text-3xl font-bold ${nConsec > 0 ? "text-danger" : ""}`}>{nConsec}</div>
              <div className="text-xs text-brand">{nConsec ? "Vedi chi ↓" : "✓ Nessuno, nei file che ho letto."}</div>
            </button>
            <button type="button" onClick={() => setVistaDom(vistaDom === "6dom" ? "" : "6dom")} className="card p-4 text-left">
              <div className="text-sm font-medium text-ink-muted">Cinque giorni più la domenica<Guida cosa="Quante volte, nel periodo scelto, un autista ha lavorato la domenica come sesto giorno." da="I tracking caricati in Archivio file." come="Guardo i 7 giorni che finiscono con quella domenica: conta se i giorni lavorati sono 6, domenica compresa." perche="È in regola (6 giorni su 7), ma è il limite." /></div>
              <div className="text-3xl font-bold">{nSeiDom}</div>
              <div className="text-xs text-brand">{nSeiDom ? "Vedi chi ↓" : "✓ Nessuno, nei file che ho letto."}</div>
            </button>
            <button type="button" onClick={() => setFiltroEsito(filtroEsito === "ORE" ? "ALERT" : "ORE")} className={`card p-4 text-left ${nOre > 0 ? "border-danger bg-danger-soft" : ""}`}>
              <div className="text-sm font-medium text-ink-muted">ORE: giornate oltre 10 h o numeri impossibili<Guida cosa="Quante giornate hanno più di 10 ore lavorate, o più di 24 scritte in una cella." da="I tracking caricati in Archivio file." perche="Di solito sono errori di scrittura nel tracking: li corregge la station." /></div>
              <div className={`text-3xl font-bold ${nOre > 0 ? "text-danger" : ""}`}>{nOre}</div>
              <div className="text-xs text-brand">{nOre ? "Vedi quali ↓" : "✓ Nessuna, nei file che ho letto."}</div>
            </button>
          </section>

          <section className="card overflow-x-auto p-4 md:p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-[19px] font-semibold">Riepilogo per station<Guida cosa="Quanti casi ha trovato il controllo in ogni station. +1 = trasferta senza rotta; −1 = rotta senza ore; H = ore nel tracking senza rotta; A = su Amazon ma non nei tracking." da="I tracking in Archivio file e i pacchi di Amazon." perche="Per vedere quale station ha più giorni che non tornano." /></h2>
              <button type="button" className="btn-secondary h-10" onClick={excel}>Scarica in Excel</button> <Aiuto k="presenze.settimanale.excel" />
            </div>
            <table className="table-base text-sm">
              <thead><tr><th>Station</th><th>Autisti</th><th>Trasferte</th><th>Rotte Amazon</th><th>+1</th><th>−1</th><th>H</th><th>A</th><th>ORE</th><th>€ +1</th><th>Giorni senza pacchi</th></tr></thead>
              <tbody>
                {riep.map((r) => (
                  <tr key={r.station}>
                    <td className="font-mono font-semibold">{r.station}</td><td>{r.driver}</td><td>{r.trasferte}</td><td>{r.rotte}</td>
                    <td className={r.piu1 ? "font-bold text-danger" : ""}>{r.piu1}</td><td className={r.meno1 ? "font-bold text-warn" : ""}>{r.meno1}</td>
                    <td className={r.h ? "font-bold text-info" : ""}>{r.h}</td><td className={r.a ? "font-bold text-[#5b2a86]" : ""}>{r.a}</td>
                    <td className={r.ore ? "font-bold text-danger" : ""}>{r.ore}</td>
                    <td>{(r.eurPiu1).toLocaleString("it-IT", { style: "currency", currency: "EUR", useGrouping: "always" })}</td><td>{r.giorniSenzaCsv || "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="font-semibold"><td>Totale</td>{(["driver", "trasferte", "rotte", "piu1", "meno1", "h", "a", "ore"] as const).map((k) => <td key={k}>{sommaDi(riep, (r) => r[k])}</td>)}<td>{sommaDi(riep, (r) => r.eurPiu1).toLocaleString("it-IT", { style: "currency", currency: "EUR", useGrouping: "always" })}</td><td></td></tr></tfoot>
            </table>
          </section>

          <section className="card p-4 md:p-5">
            <div className="mb-3 flex flex-wrap items-end gap-3">
              <h2 className="mr-auto text-[19px] font-semibold">Autisti ({visibili.length})<Guida cosa="Una riga per autista, con l'esito di ogni giorno del periodo. I segni sono spiegati sotto la tabella." da="I tracking in Archivio file contro i pacchi di Amazon." perche="Per guardare i giorni di un autista uno per uno. Cosa chiedere alla station lo dice la Verifica." /></h2>
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Station
                <select className="input h-10 w-32" value={filtroSt} onChange={(e) => setFiltroSt(e.target.value)}>
                  <option value="TUTTE">Tutte</option>
                  {esiti.map((e) => <option key={e.station}>{e.station}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Esito
                <select className="input h-10 w-44" value={filtroEsito} onChange={(e) => setFiltroEsito(e.target.value)}>
                  <option value="ALERT">Solo da guardare</option><option value="+1">+1</option><option value="-1">−1</option><option value="H">H</option><option value="A">A</option><option value="ORE">ORE</option><option value="TUTTI">Tutti</option>
                </select>
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="text-left text-xs uppercase text-ink-muted">
                    <th className="sticky left-0 z-[1] bg-surface-raised px-2 py-2">Autista</th><th className="px-2">Station</th><th className="px-2">Tipo</th><th className="px-2">Codice</th><th className="px-2">Contratto</th>
                    <th className="px-1">gg</th><th className="px-1">Trasf.</th><th className="px-1">Rotte</th><th className="px-1">+1</th><th className="px-1">−1</th><th className="px-1">H</th><th className="px-1">A</th><th className="px-1">ORE</th>
                    <th className="px-2">Giorni da guardare</th>
                    {giorni.map((d) => <th key={d} className="w-7 px-0 text-center font-semibold">{Number(d.slice(8))}<br />{GG[weekday(d)].slice(0, 1)}</th>)}
                    <th className="min-w-[280px] px-2">Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {visibili.map((r, i) => (
                    <tr key={i} className="border-t border-[#eef1f4] hover:bg-[#f6f9fc]">
                      <td className="sticky left-0 z-[1] whitespace-nowrap bg-surface-raised px-2 py-1.5 font-semibold">{r.driver}</td>
                      <td className="px-2 font-mono">{r.station}</td><td className="px-2">{r.tipo}</td><td className="px-2 font-mono text-xs">{r.driverId || <span className="text-warn">manca</span>}</td><td className="whitespace-nowrap px-2">{r.contratto}</td>
                      <td className="px-1 text-center">{r.giorniLavorati}</td><td className="px-1 text-center">{r.trasferte}</td><td className="px-1 text-center">{r.rotte}</td>
                      <td className="px-1 text-center">{r.piu1 || ""}</td><td className="px-1 text-center">{r.meno1 || ""}</td><td className="px-1 text-center">{r.h || ""}</td><td className="px-1 text-center">{r.a || ""}</td><td className="px-1 text-center">{r.ore || ""}</td>
                      <td className="whitespace-nowrap px-2 font-semibold">{r.daVerificare}</td>
                      {giorni.map((d) => {
                        const s = (r.simboli[d] ?? "") as Categoria;
                        return <td key={d} className={`px-0 text-center ${SIMBOLO_CLASS[s]}`}>{s}</td>;
                      })}
                      <td className="px-2 text-ink-muted">{r.nota}</td>
                    </tr>
                  ))}
                </tbody>
                {visibili.length > 0 && <tfoot><tr className="border-t border-[#eef1f4] font-semibold">
                  <td className="sticky left-0 z-[1] bg-surface-raised px-2 py-1.5">Totale</td><td></td><td></td><td></td><td className="whitespace-nowrap px-2">{quante(visibili.length, "autista", "autisti")}</td>
                  {(["giorniLavorati", "trasferte", "rotte", "piu1", "meno1", "h", "a", "ore"] as const).map((k) => <td key={k} className="px-1 text-center">{sommaDi(visibili, (r) => r[k])}</td>)}
                  <td></td>{giorni.map((d) => <td key={d}></td>)}<td></td></tr></tfoot>}
              </table>
            </div>
            {visibili.length === 0 && <p className="mt-2 text-sm text-ink-muted">Niente con questi filtri. <button type="button" className="font-semibold text-brand underline" onClick={() => { setFiltroSt("TUTTE"); setFiltroEsito("TUTTI"); }}>Togli i filtri</button></p>}
            <p className="mt-2 text-xs text-ink-muted">+1 = trasferta senza rotta Amazon · −1 = rotta Amazon senza ore nel tracking · H = ore nel tracking, ma né rotta né trasferta · A = su Amazon ma in nessun tracking · ORE = oltre 10 ore, o più di 24 in una cella · ok = tornano · ? = mancano i pacchi di quel giorno</p>
          </section>

          <section className="card overflow-x-auto p-4 md:p-5">
            <h2 className="mb-1 text-[19px] font-semibold">Domeniche e giorni consecutivi<Guida cosa="Chi ha lavorato cinque giorni più la domenica nel periodo, o 7 o più giorni di fila nel mese." da="I tracking caricati in Archivio file." come="«Giorni di fila» è la serie più lunga del mese, con inizio e fine." perche="Sono i nomi dietro ai riquadri in alto: toccandoli scegli quali vedere." /></h2>
            <p className="mb-3 text-sm text-ink-muted">{vistaDom === "consec" ? "Chi ha più di 6 giorni di fila nel mese." : vistaDom === "6dom" ? "Chi ha lavorato 6 giorni nella settimana, domenica compresa." : "Chi ha più di 6 giorni di fila, o cinque giorni più la domenica."}</p>
            {domVisibili.length === 0 ? (
              <p className="text-sm text-ink-muted">✓ Nessuno, nei file che ho letto.</p>
            ) : (
              <table className="table-base text-sm">
                <thead><tr><th>Station</th><th>Tipo</th><th>Lavoratore</th><th>Giorni lavorati nel periodo</th><th>Domeniche</th><th>Giorni di fila nel mese</th><th>Dal–al</th><th>Più di 6</th></tr></thead>
                <tbody>
                  {domVisibili.map((d, i) => (
                    <tr key={i}>
                      <td className="font-mono">{d.station}</td><td>{d.tipo}</td><td className="font-semibold">{d.lavoratore}</td><td>{d.giorniLavorati}</td>
                      <td>{d.seiPiuDom.map(ddmm).join(", ")}</td><td>{d.maxConsecutivi}</td><td>{d.consecDal ? `${ddmm(d.consecDal)}–${ddmm(d.consecAl)}` : ""}</td>
                      <td>{d.oltre6 ? <span className="badge-danger">sì</span> : "no"}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{quante(domVisibili.length, "persona", "persone")}</td><td>{sommaDi(domVisibili, (d) => d.giorniLavorati)}</td><td>{quante(sommaDi(domVisibili, (d) => d.seiPiuDom.length), "caso", "casi")}</td><td></td><td></td><td>{domVisibili.filter((d) => d.oltre6).length} sì</td></tr></tfoot>
              </table>
            )}
          </section>
        </>
      )}

      {canRun && mogIn && !lavoro && <BloccoMog mese={mogIn.mese} finoA={mogIn.finoA} tracking={mogIn.tracking} modo="settimanale" canSave={canRun} />}

      {!runs ? <p className="text-sm text-warn">Non riesco a leggere i controlli salvati prima: ricarica la pagina.</p> : runs.length > 0 && (
        <Esplodi id="controlli-salvati" titolo="Controlli settimanali salvati prima" riassunto={`${quante(runs.length, "controllo", "controlli")}, solo da consultare. Le risposte nuove si segnano nella Verifica.`}>
          <div className="mb-2 text-sm text-ink-muted">Fino al 24/12/2026 le risposte delle station si potevano segnare anche qui.<Guida cosa="Gli ultimi 20 controlli settimanali salvati." da="Questa pagina, quando i controlli si potevano salvare." come="«Rimaste aperte» = righe mai segnate Chiuso o Giustificato." perche="Per rileggere un controllo di allora." /></div>
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Periodo</th><th>Station</th><th>Righe</th><th>Rimaste aperte</th><th>Fatto da</th><th>Il</th><th></th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>{ddmm(r.da)}–{ddmm(r.a)}/{r.a.slice(0, 4)}</td><td>{r.station ?? "Tutte"}</td><td>{r.nAlert}</td><td>{r.aperti}</td><td>{r.eseguitoDa}</td>
                  <td>{fmtDateTime(r.eseguitoIl)}</td>
                  <td><Link className="font-semibold text-brand hover:underline" href={`/presenze/esecuzioni/${r.id}`}>Apri</Link></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{sommaDi(runs, (r) => r.nAlert)}</td><td>{sommaDi(runs, (r) => r.aperti)}</td><td>{quante(runs.length, "controllo", "controlli")}</td><td></td><td></td></tr></tfoot>
          </table></div>
        </Esplodi>
      )}
    </div>
  );
}
