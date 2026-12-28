"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useAvvisoUscita } from "@/components/Percorso";
import { RegoleCitate } from "@/components/gls/RegoleCitate";
import { REGOLE_DEL_GRUPPO, REGOLE_DELLA_FAMIGLIA, regoleDellaCausale } from "@/content/regoleGls";
import { erroreSalvando } from "@/lib/erroreClient";
import type { FamigliaPenale } from "@/domain/gls/penali";
import { CAUSE, GRUPPI_MATTINA, cosaManca, giornoScritto, messaggioSede, nomeMotivo, perPosto, primaCosa, spuntato, stampaDi, vuoleTicket, type ConDeposito, type Giornata, type Gruppi, type Palmare, type RigaAperta, type Situazione, type Voce } from "@/domain/gls/mattina";
import { chiudiGiornata, leggiGiornata, riapriGiornata, rileggiStampe, salvaPerche, segnaFatto } from "./actions";
import { corta, diversi, frasePenali, num, pct, rigaGruppo, rispostaMattina, tesseraGiorno, tesseraMese, type Tessera } from "./sintesi";

type MotivoDelGiorno = { id: string; nome: string; quanti: number; daGuardare: boolean; solito: number | null };
export type Props = {
  s: Situazione; g: Giornata; righe: Gruppi; risolte: number; quasi: number | null; recente: boolean; fermeDel: string | null; nonCe: string[]; nonPrevisti: string[]; fermo: boolean;
  mese: { mese: string; nome: string; affidate: number; consegnate: number; conDeposito: ConDeposito | null; senzaMandato: number }; delGiorno: ConDeposito | null; motivi: MotivoDelGiorno[] | null; voci: Voce[]; palmari: Palmare[] | null; previsti: number | null;
  penali: { daContestare: number; entro: string | null; senzaProva: number; daArrivare: number | null; alGiorno: number | null; ultimo: { nome: string; quante: number; euro: number; per: { id: FamigliaPenale; nome: string; quante: number; euro: number; causali: string[] }[] } | null } | null;
};
/** Le azioni della pagina. La prova guidata (Aiuto → Corsi) usa la stessa pagina con azioni sue, che non arrivano al sito. */
const VERE = { chiudiGiornata, leggiGiornata, riapriGiornata, rileggiStampe, salvaPerche, segnaFatto };
export type Azioni = typeof VERE;
export type InProva = { azioni: Azioni; /** al posto del collegamento per caricare i file */ carica: () => void };
const campo = "mt-1 w-full rounded-control border border-line bg-surface-raised px-2.5 py-2 text-[15px]";
const primario = "min-h-[44px] rounded-control bg-brand px-4 text-[14.5px] font-semibold text-white disabled:opacity-50";
const TESTI = ["nota", "azione", "ticket", "risposta"] as const;
type Testi = Record<(typeof TESTI)[number], string>;
const testiDi = (g: Giornata): Testi => ({ nota: g.nota, azione: g.azione, ticket: g.ticket, risposta: g.risposta });

function Passo({ n, titolo, fatto, id, children }: { n: number; titolo: string; fatto: boolean; id: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="card scroll-mt-28 p-4 md:p-5">
      <h2 id={`${id}-t`} className="flex items-center gap-2.5 text-[18px] font-semibold">
        <span aria-hidden className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${fatto ? "bg-ok-soft text-ok" : "bg-brand text-white"}`}>{fatto ? "✓" : n}</span>
        {titolo}<span className="sr-only">{fatto ? " (fatto)" : " (da fare)"}</span>
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Mattina({ prova, ...p }: Props & { prova?: InProva }) {
  const { chiudiGiornata, leggiGiornata, riapriGiornata, rileggiStampe, salvaPerche, segnaFatto } = prova?.azioni ?? VERE;
  const router = useRouter(), [g, setG] = useState(p.g), [aspetta, parti] = useTransition(), [errore, setErrore] = useState<{ dove: string; testo: string } | null>(null);
  const [testi, setTesti] = useState(testiDi(p.g)), [tempo, setTempo] = useState(p.g.tempo === null ? "" : String(p.g.tempo));
  const cambiati = TESTI.filter((k) => testi[k].trim() !== g[k]), tempoCambiato = tempo.trim() !== (g.tempo === null ? "" : String(g.tempo)), chiusa = !!g.chiusaIl, sporchi = !chiusa && (cambiati.length > 0 || tempoCambiato);
  useAvvisoUscita(sporchi);
  const manca = cosaManca(p.s, g), del = (n: number) => manca.filter((m) => m.passo === n), nTempo = /^\d{1,3}$/.test(tempo.trim()) ? Number(tempo) : null;
  const { affidate, consegnate } = p.s, resa = affidate ? (consegnate ?? 0) / affidate : null;
  const r = rispostaMattina({ data: g.data, chiusa, fermo: p.fermo, manca, senzaMandato: p.s.senzaMandato, affidate, consegnate, conDeposito: p.delGiorno }), prima = primaCosa(manca, g), pen = p.penali && frasePenali(p.penali);
  // la risposta porta la giornata com'è adesso sul sito: un testo che qui nessuno ha toccato segue quello nuovo, uno scritto a metà resta
  const vista = useRef(p.g), accogli = (n: Giornata) => { const g = vista.current; vista.current = n; const t = testiDi(n); setTesti((x) => Object.fromEntries(TESTI.map((k) => [k, x[k].trim() === g[k] || x[k].trim() === n[k] ? t[k] : x[k]])) as Testi); setTempo((x) => (x.trim() === (g.tempo === null ? "" : String(g.tempo)) ? (n.tempo === null ? "" : String(n.tempo)) : x)); setG(n); };
  const fai = (dove: string, cosa: () => Promise<{ ok: true; g: Giornata } | { ok: false; errore: string; rileggi?: true }>, rileggi = false) => parti(async () => {
    try { const x = await cosa(); if (x.ok) { accogli(x.g); setErrore(null); if (rileggi) router.refresh(); } else { setErrore({ dove, testo: x.errore }); if ("rileggi" in x && x.rileggi) router.refresh(); } }
    catch (e) { setErrore({ dove, testo: erroreSalvando(e) }); }
  });
  // chi torna qui con «Indietro» rivede la pagina com'era: si rilegge la giornata, e quella che arriva da una rilettura vale
  useEffect(() => { let vivo = true; leggiGiornata(p.g.data).then((x) => { if (vivo && x.ok) accogli(x.g); }).catch(() => null); return () => { vivo = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (p.g !== vista.current) accogli(p.g); }, [p.g]); // eslint-disable-line react-hooks/exhaustive-deps
  const Errore = ({ dove }: { dove: string }) => (errore?.dove === dove ? <p role="alert" className="mt-2 text-[14px] font-semibold text-danger">{errore.testo}</p> : null);
  // si manda solo quello che è cambiato qui: un altro schermo aperto sullo stesso giorno può aver scritto il resto
  const salva = (dove: string, quali: readonly (keyof Testi)[], altro: { tempo?: number } = {}) => fai(dove, () => salvaPerche(g.data, { ...Object.fromEntries(quali.filter((k) => cambiati.includes(k)).map((k) => [k, testi[k]])), ...altro }));
  const f = diversi(p.voci), nostri = (p.motivi ?? []).filter((m) => m.daGuardare), loro = (p.motivi ?? []).filter((m) => !m.daGuardare), somma = (xs: MotivoDelGiorno[]) => xs.reduce((a, m) => a + m.quanti, 0);
  const nuovi = chiusa && g.foto && (g.foto.affidate !== affidate || g.foto.consegnate !== consegnate);
  if (p.fermo) return <div role="status" className="rounded-card border-l-4 border-ok bg-ok-soft px-4 py-3 text-[17px] font-semibold">{r.testo}</div>;

  return (
    <div className="flex flex-col gap-4">
      <div id="risposta" role="status" className={`scroll-mt-28 rounded-card border-l-4 px-4 py-3 ${r.tono === "ok" ? "border-ok bg-ok-soft" : "border-warn bg-warn-soft"}`}>
        <p className="text-[19px] font-semibold leading-snug">{r.testo}</p>
        {!chiusa && prima && <p className="mt-1 text-[15px]">Da fare adesso: <a href={`#${prima.a}`} className="font-semibold text-brand underline">{prima.testo}</a></p>}
        {pen && !pen.fatto && <p className="mt-1 text-[15px]"><a href="#passo-4" className="font-semibold text-danger underline">{pen.testo}</a></p>}
        {chiusa && <p className="mt-1 text-[14px] text-ink-muted">L'ha chiusa {g.chiusaDa}, il {new Date(g.chiusaIl!).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.</p>}
        {!chiusa && g.foto?.riaperta && <p className="mt-1 text-[14px] font-semibold text-warn">Era chiusa: l'ho riaperta perché è arrivata una stampa con altre righe.</p>}
        {nuovi && <p className="mt-1 text-[14px] font-semibold text-warn">Dopo la chiusura è arrivato un file nuovo: {g.foto!.affidate === null ? "allora la resa non si sapeva" : `allora erano ${num(g.foto!.consegnate ?? 0)} consegnati su ${num(g.foto!.affidate)}`}.</p>}
      </div>

      {resa !== null && (
        <section id="resa" aria-label="La resa" className="card scroll-mt-28 p-4 md:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Resa titolo="Resa di quel giorno" t={tesseraGiorno({ affidate: affidate!, consegnate: consegnate ?? 0, deposito: p.s.deposito ?? null, c: p.delGiorno })} />
            <Resa titolo="Resa dal primo del mese" t={tesseraMese({ mese: p.mese.mese, affidate: p.mese.affidate, consegnate: p.mese.consegnate, c: p.mese.conDeposito, senzaMandato: p.mese.senzaMandato })} />
          </div>
          <RegoleCitate ids={["performance", "malus", "resa"]} titolo="Cosa dicono il contratto e GLS sulla resa" />
        </section>)}

      <Passo n={1} id="passo-1" titolo="I file di quel giorno" fatto={!del(1).length}>
        {p.s.mancano.length ? <><p className="text-[15px]">Mancano: <b>{p.s.mancano.join(", ")}</b>.</p><p className="mt-1 text-[14px] text-ink-muted">Se un file non esiste, segna «Non c'è» nella pagina dei file.</p>{prova ? <button type="button" onClick={prova.carica} className="btn-secondary mt-3">Fai finta di caricarlo</button> : <Link href={`/gls/file?mese=${g.data.slice(0, 7)}#manca`} className="btn-secondary mt-3 inline-flex">Carica i file GLS <span aria-hidden>→</span></Link>}</>
          : <p className="text-[15px]">{p.nonCe.length || p.nonPrevisti.length ? "Non ne manca nessuno." : "Ci sono tutti."}{p.nonCe.length > 0 && ` Segnati «non c'è»: ${p.nonCe.join(", ")}.`}{p.nonPrevisti.length > 0 && ` Il sabato non arrivano: ${p.nonPrevisti.join(", ")}.`}</p>}
        {p.s.nonLette && <><p className="mt-2 text-[14px] font-semibold text-warn">Una stampa c'è, ma le sue righe non si vedono.</p><button type="button" disabled={aspetta} onClick={() => fai("leggi", () => rileggiStampe(g.data), true)} className="btn-secondary mt-2">{aspetta ? "Rileggo…" : "Rileggi la stampa"}</button></>}
        <Errore dove="leggi" />
      </Passo>

      <Passo n={2} id="passo-2" titolo="Senti la sede, prima che diventi una penale" fatto={!del(2).length && !del(1).length}>
        <Copia prova={!!prova} testo={messaggioSede({ giorno: g.data, gruppi: p.righe, s: p.s, g, palmari: p.palmari, quasi: p.quasi, recente: p.recente })} />
        <p className="mt-2 text-[14px] text-ink-muted">Un messaggio solo: chiede il perché e porta i numeri da chiudere.{p.penali?.alGiorno != null && ` Non tutto diventa una penale: di solito sono circa ${num(p.penali.alGiorno)} € per giorno lavorato, senza la resa mancata e l'arretrato del lunedì.`}</p>
        {p.risolte > 0 && <p className="mt-2 text-[14px] text-ok">✓ {p.risolte === 1 ? "Una è già a posto nei giorni dopo: consegnata, fatta, ripartita o con la giacenza aperta. Qui non la trovi più." : `${num(p.risolte)} sono già a posto nei giorni dopo: consegnate, fatte, ripartite o con la giacenza aperta. Qui non le trovi più.`}</p>}
        <ul className="mt-3 divide-y divide-line">{GRUPPI_MATTINA.map((x) => {
          const righe = x.id === "tempo" ? null : p.righe[x.id], ok = x.id !== "tempo" && spuntato(p.s, g, x.id), prima = g.fatti[x.id], vuoto = x.id !== "tempo" && !righe?.length;
          return (
            <li key={x.id} id={`g-${x.id}`} className="scroll-mt-28 py-3">
              <div className="flex items-baseline justify-between gap-3"><h3 className="text-[15.5px] font-semibold">{x.titolo}</h3>{x.id !== "tempo" && <span className="text-[20px] font-bold tabular-nums">{righe === null ? "—" : num(righe.length)}</span>}</div>
              {vuoto ? <p className="text-[14px] text-ink-muted">{rigaGruppo(x.id, righe === null ? null : 0, !!p.s.nonLette)}</p> : (<>
                <p className="text-[14.5px]">{x.fai}</p><p className="text-[14px] text-ink-muted">Se GLS la contesta: {x.costa}.</p>
                {x.id === "ferme" && p.fermeDel && <p className="text-[13.5px] text-ink-muted">Non riuscite il {corta(p.fermeDel)} e non più uscite fino al {corta(g.data)}.</p>}
                {righe && <Elenco righe={righe} />}</>)}
              {x.id === "ferme" && p.quasi !== null && p.quasi > 0 && <p className="mt-1 text-[14.5px]"><b>{p.quasi === 1 ? "Un'altra" : `Altre ${num(p.quasi)}`} {p.recente ? (p.quasi === 1 ? "è" : "sono") : `il ${corta(g.data)} ${p.quasi === 1 ? "era" : "erano"}`} al secondo giorno</b>{p.recente ? `: se ${p.quasi === 1 ? "non esce oggi arriva" : "non escono oggi arrivano"} al terzo.` : ` e da allora ${p.quasi === 1 ? "non si è più vista: falla" : "non si sono più viste: falle"} cercare subito.`}</p>}
              {x.id === "ferme" && <p className="mt-1 text-[13.5px] text-ink-muted">La merce mai uscita non è nei file: è nel Report FIFO della sede, dove FIFO ALERT è SI.</p>}
              <RegoleCitate ids={REGOLE_DEL_GRUPPO[x.id]} />
              {x.id === "tempo" ? (
                <form className="mt-2" onSubmit={(e) => { e.preventDefault(); salva("tempo", ["risposta"], tempoCambiato && nTempo !== null ? { tempo: nTempo } : {}); }}>
                  <label className="block text-[14px] font-medium">Exchange, Express 12, entro le 12 e documenti: quanti in ritardo o non fatti<input inputMode="numeric" value={tempo} disabled={chiusa} onChange={(e) => setTempo(e.target.value)} placeholder="0 se nessuno" className="mt-1 block w-36 rounded-control border border-line bg-surface-raised px-2.5 py-2 text-[15px]" /></label>
                  <label className="mt-2 block text-[14px] font-medium">Cosa ha risposto la sede<textarea rows={2} maxLength={2000} value={testi.risposta} disabled={chiusa} onChange={(e) => setTesti({ ...testi, risposta: e.target.value })} placeholder="Quali, perché, e cosa hanno fatto. Senza nomi di persone" className={campo} /></label>
                  {!chiusa && <button type="submit" disabled={aspetta || (!cambiati.includes("risposta") && !tempoCambiato) || (tempoCambiato && nTempo === null)} className="btn-secondary mt-2 min-h-[44px] disabled:opacity-50">{!cambiati.includes("risposta") && !tempoCambiato && g.tempo !== null ? "Salvato ✓" : "Salva la risposta"}</button>}
                </form>
              ) : !vuoto && <label className={`mt-2 inline-flex min-h-[44px] items-center gap-2.5 rounded-control border px-3 text-[14.5px] font-semibold ${ok ? "border-ok bg-ok-soft text-ok" : "border-line bg-surface-raised"}`}><input type="checkbox" className="h-5 w-5" checked={ok} disabled={chiusa || aspetta} onChange={(e) => { const si = e.target.checked; fai(x.id, () => segnaFatto(g.data, x.id, si, { quante: righe?.length ?? 0, file: stampaDi(p.s, x.id) })); }} />{x.fatto}{ok && prima && <span className="font-normal">· {prima.da}</span>}</label>}
              {!vuoto && prima && !ok && <p className="mt-1 text-[14px] font-semibold text-warn">Era spuntato, ma è arrivata una stampa nuova: ricontrolla.</p>}
              <Errore dove={x.id} />
            </li>);
        })}</ul>
      </Passo>

      <Passo n={3} id="passo-3" titolo="Perché è andata così" fatto={(affidate !== null || !!p.s.senzaMandato) && !del(3).length && !del(1).length}>
        {resa === null && <p className="text-[15px]">Senza il mandato la resa non si può dire.{p.s.senzaMandato && " Per questo giorno è segnato che il mandato non c'è."}</p>}
        {resa !== null && <div className="text-[14.5px]"><h3 className="font-semibold">Cosa c'era di diverso dal solito</h3>
          {f.fuori.length ? <ul className="mt-1 list-disc pl-5">{f.fuori.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="mt-1">{f.dentro.length ? "Niente: numeri come gli altri giorni." : "Non ho abbastanza giorni come questo per dirlo."}</p>}
          {f.fuori.length > 0 && f.dentro.length > 0 && <p className="mt-1 text-[13.5px] text-ink-muted">Come al solito: {f.dentro.join(", ")}.</p>}
          {f.senza.length > 0 && !f.fuori.length && !f.dentro.length && <p className="mt-1 text-[13.5px] text-ink-muted">Quel giorno: {f.senza.join(", ")}.</p>}
          {p.previsti !== null && <p className="mt-1 text-[13.5px] text-ink-muted">Pacchi che GLS aveva previsto: {num(p.previsti)}.</p>}</div>}
        {p.motivi === null ? <p className="mt-4 text-[14.5px] text-ink-muted">I motivi non li so: di questo giorno non c'è la stampa delle consegne.</p> : (
          <div className="mt-4 text-[14.5px]"><h3 className="font-semibold">Da spiegare noi: {num(somma(nostri))}</h3>
            {!!p.righe.consegne?.length && p.righe.consegne.length < somma(nostri) && <p className="text-[13.5px] text-ink-muted">Le {num(p.righe.consegne.length)} ancora da chiudere sono al passo 2.</p>}
            {nostri.length ? <Motivi xs={nostri} /> : <p className="text-[14px] text-ink-muted">Nessuna: ogni consegna non riuscita ha un motivo.</p>}
            {loro.length > 0 && <details className="mt-2"><summary className="cursor-pointer py-1 font-semibold">Dipende dal cliente o dall'indirizzo: {num(somma(loro))}</summary><Motivi xs={loro} /></details>}</div>)}
        {p.palmari !== null && (p.palmari.length ? (
          <details className="mt-3 text-[14.5px]"><summary className="cursor-pointer py-1 font-semibold">{p.palmari.length === 1 ? "Un palmare è andato" : `${p.palmari.length} palmari sono andati`} molto peggio del solito: {num(p.palmari.reduce((a, x) => a + x.perse, 0))} consegne in meno</summary>
            <div className="mt-2 overflow-x-auto"><table className="w-full text-[14px]" data-tabella-intera data-tabella="larga" data-senza-striscia><thead><tr className="text-left text-[12.5px] text-ink-muted"><th>Palmare</th><th className="text-right">Consegnati</th><th className="text-right">Resa</th><th className="text-right">Di solito</th><th className="text-right">In meno</th></tr></thead>
              <tbody>{p.palmari.map((x) => <tr key={x.pda} className="border-t border-line tabular-nums"><td className="py-1.5 font-semibold">{x.pda}</td><td className="text-right">{num(x.consegnate)} su {num(x.esiti)}</td><td className="text-right">{pct(x.resa)}</td><td className="text-right">{pct(x.solita)}</td><td className="text-right font-semibold">{num(x.perse)}</td></tr>)}</tbody>
              <tfoot><tr className="border-t-2 border-line font-semibold tabular-nums"><td className="py-1.5">Totale</td><td className="text-right">{num(p.palmari.reduce((a, x) => a + x.consegnate, 0))} su {num(p.palmari.reduce((a, x) => a + x.esiti, 0))}</td><td className="text-right">{pct(p.palmari.reduce((a, x) => a + x.consegnate, 0) / p.palmari.reduce((a, x) => a + x.esiti, 0))}</td><td /><td className="text-right">{num(p.palmari.reduce((a, x) => a + x.perse, 0))}</td></tr></tfoot></table></div></details>
        ) : <p className="mt-3 text-[14.5px] text-ink-muted">Nessun palmare è andato molto peggio del suo solito.</p>)}

        <div id="causa" className="mt-4 scroll-mt-28 rounded-control bg-brand-light p-3">
          <h3 className="text-[15.5px] font-semibold">Scegli la causa <span className="font-normal text-ink-muted">(una o più)</span></h3>
          <div className="mt-2 flex flex-wrap gap-2">{CAUSE.map((c) => { const si = g.cause.includes(c.id); return <button key={c.id} type="button" aria-pressed={si} disabled={chiusa || aspetta} onClick={() => fai("perche", () => salvaPerche(g.data, { causa: { id: c.id, si: !si } }))} className={`min-h-[40px] rounded-full border px-3.5 text-[14px] font-semibold ${si ? "border-brand bg-brand text-white" : "border-line bg-surface-raised"}`}>{si && <span aria-hidden>✓ </span>}{c.nome}</button>; })}</div>
          <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); salva("perche", ["nota", "azione", "ticket"]); }}>
            <label className="text-[14px] font-medium">Cosa è successo<textarea rows={2} maxLength={2000} disabled={chiusa} value={testi.nota} onChange={(e) => setTesti({ ...testi, nota: e.target.value })} placeholder="Senza nomi di persone" className={campo} /></label>
            <label className="text-[14px] font-medium">Cosa facciamo perché non risucceda<textarea rows={2} maxLength={2000} disabled={chiusa} value={testi.azione} onChange={(e) => setTesti({ ...testi, azione: e.target.value })} className={campo} /></label>
            {(vuoleTicket(g.cause) || testi.ticket) && <div className="sm:col-span-2"><label className="text-[14px] font-medium">Numero del ticket ServiceNow<input maxLength={120} disabled={chiusa} value={testi.ticket} onChange={(e) => setTesti({ ...testi, ticket: e.target.value })} className={campo} /></label>
              <p className="mt-1 text-[13.5px] text-ink-muted">Se la causa è esterna, GLS ne tiene conto solo con il ticket.</p>
              <label className="mt-1 flex min-h-[40px] items-center gap-2 text-[14px]"><input type="checkbox" checked={g.senzaTicket} disabled={chiusa || aspetta} onChange={(e) => { const v = e.target.checked; fai("perche", () => salvaPerche(g.data, { senzaTicket: v })); }} className="h-5 w-5" />Il ticket non è stato aperto</label>
              <RegoleCitate ids={["ticket"]} /></div>}
            {!chiusa && <div className="sm:col-span-2"><button type="submit" disabled={aspetta || !cambiati.some((k) => k !== "risposta")} className={primario}>{cambiati.some((k) => k !== "risposta") ? "Salva quello che ho scritto" : g.nota || g.azione || g.ticket ? "Salvato ✓" : "Salva"}</button></div>}
          </form>
          <Errore dove="perche" />
        </div>
      </Passo>

      <Passo n={4} id="passo-4" titolo="Le penali già arrivate" fatto={!!pen?.fatto}>
        {!p.penali || !pen ? <p className="text-[15px]">Non riesco a leggere le penali adesso. Ricarica la pagina.</p> : (<>
          <p className={`text-[15px] ${pen.fatto ? "" : "font-semibold"}`}>{pen.testo}</p>
          {!pen.fatto && <p className="mt-1 text-[14px] text-ink-muted">Ha una sua scadenza: la giornata si può chiudere lo stesso. Se la contestazione è già partita, resta qui finché il titolare non la segna come mandata.</p>}
          {p.penali.ultimo && <div className="mt-3 text-[14.5px]"><h3 className="font-semibold">Nel mandato di {p.penali.ultimo.nome}: {num(p.penali.ultimo.quante)} penali, {num(p.penali.ultimo.euro, 2)} €</h3>
            <ul className="mt-1 divide-y divide-line">{p.penali.ultimo.per.map((x) => <li key={x.id} className="py-2"><div className="flex items-baseline justify-between gap-3"><span>{x.nome}: {num(x.quante)}</span><b className="whitespace-nowrap tabular-nums">{num(x.euro, 2)} €</b></div>{x.id === "altro" ? <><p className="text-[13.5px] text-ink-muted">Nel mandato: {x.causali.join(", ").toLowerCase()}.</p>{x.causali.flatMap(regoleDellaCausale).length ? <RegoleCitate ids={[...new Set(x.causali.flatMap(regoleDellaCausale))]} /> : <p className="mt-1 text-[14px]">La regola cambia caso per caso: <Link href="/vademecum/21-penali-gls#da-pratiche-e-segnalazioni" className="font-semibold text-brand underline">leggila nelle istruzioni</Link></p>}</> : <RegoleCitate ids={REGOLE_DELLA_FAMIGLIA[x.id]} />}</li>)}</ul></div>}
          {p.penali.daArrivare !== null && <p className="mt-2 text-[14px] text-ink-muted">Dei mesi passati ne possono arrivare ancora circa {num(p.penali.daArrivare)} €, in media. Resa mancata e arretrato del lunedì non sono contati: sono le voci più pesanti.</p>}
          {prova ? <p className="mt-3 text-[14px]">Nella pagina vera qui c'è il pulsante <b>Prepara la contestazione</b>: apre la lettera già scritta, con la prova.</p> : <div className="mt-3 flex flex-wrap gap-2">{p.penali.daContestare > 0 && <Link href="/costi/gls/mandati/contesta" className="btn-secondary inline-flex">Prepara la contestazione <span aria-hidden>→</span></Link>}<Link href="/costi/gls/mandati" className="btn-secondary inline-flex">Penali e mandati GLS <span aria-hidden>→</span></Link></div>}
          <RegoleCitate ids={["riaddebito", "imputabile", "contestare"]} titolo="Perché le paghiamo, e quando no" /></>)}
      </Passo>

      <Passo n={5} id="passo-5" titolo="Chiudi la giornata" fatto={chiusa}>
        {chiusa ? <button type="button" disabled={aspetta} onClick={() => fai("chiudi", () => riapriGiornata(g.data), true)} className="btn-secondary">Riapri per cambiare qualcosa</button> : (<>
          {manca.length > 0 && <><p className="text-[15px] font-semibold">Prima di chiudere:</p><ul className="mt-1 list-disc pl-5 text-[14.5px]">{manca.map((m) => <li key={m.testo}><a href={`#${m.a}`} className="text-brand underline">{m.testo}</a></li>)}</ul></>}
          {sporchi && <p className="mt-2 text-[14px] font-semibold text-warn">Hai scritto qualcosa che non è ancora salvato: guarda i passi 2 e 3.</p>}
          <button type="button" disabled={aspetta || manca.length > 0 || sporchi} onClick={() => fai("chiudi", () => chiudiGiornata(g.data), true)} className={`${primario} mt-3`}>{aspetta ? "Aspetta…" : `Chiudi ${giornoScritto(g.data)}`}</button></>)}
        <Errore dove="chiudi" />
      </Passo>
    </div>
  );
}

const Resa = ({ titolo, t }: { titolo: string; t: Tessera }) => (
  <div className="rounded-control bg-surface p-3"><p className="text-[13px] font-semibold text-ink-muted">{titolo}{t.grande.startsWith("≈") && ", stima come la conta il contratto"}</p><p className={`text-[32px] font-bold leading-tight tabular-nums ${t.tono === "danger" ? "text-danger" : ""}`}>{t.grande}</p>
    {t.righe.map((x, i) => <p key={x} className={i ? "mt-0.5 text-[13.5px] text-ink-muted" : `text-[14.5px] ${t.tono === "danger" ? "font-semibold text-danger" : ""}`}>{x}</p>)}</div>);
const Motivi = ({ xs }: { xs: MotivoDelGiorno[] }) => <ul className="mt-1 divide-y divide-line">{xs.map((m) => <li key={m.id} className="flex items-baseline justify-between gap-3 py-1.5"><span>{m.nome}</span><span className="whitespace-nowrap tabular-nums"><b>{num(m.quanti)}</b>{m.solito !== null && <span className="ml-1.5 text-[12.5px] text-ink-muted">di solito {num(Math.round(m.solito))}</span>}</span></li>)}</ul>;

/** Le righe di un gruppo, raccolte per palmare o zona come nel messaggio per la sede. Chiuse: il numero che conta è già nel titolo. */
function Elenco({ righe }: { righe: readonly RigaAperta[] }) {
  const posti = perPosto(righe);
  return (
    <details className="mt-1 text-[14px]"><summary className="cursor-pointer py-1 font-semibold text-brand">Vedi quali: {posti.length === 1 ? posti[0].posto : `${posti.length} ${righe[0].genere === "CONSEGNA" ? "palmari" : "zone"}`}</summary>
      <ul className="mt-1 grid gap-x-6 sm:grid-cols-2">{posti.map((x) => <li key={x.posto} className="border-t border-line py-1.5"><b>{x.posto.charAt(0).toUpperCase() + x.posto.slice(1)}: {x.righe.length}</b><ul>{x.righe.map((r) => <li key={r.riga} className="flex justify-between gap-3"><span className="whitespace-nowrap tabular-nums">{r.chiave}</span>{r.motivo !== "niente" && <span className="text-right text-[13.5px] text-ink-muted">{nomeMotivo(r)}</span>}</li>)}</ul></li>)}</ul></details>);
}

function Copia({ testo: vero, prova }: { testo: string; prova: boolean }) {
  // un messaggio di prova copiato e mandato per sbaglio deve dirlo da solo
  const testo = prova ? `ESEMPIO CON DATI INVENTATI\n\n${vero}` : vero;
  const [stato, setStato] = useState<"" | "si" | "no">("");
  const copia = async () => { try { await navigator.clipboard.writeText(testo); setStato("si"); setTimeout(() => setStato(""), 4000); } catch { setStato("no"); } };
  return (<div><div className="flex flex-wrap gap-2"><button type="button" onClick={copia} className={primario}>{stato === "si" ? "Copiato ✓" : "Copia il messaggio per la sede"}</button>{!prova && <a href={`https://wa.me/?text=${encodeURIComponent(testo)}`} target="_blank" rel="noopener noreferrer" className="btn-secondary min-h-[44px]">Apri WhatsApp</a>}</div>
    {stato === "no" ? <textarea readOnly value={testo} rows={8} aria-label="Messaggio da copiare" className={campo} onFocus={(e) => e.target.select()} /> : <details className="mt-1 text-[14px]"><summary className="cursor-pointer py-1 font-semibold text-brand">Leggi il messaggio</summary><p className="whitespace-pre-wrap rounded-control bg-surface p-3">{testo}</p></details>}</div>);
}
