"use client";

import { useState } from "react";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { BadgeDato } from "@/components/BadgeDato";
import { quante } from "@/domain/righeTotale";
import { SOGLIA_FERIE, type FineAnno, type RateiPersona, type ValoreAssenza, type VoceFineAnno } from "@/domain/personale/buste";

const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const th = "px-2 py-1.5 text-left text-xs font-normal text-ink-muted", thn = "px-2 py-1.5 text-right text-xs font-normal text-ink-muted", td = "px-2 py-1.5", tdn = "px-2 py-1.5 text-right tabular-nums";
const pos = (x: number | null | undefined) => Math.max(0, x ?? 0);
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const UNITARIO = { ferie: "ferieGg", rol: "rolH", exfest: "exfH" } as const;
/** Righe mostrate subito nella tabella per persona: le altre si aprono con il pulsante. */
const RIGHE_SUBITO = 20;

/** Una cella "oggi → fine anno": la seconda è quella che conta per programmare. */
function Cella({ v, um, titolo }: { v: VoceFineAnno; um: string; titolo?: string }) {
  if (v.oggi === null) return <td className={tdn + " text-ink-faint"} colSpan={2}>—</td>;
  return (
    <>
      <td className={tdn + " border-l border-line"} title={titolo}>{n1(v.oggi)}</td>
      <td className={`${tdn} font-semibold ${v.fineAnno === null ? "text-ink-faint" : v.fineAnno > 0.05 ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-800"}`} title={v.mensile === null ? "Serve una seconda busta per sapere quanto matura al mese" : `matura ${n1(v.mensile)} ${um} al mese`}>{v.fineAnno === null ? "?" : n1(v.fineAnno)}</td>
    </>
  );
}

/**
 * Ferie, ROL ed ex festività: quanto c'è oggi e quanto ci sarà al 31/12 contando anche quello che deve ancora maturare.
 * Il secondo numero è quello da programmare per chiudere l'anno a zero.
 */
/** Il nome apre nell'archivio dei cedolini tutti i cedolini della persona (stesso codice e gruppo: un codice SIC e una matricola STD possono coincidere). Per GLS l'archivio non ha buste. */
const nomeBusta = (codice: string, gruppo: string, nome: string, gls: boolean) => gls || !codice ? nome : <Link className="text-brand underline" href={`/personale-buste/archivio?${new URLSearchParams({ codice, gruppo })}`}>{nome}</Link>;
const it1 = (x: number | null) => (x === null ? "—" : n1(x));
/** Anteprima delle prime righe di una tessera, al passaggio del mouse o col tocco (la tessera ha `group relative`). */
function Anteprima({ righe, totale }: { righe: [string, string][]; totale: number }) {
  if (!righe.length) return null;
  return (
    <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
      {righe.map(([a, b], i) => <span key={`${a}|${i}`} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
      {totale > righe.length && <span className="mt-1 block text-xs text-ink-muted">e altri {totale - righe.length}: tocca il numero per vederli tutti</span>}
    </div>
  );
}

export function FerieFineAnno({ persone, fineAnno, valori, stations, unita, gls = false }: { persone: RateiPersona[]; fineAnno: Record<string, FineAnno>; valori: Record<string, ValoreAssenza>; stations: string[]; unita: "GG" | "ORE"; gls?: boolean }) {
  const [tutte, setTutte] = useState(false);
  // le tessere ordinano la tabella per persona su quello che contano (ferie, ROL, ex festività) o la filtrano a chi è oltre soglia
  const [ordine, setOrdine] = useState<"ferie" | "rol" | "exfest">("ferie");
  const [soloOltre, setSoloOltre] = useState(false);
  const um = unita === "GG" ? "gg" : "h";
  const righe = persone.map((x) => ({ x, f: fineAnno[`${x.station}|${x.gruppo}|${x.codice}`], v: (valori[`${x.station}|${x.gruppo}|${x.codice}`] ?? null) as ValoreAssenza | null })).filter((r): r is { x: RateiPersona; f: FineAnno; v: ValoreAssenza | null } => !!r.f);
  const conEuro = unita === "GG" && righe.some((r) => r.v);
  // valore in euro del saldo: quantità (solo se positiva) per quanto vale un giorno o un'ora di quella persona
  const euro = (rs: typeof righe, k: "ferie" | "rol" | "exfest", quando: "oggi" | "fineAnno") => rs.reduce((a, r) => a + (r.v ? pos(r.f[k][quando] ?? (quando === "fineAnno" ? r.f[k].oggi : null)) * r.v[UNITARIO[k]] : 0), 0);
  const euroTot = (rs: typeof righe, quando: "oggi" | "fineAnno") => euro(rs, "ferie", quando) + euro(rs, "rol", quando) + euro(rs, "exfest", quando);
  if (!righe.length) return null;
  const mese = righe[0].x.mese, manca = righe[0].f.mesiMancanti, anno = mese.slice(0, 4), stimato = righe.some((r) => r.f.stimato), senza = righe.filter((r) => r.f.ferie.oggi !== null && r.f.ferie.fineAnno === null).length;
  const tot = (rs: typeof righe, k: "ferie" | "rol" | "exfest", quando: "oggi" | "fineAnno") => rs.reduce((a, r) => a + pos(r.f[k][quando] ?? (quando === "fineAnno" ? r.f[k].oggi : null)), 0);
  const alta = (x: RateiPersona) => (x.ferieSaldo ?? 0) > SOGLIA_FERIE[x.ferieUnita];
  const oltreP = persone.filter((x) => (x.ferieSaldo ?? 0) > SOGLIA_FERIE[unita]).sort((a, b) => (b.ferieSaldo ?? 0) - (a.ferieSaldo ?? 0));
  const oltre = oltreP.length;
  const quanto = (r: (typeof righe)[number], k: "ferie" | "rol" | "exfest") => pos(r.f[k].fineAnno ?? r.f[k].oggi);
  const perK = (k: "ferie" | "rol" | "exfest") => [...righe].sort((a, b) => quanto(b, k) - quanto(a, k));
  const ordinate = perK(ordine).filter((r) => !soloOltre || alta(r.x));
  const NOME = { ferie: "ferie", rol: "ROL", exfest: "ex festività" } as const;
  const chi = (x: RateiPersona) => `${x.nome}${stations.length > 1 ? ` (${x.station})` : ""}`;
  /** Porta alla tabella per persona, ordinata o filtrata come la tessera. */
  const allaTabella = (k: "ferie" | "rol" | "exfest", filtra = false) => { setOrdine(k); setSoloOltre(filtra); setTimeout(() => document.getElementById("ferie-persone")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30); };
  const Tessera = ({ titolo, k, u }: { titolo: string; k: "ferie" | "rol" | "exfest"; u: string }) => {
    const prime = perK(k).filter((r) => quanto(r, k) > 0);
    return (
    <div className="group card relative p-3">
      <div className="text-xs text-ink-muted">{titolo}<Guida cosa={`${titolo}: quanto c'è oggi in tutto e quanto ce ne sarà al 31/12 se nessuno ne gode più.`} da="I saldi e il maturato delle buste paga caricate ogni mese (LUL). Il valore in euro usa l'anagrafica dei costi." come={`Al 31/12 = saldo di oggi più quello che ogni persona matura nei mesi che mancano. Si sommano solo i saldi positivi. Il valore è la quantità per quanto vale un giorno o un'ora di ogni persona. Tocca il numero per la tabella per persona, da chi ha più ${NOME[k]} da smaltire; passandoci sopra vedi le prime.`} perche="È quanto va programmato da qui a fine anno per chiudere a zero." /></div>
      <div className="mt-0.5"><BadgeDato info={{ stato: "stima", periodo: `oggi → 31/12/${anno}`, fonte: `busta di ${MESI[Number(mese.slice(5)) - 1]}${stimato ? " e tracking del mese dopo" : ""}`, nota: "«Oggi» è il saldo in busta (meno il goduto del tracking non ancora in busta); il 31/12 è una proiezione con il maturato dei mesi che mancano." }} /></div>
      <div className="mt-1 flex items-baseline gap-2"><span className="text-sm text-ink-muted">oggi {n1(tot(righe, k, "oggi"))} {u}</span><span aria-hidden>→</span><button type="button" onClick={() => allaTabella(k)} aria-label={`${titolo} al 31/12: ${n1(tot(righe, k, "fineAnno"))} ${u}. Apri il dettaglio per persona`} className="text-2xl font-semibold text-amber-800 hover:underline">{n1(tot(righe, k, "fineAnno"))} {u}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button></div>
      <Anteprima righe={prime.slice(0, 12).map((r) => [chi(r.x), `${n1(quanto(r, k))} ${u}`])} totale={prime.length} />
      <div className="text-xs text-ink-muted">da smaltire entro il 31/12/{anno} per arrivare a zero</div>
      {conEuro && <div className="mt-1 text-sm">vale <b>{eur(euro(righe, k, "fineAnno"))}</b> <span className="text-ink-muted">(oggi {eur(euro(righe, k, "oggi"))})</span></div>}
    </div>
    );
  };
  return (
    <section className="flex flex-col gap-3">
      <div id="ferie-sintesi" className="scroll-mt-4">
        <h2 className="text-[17px] font-semibold">Da programmare per chiudere l&apos;anno a zero<Guida {...{ cosa: "Quante ferie, ROL ed ex festività ci sono oggi e quante ce ne saranno al 31 dicembre, in tutto, per station e per persona.", da: "I saldi e il maturato delle buste paga caricate ogni mese (LUL). Dove c'è, anche il tracking delle presenze del mese non ancora coperto dalla busta.", come: "Al 31/12 = saldo di oggi più quello che la persona maturerà nei mesi che mancano. Quanto matura al mese si ricava dalle sue buste.", perche: "Dice quanto bisogna far godere entro fine anno per non portarsi dietro residui." }} /></h2>
        <p className="text-sm text-ink-muted">
          <b>Oggi</b> = saldo della busta di {MESI[Number(mese.slice(5)) - 1]}{stimato ? ", meno le ferie e i permessi già scritti nel tracking del mese non ancora coperto dalla busta" : ""}. <b>Al 31/12</b> = oggi più quello che ogni persona maturerà {manca === 0 ? "(niente: è l'ultima busta dell'anno)" : manca === 1 ? "a dicembre" : `nei ${manca} mesi che mancano`}.
          Quanto matura al mese è preso dalle sue buste, quindi part-time e contratto sono già contati. Si sommano solo i saldi positivi.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Tessera titolo="Ferie" k="ferie" u={um} /><Tessera titolo="ROL" k="rol" u="h" /><Tessera titolo="Ex festività" k="exfest" u="h" />
        <div className={`group card relative p-3 ${soloOltre ? "border-brand ring-2 ring-brand/30" : ""}`}>
          <div className="text-xs text-ink-muted">Oltre {SOGLIA_FERIE[unita]} {um} di ferie<Guida cosa="Quante persone hanno un saldo di ferie sopra la soglia scritta nel titolo." da="Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. I saldi sono quelli scritti in fondo all'ultima busta." come="Si contano le persone con il saldo di ferie dell'ultima busta più alto della soglia. Nella tabella per persona sono le righe in giallo. Tocca il numero per vedere nella tabella solo loro; passandoci sopra vedi i nomi." perche="Sono le prime a cui far programmare le ferie." /></div>
          <button type="button" onClick={() => allaTabella("ferie", true)} aria-label={`Oltre ${SOGLIA_FERIE[unita]} ${um} di ferie: ${oltre} persone. Apri il dettaglio`} className="mt-1 block text-2xl font-semibold text-slate-900 hover:underline">{oltre.toLocaleString("it-IT")}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
          <div className="text-xs text-ink-muted">persone da far smaltire, su {persone.length}</div>
          <Anteprima righe={oltreP.slice(0, 12).map((x) => [chi(x), `${it1(x.ferieSaldo)} ${um}`])} totale={oltre} />
        </div>
      </div>
      {conEuro && (
        <p className="rounded-control bg-brand-light px-3 py-2 text-sm text-brand">
          <b>Quanto vale:</b> al 31/12 il residuo vale in tutto <b>{eur(euroTot(righe, "fineAnno"))}</b> di costo azienda. Di questi, <b>{eur(euro(righe, "rol", "fineAnno") + euro(righe, "exfest", "fineAnno"))}</b> sono ROL ed ex festività: vanno fatti godere entro il 31 marzo dell&apos;anno dopo, altrimenti si pagano nella busta di aprile (paga del 27 aprile, LUL di marzo). Il valore di un giorno e di un&apos;ora è quello dell&apos;anagrafica dei costi di ogni persona.
        </p>
      )}
      {senza > 0 && <p className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">{senza} {senza === 1 ? "persona ha" : "persone hanno"} una sola busta nell&apos;anno: non so ancora quanto maturano al mese, quindi al 31/12 compare &quot;?&quot; e nei totali conta il saldo di oggi.</p>}
      <div id="ferie-station" className="card scroll-mt-4 overflow-x-auto p-3">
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
          {stations.length > 1 && <tfoot><tr className="border-t border-line font-semibold"><td className={td}>Totale</td><td className={tdn}>{righe.length}</td>
            {(["ferie", "rol", "exfest"] as const).map((k) => [<td key={k + "o"} className={tdn}>{n1(tot(righe, k, "oggi"))}</td>, <td key={k + "f"} className={tdn}>{n1(tot(righe, k, "fineAnno"))}</td>])}
            {conEuro && <><td className={tdn + " border-l border-line"}>{eur(euroTot(righe, "fineAnno"))}</td><td className={tdn}>{eur(euro(righe, "rol", "fineAnno") + euro(righe, "exfest", "fineAnno"))}</td></>}
          </tr></tfoot>}
        </table>
      </div>
      <div id="ferie-persone" className="card scroll-mt-4 overflow-x-auto p-3">
        <h3 className="mb-1 font-semibold">Per persona, da chi ha più {NOME[ordine]} da smaltire{soloOltre && <> · solo oltre {SOGLIA_FERIE[unita]} {um} di ferie — {ordinate.length} {ordinate.length === 1 ? "persona" : "persone"}</>}{(soloOltre || ordine !== "ferie") && <button type="button" className="ml-3 text-sm font-normal text-brand underline" onClick={() => { setSoloOltre(false); setOrdine("ferie"); }}>togli il filtro</button>}<Guida {...{ cosa: "Le persone una per una: per ferie, ROL ed ex festività il saldo di oggi e quello previsto al 31/12, e quanto vale. In giallo chi ha le ferie oltre la soglia. Il nome apre i suoi cedolini nell'archivio dei cedolini.", da: "I saldi e il maturato delle buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Dove c'è, anche il tracking delle presenze del mese non ancora coperto dalla busta. Il valore in euro usa l'anagrafica dei costi.", come: "Oggi = saldo della busta (residuo dell'anno prima + maturato − goduto) meno le ferie e i permessi già scritti nel tracking del mese che la busta non copre ancora; quando arriva la busta dopo vale la busta. Passando sopra il numero di oggi vedi il saldo in busta, il maturato e il goduto dell'anno. Al 31/12 = oggi più quello che matura al mese per i mesi che mancano. Con una sola busta nell'anno non si sa quanto matura: compare il punto di domanda.", perche: "Per fare il piano ferie persona per persona e sapere a chi chiedere di programmarle." }} /></h3>
        <table className="w-full text-sm">
          <thead>
            <tr><th className={th} rowSpan={2}>Persona</th><th className={th} rowSpan={2}>Station</th><th className={th} rowSpan={2}>Qualifica</th><th className={thn + " border-l border-line"} colSpan={2}>Ferie ({um})</th><th className={thn + " border-l border-line"} colSpan={2}>ROL (h)</th><th className={thn + " border-l border-line"} colSpan={2}>Ex festività (h)</th>{conEuro && <th className={thn + " border-l border-line"} rowSpan={2}>Valore<br />al 31/12</th>}</tr>
            <tr>{[0, 1, 2].map((i) => [<th key={i + "o"} className={thn + " border-l border-line"}>oggi</th>, <th key={i + "f"} className={thn}>al 31/12</th>])}</tr>
          </thead>
          <tbody>
            {(tutte ? ordinate : ordinate.slice(0, RIGHE_SUBITO)).map(({ x, f, v }) => { const alta = (x.ferieSaldo ?? 0) > SOGLIA_FERIE[x.ferieUnita]; return <tr key={x.station + x.gruppo + x.codice} className={"border-t border-line" + (alta ? " bg-amber-50" : "")}><td className={td}>{nomeBusta(x.codice, x.gruppo, x.nome, gls)}{alta && <span className="ml-1 text-xs text-amber-700">▲ ferie alte</span>}</td><td className={td}>{x.station}</td><td className={td}>{x.qualifica}</td><Cella v={f.ferie} um={um} titolo={`In busta: ${it1(x.ferieSaldo)} ${um} · maturate nell'anno ${it1(x.ferieMatur)} · godute nell'anno ${it1(x.ferieGoduto)}`} /><Cella v={f.rol} um="h" titolo={`In busta: ${it1(x.rolSaldo)} h`} /><Cella v={f.exfest} um="h" titolo={`In busta: ${it1(x.exfestSaldo)} h`} />{conEuro && <td className={tdn + " border-l border-line"}>{v ? eur(euroTot([{ x, f, v }], "fineAnno")) : "—"}</td>}</tr>; })}
          </tbody>
          {/* di tutte le persone dell'elenco, anche di quelle non ancora mostrate; come nei riquadri, chi è sotto zero non toglie */}
          <tfoot><tr className="border-t border-line font-semibold"><td className={td}>Totale</td><td className={td}></td><td className={td}>{quante(ordinate.length, "persona", "persone")}</td>
            {(["ferie", "rol", "exfest"] as const).map((k) => [<td key={k + "o"} className={tdn + " border-l border-line"}>{n1(tot(ordinate, k, "oggi"))}</td>, <td key={k + "f"} className={tdn}>{n1(tot(ordinate, k, "fineAnno"))}</td>])}
            {conEuro && <td className={tdn + " border-l border-line"}>{eur(euroTot(ordinate, "fineAnno"))}</td>}</tr></tfoot>
        </table>
        {ordinate.length > RIGHE_SUBITO && <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-muted">{!tutte && <>Vedi le prime {RIGHE_SUBITO} di {ordinate.length}, da chi ha più {NOME[ordine]} da smaltire.</>}<button type="button" className="btn-secondary text-sm" onClick={() => setTutte(!tutte)}>{tutte ? `Mostra solo le prime ${RIGHE_SUBITO}` : `Mostra tutte le ${ordinate.length} righe`}</button></p>}
      </div>
    </section>
  );
}
