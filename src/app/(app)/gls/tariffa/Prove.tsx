"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ScaricaExcel } from "@/components/panoramica/Grafici";
import { NESSUNA_MOSSA, NOME_PROVA_MAX, esitoCambiato, esitoDi, nomeProva, simula, stesseMosse, stessoNomeProva, type EsitoProva, type Mosse, type PersoneSim, type ProvaSalvata } from "@/domain/gls/simulatorePersone";
import { erroreSalvando } from "@/lib/erroreClient";
import { salvaProvaTariffa, togliProvaTariffa } from "./actions";
import { euro, mosseInParole, n } from "./sintesi";

const contro = (e: EsitoProva) => { const d = e.costo - e.piano; return !d ? "come nel piano" : `${euro(Math.abs(d))} in ${d > 0 ? "più" : "meno"}`; };

/** Salva la prova con un nome, e le prove salvate una sotto l'altra accanto al piano. Il risultato è sempre rifatto con l'offerta di adesso. */
export function Prove({ p, anno, mosse, prove, tolte, apri }: { p: PersoneSim; anno: 0 | 1; mosse: Mosse; prove: ProvaSalvata[]; tolte: { id: string; nome: string }[]; apri: (x: ProvaSalvata) => void }) {
  const router = useRouter(), casella = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState(""), [lavoro, setLavoro] = useState(false), [errore, setErrore] = useState(""), [detto, setDetto] = useState(""), [chiedo, setChiedo] = useState("");
  const righe = useMemo(() => prove.map((x) => ({ x, e: esitoDi(simula(p, x.anno, x.mosse)) })), [p, prove]);
  const piani = useMemo(() => ([0, 1] as const).filter((a) => prove.some((x) => x.anno === a)).map((a) => ({ a, e: esitoDi(simula(p, a, NESSUNA_MOSSA)) })), [p, prove]);
  const uguale = prove.find((x) => x.anno === anno && stesseMosse(x.mosse, mosse)), omonima = prove.find((x) => stessoNomeProva(x.nome, nome)), mosso = !stesseMosse(mosse, NESSUNA_MOSSA);

  const fai = async (f: () => Promise<{ ok: true } | { ok: false; errore: string }>, bene: string) => {
    if (lavoro) return;
    setLavoro(true); setErrore(""); setDetto("");
    try { const r = await f(); if (r.ok) { setDetto(bene); setNome(""); router.refresh(); } else setErrore(r.errore); } catch (e) { setErrore(erroreSalvando(e)); }
    setLavoro(false); setChiedo("");
  };
  const salva = () => { if (!nomeProva(nome)) { setErrore("Dai un nome alla prova."); casella.current?.focus(); return; } void fai(() => salvaProvaTariffa({ nome, anno: 2027 + anno, mosse }), `✓ Salvata: «${nomeProva(nome)}».`); };

  return (
    <div className="flex scroll-mt-28 flex-col gap-3 rounded-control border border-line p-3 md:p-4" id="prove">
      {uguale && !nome ? <p className="text-sm">✓ Questa prova è salvata: <b>«{uguale.nome}»</b>.</p>
        : !mosso ? <p className="text-sm text-ink-muted">Muovi le persone, poi qui salvi la prova con un nome.</p>
        : (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); salva(); }}>
            <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-sm font-semibold">Salva questa prova: che nome le dai?
              <input ref={casella} className="input h-11 font-normal" value={nome} maxLength={NOME_PROVA_MAX} placeholder="Per esempio: 10 fissi in meno" onChange={(e) => { setNome(e.target.value); setErrore(""); setDetto(""); }} />
            </label>
            <button type="submit" className="btn-primary h-11" disabled={lavoro}>{lavoro ? "Salvo…" : omonima ? "Salva al posto di quella" : "Salva la prova"}</button>
            {omonima && <p className="basis-full text-sm">C&apos;è già una prova «{omonima.nome}» ({2027 + omonima.anno}, {mosseInParole(omonima.mosse)}): questa prende il suo posto.</p>}
          </form>
        )}
      {errore && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{errore}</p>}
      {detto && <p role="status" className="text-sm text-ok">{detto}</p>}

      {righe.length > 0 && (
        <div>
          <p className="font-semibold">Le prove salvate, accanto al piano</p>
          <p className="text-sm text-ink-muted">I risultati sono rifatti con l&apos;offerta che c&apos;è adesso.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2" data-tabella-intera data-senza-striscia>
            <thead><tr><th scope="col">Prova</th><th scope="col">Bastano?</th><th scope="col" className="!text-right">Rotte senza autista</th><th scope="col" className="!text-right">Costo nell&apos;anno</th><th scope="col" className="!text-right">Contro il piano</th><th scope="col">Cosa puoi fare</th></tr></thead>
            <tbody>
              {piani.map(({ a, e }) => <tr key={`p${a}`} className="text-ink-muted"><td>Il piano {2027 + a}</td><td>{e.senza ? "No" : "Sì"}</td><td className="text-right tabular-nums">{n(e.senza)}</td><td className="whitespace-nowrap text-right tabular-nums">{euro(e.costo)}</td><td className="text-right">—</td><td>—</td></tr>)}
              {righe.map(({ x, e }) => (
                <tr key={x.id} className={x.id === uguale?.id ? "bg-brand-light" : ""}>
                  <td><b className="[overflow-wrap:anywhere]">{x.nome}</b><span className="block text-[13px] text-ink-muted">{2027 + x.anno}: {mosseInParole(x.mosse)}</span>{x.esito && esitoCambiato(x.esito, e) && <span className="block text-[13px] text-warn">Da quando l&apos;hai salvata è cambiata l&apos;offerta. Allora: {n(x.esito.senza)} rotte senza autista, {euro(x.esito.costo)}.</span>}</td>
                  <td className={e.senza ? "text-danger" : "text-ok"}>{e.senza ? "No" : "Sì"}</td>
                  <td className="text-right tabular-nums">{n(e.senza)}{e.senza > 0 && <span className="block text-[13px] text-ink-muted">in {e.giorniScoperti === 1 ? "un giorno" : `${n(e.giorniScoperti)} giorni`}</span>}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{euro(e.costo)}</td>
                  <td className="text-right tabular-nums">{contro(e)}</td>
                  <td><span className="inline-flex flex-wrap gap-2">{chiedo === x.id
                    ? <><button type="button" className="btn-secondary h-11 text-danger" disabled={lavoro} onClick={() => void fai(() => togliProvaTariffa(x.id, true), `Tolta «${x.nome}»: la puoi rimettere qui sotto.`)}>Sì, toglila</button><button type="button" className="btn-secondary h-11" onClick={() => setChiedo("")}>No</button></>
                    : <><button type="button" className="btn-secondary h-11" aria-label={`Apri la prova ${x.nome}`} disabled={x.id === uguale?.id} onClick={() => { apri(x); setNome(""); setErrore(""); setDetto(""); }}>{x.id === uguale?.id ? "Aperta" : "Apri"}</button><button type="button" className="btn-secondary h-11" aria-label={`Togli la prova ${x.nome}`} onClick={() => setChiedo(x.id)}>Togli</button></>}</span></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="mt-2"><ScaricaExcel testo="Scarica il confronto in Excel" file="Prove simulatore GLS" colonne={["Prova", "Anno", "Cosa cambia", "Rotte senza autista", "Giorni in cui manca qualcuno", "Costo nell'anno €", "Contro il piano €"]} righe={[...piani.map(({ a, e }) => ["Il piano", String(2027 + a), "", e.senza, e.giorniScoperti, e.costo, 0]), ...righe.map(({ x, e }) => [x.nome, String(2027 + x.anno), mosseInParole(x.mosse), e.senza, e.giorniScoperti, e.costo, e.costo - e.piano])]} /></div>
        </div>
      )}
      {tolte.length > 0 && <details className="text-sm"><summary className="cursor-pointer font-semibold text-brand">Prove tolte: {n(tolte.length)}</summary><ul className="mt-2 flex flex-col gap-2">{tolte.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-2"><span className="[overflow-wrap:anywhere]">{x.nome}</span><button type="button" className="btn-secondary h-11" disabled={lavoro} aria-label={`Rimetti la prova ${x.nome}`} onClick={() => void fai(() => togliProvaTariffa(x.id, false), `✓ Rimessa: «${x.nome}».`)}>Rimetti</button></li>)}</ul></details>}
    </div>
  );
}
