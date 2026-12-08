"use client";

import { useState } from "react";
import { Guida } from "@/components/Guida";
import type { FineAnno, RateiPersona, ValoreAssenza, VoceFineAnno } from "@/domain/personale/buste";

const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const th = "px-2 py-1.5 text-left text-xs font-normal text-ink-muted", thn = "px-2 py-1.5 text-right text-xs font-normal text-ink-muted", td = "px-2 py-1.5", tdn = "px-2 py-1.5 text-right tabular-nums";
const pos = (x: number | null | undefined) => Math.max(0, x ?? 0);
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const UNITARIO = { ferie: "ferieGg", rol: "rolH", exfest: "exfH" } as const;
/** Righe mostrate subito nella tabella per persona: le altre si aprono con il pulsante. */
const RIGHE_SUBITO = 20;

/** Una cella "oggi → fine anno": la seconda è quella che conta per programmare. */
function Cella({ v, um }: { v: VoceFineAnno; um: string }) {
  if (v.oggi === null) return <td className={tdn + " text-ink-faint"} colSpan={2}>—</td>;
  return (
    <>
      <td className={tdn}>{n1(v.oggi)}</td>
      <td className={`${tdn} font-semibold ${v.fineAnno === null ? "text-ink-faint" : v.fineAnno > 0.05 ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-800"}`} title={v.mensile === null ? "Serve una seconda busta per sapere quanto matura al mese" : `matura ${n1(v.mensile)} ${um} al mese`}>{v.fineAnno === null ? "?" : n1(v.fineAnno)}</td>
    </>
  );
}

/**
 * Ferie, ROL ed ex festività: quanto c'è oggi e quanto ci sarà al 31/12 contando anche quello che deve ancora maturare.
 * Il secondo numero è quello da programmare per chiudere l'anno a zero.
 */
export function FerieFineAnno({ persone, fineAnno, valori, stations, unita }: { persone: RateiPersona[]; fineAnno: Record<string, FineAnno>; valori: Record<string, ValoreAssenza>; stations: string[]; unita: "GG" | "ORE" }) {
  const [tutte, setTutte] = useState(false);
  const um = unita === "GG" ? "gg" : "h";
  const righe = persone.map((x) => ({ x, f: fineAnno[`${x.station}|${x.gruppo}|${x.codice}`], v: (valori[`${x.station}|${x.gruppo}|${x.codice}`] ?? null) as ValoreAssenza | null })).filter((r): r is { x: RateiPersona; f: FineAnno; v: ValoreAssenza | null } => !!r.f);
  const conEuro = unita === "GG" && righe.some((r) => r.v);
  // valore in euro del saldo: quantità (solo se positiva) per quanto vale un giorno o un'ora di quella persona
  const euro = (rs: typeof righe, k: "ferie" | "rol" | "exfest", quando: "oggi" | "fineAnno") => rs.reduce((a, r) => a + (r.v ? pos(r.f[k][quando] ?? (quando === "fineAnno" ? r.f[k].oggi : null)) * r.v[UNITARIO[k]] : 0), 0);
  const euroTot = (rs: typeof righe, quando: "oggi" | "fineAnno") => euro(rs, "ferie", quando) + euro(rs, "rol", quando) + euro(rs, "exfest", quando);
  if (!righe.length) return null;
  const mese = righe[0].x.mese, manca = righe[0].f.mesiMancanti, anno = mese.slice(0, 4), stimato = righe.some((r) => r.f.stimato), senza = righe.filter((r) => r.f.ferie.oggi !== null && r.f.ferie.fineAnno === null).length;
  const tot = (rs: typeof righe, k: "ferie" | "rol" | "exfest", quando: "oggi" | "fineAnno") => rs.reduce((a, r) => a + pos(r.f[k][quando] ?? (quando === "fineAnno" ? r.f[k].oggi : null)), 0);
  const ordinate = [...righe].sort((a, b) => pos(b.f.ferie.fineAnno ?? b.f.ferie.oggi) - pos(a.f.ferie.fineAnno ?? a.f.ferie.oggi));
  const Tessera = ({ titolo, k, u }: { titolo: string; k: "ferie" | "rol" | "exfest"; u: string }) => (
    <div className="card p-3">
      <div className="text-xs text-ink-muted">{titolo}<Guida cosa={`${titolo}: quanto c'è oggi in tutto e quanto ce ne sarà al 31/12 se nessuno ne gode più.`} da="I saldi e il maturato delle buste paga caricate ogni mese (LUL). Il valore in euro usa l'anagrafica dei costi." come="Al 31/12 = saldo di oggi più quello che ogni persona matura nei mesi che mancano. Si sommano solo i saldi positivi. Il valore è la quantità per quanto vale un giorno o un'ora di ogni persona." perche="È quanto va programmato da qui a fine anno per chiudere a zero." /></div>
      <div className="mt-1 flex items-baseline gap-2"><span className="text-sm text-ink-muted">oggi {n1(tot(righe, k, "oggi"))} {u}</span><span aria-hidden>→</span><span className="text-2xl font-semibold text-amber-800">{n1(tot(righe, k, "fineAnno"))} {u}</span></div>
      <div className="text-xs text-ink-muted">da smaltire entro il 31/12/{anno} per arrivare a zero</div>
      {conEuro && <div className="mt-1 text-sm">vale <b>{eur(euro(righe, k, "fineAnno"))}</b> <span className="text-ink-muted">(oggi {eur(euro(righe, k, "oggi"))})</span></div>}
    </div>
  );
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-[17px] font-semibold">Da programmare per chiudere l&apos;anno a zero<Guida {...{ cosa: "Quante ferie, ROL ed ex festività ci sono oggi e quante ce ne saranno al 31 dicembre, in tutto, per station e per persona.", da: "I saldi e il maturato delle buste paga caricate ogni mese (LUL). Dove c'è, anche il tracking delle presenze del mese non ancora coperto dalla busta.", come: "Al 31/12 = saldo di oggi più quello che la persona maturerà nei mesi che mancano. Quanto matura al mese si ricava dalle sue buste.", perche: "Dice quanto bisogna far godere entro fine anno per non portarsi dietro residui." }} /></h2>
        <p className="text-sm text-ink-muted">
          <b>Oggi</b> = saldo della busta di {MESI[Number(mese.slice(5)) - 1]}{stimato ? ", meno le ferie e i permessi già scritti nel tracking del mese non ancora coperto dalla busta" : ""}. <b>Al 31/12</b> = oggi più quello che ogni persona maturerà {manca === 0 ? "(niente: è l'ultima busta dell'anno)" : manca === 1 ? "a dicembre" : `nei ${manca} mesi che mancano`}.
          Quanto matura al mese è preso dalle sue buste, quindi part-time e contratto sono già contati. Si sommano solo i saldi positivi.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Tessera titolo="Ferie" k="ferie" u={um} /><Tessera titolo="ROL" k="rol" u="h" /><Tessera titolo="Ex festività" k="exfest" u="h" />
      </div>
      {conEuro && (
        <p className="rounded-control bg-brand-light px-3 py-2 text-sm text-brand">
          <b>Quanto vale:</b> al 31/12 il residuo vale in tutto <b>{eur(euroTot(righe, "fineAnno"))}</b> di costo azienda. Di questi, <b>{eur(euro(righe, "rol", "fineAnno") + euro(righe, "exfest", "fineAnno"))}</b> sono ROL ed ex festività: vanno fatti godere entro il 31 marzo dell&apos;anno dopo, altrimenti si pagano nella busta di aprile (paga del 27 aprile, LUL di marzo). Il valore di un giorno e di un&apos;ora è quello dell&apos;anagrafica dei costi di ogni persona.
        </p>
      )}
      {senza > 0 && <p className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">{senza} {senza === 1 ? "persona ha" : "persone hanno"} una sola busta nell&apos;anno: non so ancora quanto maturano al mese, quindi al 31/12 compare &quot;?&quot; e nei totali conta il saldo di oggi.</p>}
      <div className="card overflow-x-auto p-3">
        <h3 className="mb-1 font-semibold">Per station<Guida {...{ cosa: "Per ogni station: ferie, ROL ed ex festività di oggi e previste al 31/12 e, quando c'è, quanto valgono in euro.", da: "I saldi e il maturato delle buste paga caricate ogni mese (LUL). Il valore in euro usa l'anagrafica dei costi.", come: "Somma dei saldi positivi delle persone della station. Valore = quantità al 31/12 per quanto vale un giorno o un'ora di ogni persona.", perche: "Fa vedere quali station hanno più residui da programmare." }} /></h3>
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Station</th><th className={thn}>Persone</th><th className={thn}>Ferie oggi ({um})</th><th className={thn}>Ferie al 31/12</th><th className={thn}>ROL oggi (h)</th><th className={thn}>ROL al 31/12</th><th className={thn}>Ex fest. oggi (h)</th><th className={thn}>Ex fest. al 31/12</th>{conEuro && <><th className={thn + " border-l border-line"}>Valore al 31/12</th><th className={thn}>di cui ROL + ex fest.</th></>}</tr></thead>
          <tbody>
            {stations.map((s) => { const rs = righe.filter((r) => r.x.station === s); if (!rs.length) return null; return (
              <tr key={s} className="border-t border-line"><td className={td + " font-medium"}>{s}</td><td className={tdn}>{rs.length}</td>
                {(["ferie", "rol", "exfest"] as const).map((k) => [<td key={k + "o"} className={tdn}>{n1(tot(rs, k, "oggi"))}</td>, <td key={k + "f"} className={tdn + " bg-amber-50 font-semibold text-amber-900"}>{n1(tot(rs, k, "fineAnno"))}</td>])}
                {conEuro && <><td className={tdn + " border-l border-line font-semibold"}>{eur(euroTot(rs, "fineAnno"))}</td><td className={tdn}>{eur(euro(rs, "rol", "fineAnno") + euro(rs, "exfest", "fineAnno"))}</td></>}
              </tr>); })}
          </tbody>
        </table>
      </div>
      <div className="card overflow-x-auto p-3">
        <h3 className="mb-1 font-semibold">Per persona, da chi ha più ferie da smaltire<Guida {...{ cosa: "Le persone una per una: per ferie, ROL ed ex festività il saldo di oggi e quello previsto al 31/12.", da: "I saldi e il maturato delle buste paga caricate ogni mese (LUL). Il valore in euro usa l'anagrafica dei costi.", come: "Al 31/12 = saldo di oggi più quello che matura al mese per i mesi che mancano. Con una sola busta nell'anno non si sa quanto matura: compare il punto di domanda.", perche: "Per fare il piano ferie persona per persona." }} /></h3>
        <table className="w-full text-sm">
          <thead>
            <tr><th className={th} rowSpan={2}>Persona</th><th className={th} rowSpan={2}>Station</th><th className={thn + " border-l border-line"} colSpan={2}>Ferie ({um})</th><th className={thn + " border-l border-line"} colSpan={2}>ROL (h)</th><th className={thn + " border-l border-line"} colSpan={2}>Ex festività (h)</th>{conEuro && <th className={thn + " border-l border-line"} rowSpan={2}>Valore<br />al 31/12</th>}</tr>
            <tr>{[0, 1, 2].map((i) => [<th key={i + "o"} className={thn + " border-l border-line"}>oggi</th>, <th key={i + "f"} className={thn}>al 31/12</th>])}</tr>
          </thead>
          <tbody>
            {(tutte ? ordinate : ordinate.slice(0, RIGHE_SUBITO)).map(({ x, f, v }) => <tr key={x.station + x.gruppo + x.codice} className="border-t border-line"><td className={td}>{x.nome}</td><td className={td}>{x.station}</td><Cella v={f.ferie} um={um} /><Cella v={f.rol} um="h" /><Cella v={f.exfest} um="h" />{conEuro && <td className={tdn + " border-l border-line"}>{v ? eur(euroTot([{ x, f, v }], "fineAnno")) : "—"}</td>}</tr>)}
          </tbody>
        </table>
        {ordinate.length > RIGHE_SUBITO && <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-muted">{!tutte && <>Vedi le prime {RIGHE_SUBITO} di {ordinate.length}, da chi ha più ferie da smaltire.</>}<button type="button" className="btn-secondary text-sm" onClick={() => setTutte(!tutte)}>{tutte ? `Mostra solo le prime ${RIGHE_SUBITO}` : `Mostra tutte le ${ordinate.length} righe`}</button></p>}
      </div>
    </section>
  );
}
