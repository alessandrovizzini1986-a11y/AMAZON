"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { Guida } from "@/components/Guida";
import { avvisa } from "@/lib/avvisi";
import { erroreSalvando } from "@/lib/erroreClient";
import { fogliDiFile } from "@/lib/telepass/ztl";
import { cessato, dataDalNome, inScadenzaNelMese, leggiQueryStd, NOME_STATION_STD, riepilogoStd, tariffeMedie, type ContrattoStd } from "@/domain/personale/std";
import { quante, sommaDi } from "@/domain/righeTotale";
import { caricaQueryStd } from "./actions";
import { spacchetta, type Pacco } from "./pacco";
import { ConfrontoPrima } from "@/components/ConfrontoPrima";
import { NonAncoraSalvato, useDaConfermare, useInVista } from "@/components/InVista";

type Filtro = "SCADONO" | "ATTIVI" | "CESSATI" | "TUTTI";
const it = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");
const fine = (d: string | null) => (d && d >= "2070" ? "indeterminato" : it(d));
const eur = (x: number | null) => (x === null ? "" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }));
const nomeSt = (s: string | null) => (s ? NOME_STATION_STD[s] ?? s : "?");
const th = "px-2 py-1.5 text-left text-xs font-semibold text-slate-600 border-b border-slate-300 whitespace-nowrap";
const thn = th + " text-right";
const td = "px-2 py-1.5 border-b border-slate-100 whitespace-nowrap";
const tdn = td + " text-right tabular-nums";

/** Somministrati dal file mensile dell'agenzia ("Query STD-SL al <data>"): chi è attivo, chi è uscito, chi scade questo mese. */
export function Somministrati({ dati, oggi, gls }: { dati: { versione: string; contratti: Pacco<ContrattoStd> } | null; oggi: string; gls: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState("");
  // ?ds= (dal Cruscotto): l'elenco parte già sulla station, con tutti i contratti attivi
  const dsUrl = (useSearchParams().get("ds") ?? "").toUpperCase();
  const [filtro, setFiltro] = useState<Filtro>(dsUrl ? "ATTIVI" : "SCADONO");
  const [station, setStation] = useState(dsUrl || "TUTTE");
  // i contratti arrivano impacchettati (vedi pacco.ts) e già del solo cliente aperto
  const cs = useMemo(() => (dati ? spacchetta(dati.contratti) : []).filter((c) => c.cliente === (gls ? "GLS" : "AMAZON")), [dati, gls]);
  const al = dati?.versione ?? oggi;
  const riep = useMemo(() => riepilogoStd(cs, al, oggi), [cs, al, oggi]);
  const scad = useMemo(() => new Set(inScadenzaNelMese(cs, oggi)), [cs, oggi]);
  const medie = useMemo(() => tariffeMedie(cs, al).find((x) => x.cliente === (gls ? "GLS" : "AMAZON")), [cs, al, gls]);
  const vecchio = dati && dati.versione.slice(0, 7) < new Date(Date.UTC(Number(oggi.slice(0, 4)), Number(oggi.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);

  const lista = cs
    .filter((c) => station === "TUTTE" || c.station === station)
    .filter((c) => filtro === "TUTTI" || (filtro === "SCADONO" ? scad.has(c) : filtro === "CESSATI" ? cessato(c, al) : !cessato(c, al)))
    .sort((a, b) => (filtro === "SCADONO" ? (a.dataRealeFine ?? "").localeCompare(b.dataRealeFine ?? "") : 0) || `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`));
  // i numeri del testo filtrano l'elenco dei contratti qui sotto (tutte le station) e ci portano; passandoci sopra mostrano i primi
  const apriElenco = (f: Filtro) => { setFiltro(f); setStation("TUTTE"); setTimeout(() => document.getElementById("std-elenco")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30); };
  const diFiltro = (f: Filtro) => cs.filter((c) => (f === "SCADONO" ? scad.has(c) : f === "CESSATI" ? cessato(c, al) : !cessato(c, al)));
  const Conta = ({ n, f, testo }: { n: number; f: Filtro; testo: string }) => {
    const xs = diFiltro(f).sort((a, b) => (f === "SCADONO" ? (a.dataRealeFine ?? "").localeCompare(b.dataRealeFine ?? "") : 0) || `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`));
    const prime = n <= 15 ? xs.slice(0, 12) : [];
    return (
      <span className="group relative inline-block">
        <button type="button" onClick={() => apriElenco(f)} className="text-brand underline" aria-label={`${n} ${testo}: apri l'elenco`}>{n} {testo}</button>
        {prime.length > 0 && (
          <span role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm font-normal shadow-lg group-focus-within:block group-hover:block">
            {prime.map((c) => <span key={`${c.matricola}|${c.contratto}`} className="flex justify-between gap-4"><span className="truncate">{c.cognome} {c.nome} ({c.station === "PIU_STATION" ? c.stationFile : nomeSt(c.station)})</span><span className="whitespace-nowrap font-mono">{f === "CESSATI" ? `finito ${it(c.dataRealeFine)}` : `fine ${fine(c.dataRealeFine)}`}</span></span>)}
            {xs.length > prime.length && <span className="mt-1 block text-xs text-ink-muted">e altri {xs.length - prime.length}: tocca il numero per vederli tutti</span>}
          </span>
        )}
      </span>
    );
  };
  const tot = riep.reduce((s, r) => ({ attivi: s.attivi + r.attivi, cessati: s.cessati + r.cessati, scadono: s.scadono + r.scadono }), { attivi: 0, cessati: 0, scadono: 0 });

  // anteprima: il file letto, non ancora salvato, con il confronto con il file di prima (prompt «sito intelligente», fase 5)
  const [attesa, setAttesa] = useState<{ nomeFile: string; versione: string; daNome: boolean; righe: ContrattoStd[]; scartate: number } | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa);
  const esito = useInVista<HTMLParagraphElement>(!!msg);
  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(""); setAttesa(null);
    try {
      const fogli = await fogliDiFile(f);
      const letti = fogli.map((x) => ({ foglio: x.name, ...leggiQueryStd(x.rows) })).sort((a, b) => b.righe.length - a.righe.length)[0];
      if (!letti?.righe.length) { setMsg(`${f.name}: ${letti?.mancano.length ? `non sembra la Query STD-SL dell'agenzia, non trovo le colonne ${letti.mancano.join(", ")}` : "non trovo nessun somministrato nostro, né Amazon (CDC 5569) né GLS Bologna (CDC 5565)"}. Serve il file dell'agenzia di questo mese.`); return; }
      setAttesa({ nomeFile: f.name, versione: dataDalNome(f.name) ?? oggi, daNome: !!dataDalNome(f.name), righe: letti.righe, scartate: letti.scartate });
    } catch { setMsg(`Non riesco a leggere ${f.name}. Serve il file Excel dell'agenzia, «Query STD-SL al …».`); } finally { setLavoro(false); }
  };
  const salva = async () => {
    if (!attesa) return;
    setLavoro(true);
    try {
      const r = await caricaQueryStd({ nomeFile: attesa.nomeFile, versione: attesa.versione, righe: attesa.righe });
      avvisa(`Salvato ✓ ${r.contratti} contratti`, { tipo: "ok" });
      setMsg(`${attesa.nomeFile}: dati al ${it(attesa.versione)}${attesa.daNome ? "" : " (nel nome del file non c'è la data: uso oggi)"}. Salvati ${r.contratti} contratti di Amazon e GLS Bologna; ${attesa.scartate} righe di altri clienti lasciate fuori.`);
      setAttesa(null);
      router.refresh();
    } catch (x) { setMsg(erroreSalvando(x)); } finally { setLavoro(false); }
  };
  const nuovi = useMemo(() => (attesa ? attesa.righe.filter((c) => c.cliente === (gls ? "GLS" : "AMAZON")) : []), [attesa, gls]);
  const confronto = useMemo(() => {
    if (!attesa) return null;
    const dopo = riepilogoStd(nuovi, attesa.versione, oggi);
    const stazioni = [...new Set([...riep.map((r) => r.station), ...dopo.map((r) => r.station)])];
    const attivi = (cs2: ContrattoStd[], al2: string) => new Set(cs2.filter((c) => !cessato(c, al2)).map((c) => c.matricola));
    const pr = attivi(cs, al), ad = attivi(nuovi, attesa.versione);
    return {
      righe: stazioni.map((st) => ({ voce: nomeSt(st), prima: riep.find((r) => r.station === st)?.attivi ?? null, adesso: dopo.find((r) => r.station === st)?.attivi ?? null })),
      entrati: [...ad].filter((m) => !pr.has(m)).length, usciti: [...pr].filter((m) => !ad.has(m)).length,
    };
  }, [attesa, nuovi, riep, cs, al, oggi]);

  return (
    <section id="std" className="card flex flex-col gap-3 p-4 md:p-5" aria-labelledby="std-titolo">
      <div>
        <h2 id="std-titolo" className="text-[17px] font-semibold">Somministrati{gls ? " · GLS Bologna" : ""}<Guida {...{ cosa: "I somministrati dell'agenzia: quanti sono attivi, usciti o in scadenza per station e, sotto, i contratti uno per uno.", da: "Il file dell'agenzia \"Query STD-SL\" che carichi qui ogni mese.", come: "Scadono questo mese = contratti non chiusi con la fine nel mese in corso. Usciti = contratti finiti alla data del file. Il costo orario medio è quello della fattura dell'agenzia (ADIT) e pesa ogni contratto per le sue ore settimanali. Tocca un numero del testo per vedere solo quei contratti.", perche: "Per decidere in tempo i rinnovi e tenere d'occhio il costo orario." }} /></h2>
        <p className="text-sm text-ink-muted">
          {dati ? <>Dal file dell&apos;agenzia al <b>{it(dati.versione)}</b>: <Conta n={tot.attivi} f="ATTIVI" testo="attivi" />, <Conta n={tot.cessati} f="CESSATI" testo="usciti" />, <b><Conta n={tot.scadono} f="SCADONO" testo="scadono questo mese" /></b>.</> : "Manca il file mensile dell'agenzia (Query STD-SL): caricalo qui sotto."}
          {medie?.costo ? <> Costano in media {eur(medie.costo)} € l&apos;ora.</> : null}
        </p>
        {vecchio && <p className="mt-1 text-sm text-warn">Il file ha più di un mese: chiedi all&apos;agenzia quello nuovo e caricalo <a className="underline" href="#std-carica">qui in fondo</a>.</p>}
      </div>
      {riep.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Station</th><th className={thn}>Attivi</th><th className={thn}>Tempo pieno</th><th className={thn}>Indeterminato</th><th className={thn}>Prorogati</th><th className={thn}>Scadono questo mese</th><th className={thn}>Usciti</th></tr></thead>
            <tbody>{riep.map((r) => (
              <tr key={r.station} className={`cursor-pointer hover:bg-slate-50 ${station === r.station ? "bg-slate-100" : ""}`} onClick={() => setStation(station === r.station ? "TUTTE" : r.station)}>
                <td className={td + " font-medium"}>{nomeSt(r.station)}</td><td className={tdn}>{r.attivi}</td><td className={tdn}>{r.tempoPieno || ""}</td><td className={tdn}>{r.indeterminato || ""}</td><td className={tdn}>{r.prorogati || ""}</td><td className={tdn + (r.scadono ? " font-semibold" : "")}>{r.scadono || ""}</td><td className={tdn}>{r.cessati || ""}</td>
              </tr>
            ))}</tbody>
            {riep.length > 1 && <tfoot><tr className="font-semibold"><td className={td}>Totale</td><td className={tdn}>{tot.attivi}</td><td className={tdn}>{sommaDi(riep, (r) => r.tempoPieno)}</td><td className={tdn}>{sommaDi(riep, (r) => r.indeterminato)}</td><td className={tdn}>{sommaDi(riep, (r) => r.prorogati)}</td><td className={tdn}>{tot.scadono}</td><td className={tdn}>{tot.cessati}</td></tr></tfoot>}
          </table>
        </div>
      )}
      {cs.length > 0 && (
        <>
          <div id="std-elenco" className="flex scroll-mt-4 flex-wrap items-center gap-2 text-sm">
            {([["SCADONO", "Scadono questo mese"], ["ATTIVI", "Attivi"], ["CESSATI", "Usciti"], ["TUTTI", "Tutti"]] as [Filtro, string][]).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filtro === k} className={`inline-flex min-h-9 items-center rounded-full border px-3 font-semibold ${filtro === k ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`} onClick={() => setFiltro(k)}>{l}</button>
            ))}
            {!gls && (
              <select className="input w-auto" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station">
                <option value="TUTTE">Tutte le station</option>
                {riep.map((r) => <option key={r.station} value={r.station}>{nomeSt(r.station)}</option>)}
              </select>
            )}
            <span className="text-ink-muted">{quante(lista.length, "contratto", "contratti")}</span>
          </div>
          {lista.length === 0 ? <p className="text-sm text-ink-muted">Niente con questi filtri.{station !== "TUTTE" || filtro !== "TUTTI" ? <> <button type="button" className="text-brand underline" onClick={() => { setFiltro("TUTTI"); setStation("TUTTE"); }}>Togli i filtri</button></> : null}</p> : (
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white"><tr><th className={th}>Persona</th><th className={th}>Station</th><th className={th}>Mansione</th><th className={thn}>Orario</th><th className={th}>Inizio</th><th className={th}>Prima fine</th><th className={thn}>Proroghe</th><th className={th}>Fine</th><th className={th}>Stato</th><th className={thn} title="Costo orario: quello che l'agenzia fattura per un'ora ordinaria">Costo €/h</th></tr></thead>
                <tbody>{lista.map((c) => {
                  const uscito = cessato(c, al), s = scad.has(c);
                  return (
                    <tr key={`${c.matricola}|${c.contratto}`}>
                      <td className={td + " font-medium"}>{c.cognome} {c.nome}</td>
                      <td className={td}>{c.station === "PIU_STATION" ? c.stationFile : nomeSt(c.station)}</td>
                      <td className={td}>{c.mansione}{c.livello ? ` · ${c.livello.replace(/[.-]+$/, "")}` : ""}</td>
                      <td className={tdn}>{c.ftPt === "FT" ? "pieno" : c.pctPt ? `${Math.round(c.pctPt)}%` : c.ftPt ?? ""}{c.oreSettimana ? ` · ${c.oreSettimana.toLocaleString("it-IT", { useGrouping: "always" })} h/sett` : ""}</td>
                      <td className={td}>{it(c.dataInizio)}</td>
                      <td className={td}>{fine(c.primaFine)}</td>
                      <td className={tdn}>{c.numProroghe || ""}</td>
                      <td className={td + (s ? " font-semibold" : "")}>{fine(c.dataRealeFine)}</td>
                      <td className={td + (uscito ? " text-ink-muted" : s ? " text-warn" : "")}>{uscito ? c.motivoCessazione ?? "finito" : s ? (c.dataRealeFine! < oggi ? "scaduto: è stato rinnovato?" : "da rinnovare?") : /indeterminato/i.test(c.tipoContratto ?? "") ? "indeterminato con l'agenzia" : "attivo"}</td>
                      <td className={tdn}>{eur(c.costoOrario)}</td>
                    </tr>
                  );
                })}</tbody>
                <tfoot><tr className="font-semibold"><td className={td}>Totale</td><td className={td}></td><td className={td}>{quante(lista.length, "contratto", "contratti")}</td><td className={tdn}></td><td className={td}></td><td className={td}></td><td className={tdn}></td><td className={td}></td><td className={td}></td><td className={tdn}></td></tr></tfoot>
              </table>
            </div>
          )}
        </>
      )}
      {/* in fondo, in una riga: la pagina si apre per leggere, il file arriva una volta al mese (l'anteprima e l'esito vengono in vista da soli) */}
      <div id="std-carica" className="flex scroll-mt-28 flex-col gap-3">
        <Dropzone compatta riservato condividi={false} titolo="Trascina qui la Query STD-SL dell'agenzia" tipi={["std"]} accept=".xlsx" lavoro={lavoro} onFiles={carica}
          testo={<>Il file &quot;Query STD-SL al …&quot; di ogni mese. Il sito tiene solo Amazon e GLS Bologna, senza codici fiscali né indirizzi.</>} />
        {msg && <p ref={esito} tabIndex={-1} role="status" className="scroll-mt-24 text-sm font-medium outline-none">{msg}</p>}
        {attesa && confronto && (
          <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2 rounded-control border-2 border-warn bg-surface p-3 outline-none">
            <NonAncoraSalvato bottone="Conferma e salva" />
            <p className="text-sm"><b>{attesa.nomeFile}</b>: dati al {it(attesa.versione)}{attesa.daNome ? "" : " (nel nome non c'è la data: uso oggi)"}, {attesa.righe.length} contratti di Amazon e GLS Bologna. {attesa.scartate} righe di altri clienti restano fuori.</p>
            <ConfrontoPrima titolo={`Somministrati attivi per station${gls ? " (GLS)" : ""}: prima e adesso`} prima={dati ? `il file al ${it(dati.versione)}` : "prima (nessun file)"} adesso={`il file al ${it(attesa.versione)}`} righe={confronto.righe}
              nota={`Rispetto al file di prima: ${confronto.entrati} persone in più e ${confronto.usciti} che non ci sono più.`} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={lavoro} onClick={() => void salva()}>{lavoro ? "Salvo i contratti…" : "Conferma e salva"}</button>
              <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
