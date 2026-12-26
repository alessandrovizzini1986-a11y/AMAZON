"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Guida } from "@/components/Guida";
import { durataMin, oreMinuti, piuGiorni } from "@/domain/telematica";
import type { Giornata, RigaGiornata } from "@/lib/telematica/giornata";
import type { PrevisteGiorno } from "@/domain/forecast/previsteGiorno";
import type { FlexRow } from "@/domain/presenze/flex";
import { tuttiIFile } from "@/lib/presenze/archivioLocale";
import { SOGLIA_PACCHI } from "@/domain/presenze/regole";
import { avvisa } from "@/lib/avvisi";
import { erroreSalvando } from "@/lib/erroreClient";
import { segnaLuogoTelematica } from "../actions";
import { quante, sommaDi } from "@/domain/righeTotale";

const data = (g: string) => new Date(`${g}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const n0 = (x: number) => Math.round(x).toLocaleString("it-IT", { useGrouping: "always" });
/** sopra questa soglia di pacchi l'autista ha fatto una rotta: la stessa costante del controllo presenze */
const PACCHI_ROTTA = SOGLIA_PACCHI;
type Filtro = "TUTTI" | "AVVISI" | "USATI" | "FERMI";

/** mesi dei CSV Amazon già chiesti al sito in questa sessione, con l'ora: cambiando giorno non si richiede ogni volta */
const sincronizzati = new Map<string, number>();

/** targa scritta in modo uniforme per il confronto (maiuscole, senza spazi) */
const uniforme = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function GiornataClient({ dati, previste, stations, oggi, evidenzia = null }: { dati: Giornata; previste: PrevisteGiorno | null; stations: string[]; oggi: string; evidenzia?: string | null }) {
  const router = useRouter();
  // arrivando da un altro elenco (?targa=…) quel furgone è evidenziato, aperto e portato in vista
  const scelta = evidenzia ? dati.righe.find((r) => uniforme(r.targa) === uniforme(evidenzia)) ?? null : null;
  const [aperta, setAperta] = useState<string | null>(scelta?.targa ?? null);
  const [filtro, setFiltro] = useState<Filtro>(scelta && scelta.km < 1 ? "TUTTI" : "USATI");
  const sceltaTarga = scelta?.targa ?? null;
  useEffect(() => {
    if (!sceltaTarga) return;
    const t = setTimeout(() => document.getElementById(`furgone-${sceltaTarga}`)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 100);
    return () => clearTimeout(t);
  }, [sceltaTarga]);
  const [amazon, setAmazon] = useState<FlexRow[] | null>(null);
  const vai = (station: string, giorno: string) => router.push(`/telematica/giornata?station=${station}&giorno=${giorno}`);

  // le rotte Amazon stanno nell'archivio del browser (i CSV "Addetti alla consegna"), che prende dal sito quelli caricati da altri PC
  useEffect(() => {
    let vivo = true;
    setAmazon(null);
    (async () => {
      try {
        // dal sito servono solo i CSV Amazon del mese di questo giorno: tracking e Zucchetti qui non si usano
        // (scaricarli tutti blocca la pagina, soprattutto sul telefono con l'archivio vuoto). Al massimo una volta al minuto per mese.
        const mese = dati.giorno.slice(0, 7);
        if (Date.now() - (sincronizzati.get(mese) ?? 0) > 60_000) {
          // il codice della sincronizzazione (lettura dei file, papaparse) si carica qui, dopo il primo disegno della pagina
          const { sincronizzaCondivisi } = await import("@/lib/presenze/condivisi");
          await sincronizzaCondivisi({ solo: { kind: "FLEX", mesi: [mese] } });
          sincronizzati.set(mese, Date.now());
        }
        const per = new Map<string, FlexRow>();
        for (const f of (await tuttiIFile()).filter((x) => x.kind === "FLEX").sort((a, b) => a.caricatoIl.localeCompare(b.caricatoIl))) for (const r of f.flexRows ?? []) if (r.station === dati.station && r.data === dati.giorno) per.set(r.driverId, r);
        // senza CSV per quel giorno: i pacchi del portale Amazon (Amazon → Rotte fatte)
        if (!per.size) { const { righeAmazonPortaleGiorno } = await import("@/app/(app)/presenze/portaleAmazon"); for (const r of await righeAmazonPortaleGiorno(dati.station, dati.giorno)) per.set(r.driverId, r); }
        if (vivo) setAmazon([...per.values()].sort((a, b) => b.pacchi - a.pacchi));
      } catch { if (vivo) setAmazon([]); }
    })();
    return () => { vivo = false; };
  }, [dati.station, dati.giorno]);

  const usati = dati.righe.filter((r) => r.km >= 1), conAvvisi = dati.righe.filter((r) => r.avvisi.some((a) => !a.info));
  const noti = new Set([...dati.basi, ...dati.luoghi.map((l) => l.luogo)]);
  const segna = async (luogo: string, tipo: "PARCHEGGIO" | "OFFICINA" | "CASA" | "NESSUNO") => {
    let nota: string | undefined;
    if (tipo === "CASA") { const n = window.prompt("Chi abita lì? Puoi lasciarlo vuoto."); if (n === null) return; nota = n; }
    try { await segnaLuogoTelematica({ station: dati.station, luogo, tipo, nota }); router.refresh(); } catch (e) { avvisa(erroreSalvando(e), { tipo: "errore" }); }
  };
  const righe = useMemo(() => {
    const f = filtro === "AVVISI" ? dati.righe.filter((r) => r.avvisi.some((a) => !a.info)) : filtro === "USATI" ? dati.righe.filter((r) => r.km >= 1) : filtro === "FERMI" ? dati.righe.filter((r) => r.km < 1) : dati.righe;
    const gravi = (r: RigaGiornata) => r.avvisi.filter((a) => !a.info).length;
    return [...f].sort((a, b) => gravi(b) - gravi(a) || (a.partenza ?? "99").localeCompare(b.partenza ?? "99") || a.targa.localeCompare(b.targa));
  }, [dati.righe, filtro]);
  const rotte = amazon?.filter((r) => r.pacchi > PACCHI_ROTTA) ?? [];
  const km = usati.reduce((a, r) => a + r.km, 0);

  // dal numero al dettaglio: «filtra» mette il filtro della tabella dei furgoni e ci porta; «vai» porta a un'altra sezione della pagina
  const Dato = ({ titolo, valore, nota, guida, filtra, vai: verso }: { titolo: string; valore: string; nota?: string; guida?: { cosa: string; da: string; come?: string; perche?: string }; filtra?: Filtro; vai?: string }) => (
    <div className="card p-3"><div className="text-xs text-slate-500">{titolo}{guida && <Guida {...guida} />}</div>
      {filtra || verso
        ? <button type="button" className="text-xl font-semibold tabular-nums hover:underline" aria-label={`${titolo}: ${valore}. Apri il dettaglio`} onClick={() => { if (filtra) setFiltro(filtra); document.getElementById(verso ?? "tabella-furgoni")?.scrollIntoView({ behavior: "smooth" }); }}>{valore}</button>
        : <div className="text-xl font-semibold tabular-nums">{valore}</div>}
      {nota && <div className="text-xs text-slate-500">{nota}</div>}</div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="input w-auto" value={dati.station} onChange={(e) => vai(e.target.value, dati.giorno)} aria-label="Station">{stations.map((s) => <option key={s}>{s}</option>)}</select>
        <button className="btn-secondary" onClick={() => vai(dati.station, piuGiorni(dati.giorno, -1))} aria-label="Giorno prima">←</button>
        <input type="date" className="input w-auto" value={dati.giorno} max={oggi} onChange={(e) => e.target.value && vai(dati.station, e.target.value)} aria-label="Giorno" />
        <button className="btn-secondary" disabled={dati.giorno >= oggi} onClick={() => vai(dati.station, piuGiorni(dati.giorno, 1))} aria-label="Giorno dopo">→</button>
        <span className="font-medium capitalize">{data(dati.giorno)}</span>
      </div>

      {!dati.scaricato ? (
        <p className="card p-4 text-sm text-slate-700">I dati di questo giorno non ci sono ancora. Si scaricano in <a className="font-semibold text-brand underline" href={`/telematica/mese?mese=${dati.giorno.slice(0, 7)}#scarico`}>Furgoni: il mese</a>, con «Scarica i giorni che mancano».</p>
      ) : (
        <>
          {!dati.definitivo && <p className="text-sm text-amber-700">I dati sono stati presi prima di sera: possono non essere completi.</p>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Dato filtra="USATI" titolo="Furgoni usati" valore={`${usati.length} su ${dati.conTelematica}`} nota={`con il GPS; in tutto ne abbiamo ${dati.inFlotta}`} guida={{ cosa: `Quanti furgoni di ${dati.station} si sono mossi in questo giorno, su tutti quelli che hanno il GPS.`, da: "Il GPS dei furgoni (Targa e FlottaWeb), scaricato ogni notte, e l'elenco dei furgoni del sito.", come: "Un furgone è usato se ha fatto almeno 1 km. «Con il GPS» sono i furgoni della station di cui i portali hanno dato i dati di quel giorno.", perche: "Da confrontare con gli autisti che hanno fatto una rotta: se i numeri sono lontani c'è qualcosa da capire." }} />
            <Dato filtra="USATI" titolo="Km del giorno" valore={n0(km)} nota={usati.length ? `${n0(km / usati.length)} a furgone` : undefined} guida={{ cosa: "I km fatti in tutto dai furgoni usati, e la media a furgone.", da: "Il GPS dei furgoni (Targa e FlottaWeb), scaricato ogni notte.", come: "Somma dei km dei furgoni usati; la media è il totale diviso i furgoni usati. Tocca il numero per i km di ognuno.", perche: "Per vedere quanto ha girato la station in un giorno." }} />
            <Dato vai="rotte-amazon" titolo="Autisti con una rotta" valore={amazon === null ? "…" : amazon.length ? String(rotte.length) : "—"} nota={amazon?.length === 0 ? "mancano i dati di Amazon del giorno" : `con più di ${PACCHI_ROTTA} pacchi`} guida={{ cosa: "Quanti autisti hanno fatto una rotta in questo giorno. Sono autisti, non rotte: si ricavano dai pacchi consegnati.", da: "I file «Addetti alla consegna» di Amazon, o i dati del giro del portale.", come: `Conta gli autisti con più di ${PACCHI_ROTTA} pacchi, come nel controllo delle presenze. Chi ne ha meno ha dato una mano a un collega o era in affiancamento. Tocca il numero per l'elenco.`, perche: "Da confrontare con i furgoni usati." }} />
            <Dato filtra="USATI" titolo="Rotte previste" valore={previste === null ? "—" : String(previste.rotte)} nota={previste === null ? "nessun file di Amazon arriva a questo giorno" : previste.conFurgone === previste.rotte ? "da Amazon" : `${previste.conFurgone} con il furgone, le altre in cargo bike`} guida={{ cosa: "Le rotte che Amazon aveva previsto per questa station in questo giorno.", da: "I file delle rotte previste caricati nel sito: vale il più nuovo che arriva a questo giorno.", come: "Lo stesso conto di «Come va?» e «Rotte fatte». Un festivo vale zero. Le rotte in cargo bike non usano un furgone: quando ci sono, sotto c'è quante ne restano.", perche: "Per vedere se i furgoni usati sono quanti ne servivano. Tocca il numero per l'elenco dei furgoni usati." }} />
            <Dato filtra="AVVISI" titolo="Furgoni da guardare" valore={String(conAvvisi.length)} nota={`${conAvvisi.reduce((a, r) => a + r.avvisi.filter((x) => !x.info).length, 0)} cose da guardare`} guida={{ cosa: "Quanti furgoni hanno almeno una cosa da guardare, e quante sono in tutto.", da: "Il GPS dei furgoni. I posti vengono da quelli conosciuti della station, dalle case dei lavoratori e dall'elenco delle officine.", come: "È da guardare il furgone che non parte dalla base, la sera non è alla base o è a casa di un lavoratore, riparte dopo il rientro, supera i 140 km/h, fa quasi il doppio dei km degli altri, si muove dopo le 22 o prima delle 4, o resta fermo a motore acceso un'ora o più. In officina non conta.", perche: "Sono i furgoni da guardare per primi." }} />
          </div>
          {dati.conTelematica < dati.inFlotta && <p className="text-xs text-slate-500">Il GPS vede solo {dati.conTelematica} dei {dati.inFlotta} furgoni di {dati.station}: quelli usciti possono essere di più.</p>}
          {evidenzia && (scelta
            ? <p className="text-sm text-slate-700">Il furgone <b>{scelta.targa}</b> è qui sotto, già aperto.</p>
            : <p className="text-sm text-amber-700">In questo giorno il GPS non ha visto il furgone {evidenzia} a {dati.station}.</p>)}
          {dati.basi.length > 0 && <p className="text-xs text-slate-500">Da dove partono di solito i furgoni di {dati.station}: {dati.basi.join(" · ")}.</p>}

          <div id="tabella-furgoni" className="flex scroll-mt-28 flex-wrap gap-2 text-sm">
            {([["USATI", `Usati (${usati.length})`], ["AVVISI", `Da guardare (${conAvvisi.length})`], ["FERMI", `Fermi (${dati.righe.length - usati.length})`], ["TUTTI", `Tutti (${dati.righe.length})`]] as [Filtro, string][]).map(([k, nome]) => (
              <button key={k} aria-pressed={filtro === k} className={`btn-secondary ${filtro === k ? "border-brand bg-brand-light text-brand" : ""}`} onClick={() => setFiltro(k)}>{nome}</button>
            ))}
            <span className="self-center"><Guida cosa="La tabella qui sotto: una riga per furgone. Tocca la riga per vedere guide e soste." da="Il GPS dei furgoni (Targa e FlottaWeb), scaricato ogni notte." come="Partenza e rientro sono l'inizio della prima guida e la fine dell'ultima. Le soste contate durano almeno 3 minuti e stanno tra la partenza e il rientro. In cima i furgoni con più cose da guardare, poi per ora di partenza." perche="Per ricostruire la giornata di ogni furgone." /></span>
          </div>

          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500">
                <th className="px-3 py-2">Targa</th><th className="px-2 py-2">Partenza</th><th className="px-2 py-2">Rientro</th><th className="px-2 py-2 text-right">Fuori</th><th className="px-2 py-2 text-right">Km</th><th className="px-2 py-2 text-right">Soste</th><th className="px-2 py-2">Sosta più lunga</th><th className="px-2 py-2 text-right">Velocità massima</th><th className="px-2 py-2 text-right">Rifornimento</th><th className="px-2 py-2">Da guardare</th>
              </tr></thead>
              <tbody>
                {righe.map((r) => (
                  <Fragment key={r.targa}>
                    <tr id={`furgone-${r.targa}`} className={`cursor-pointer scroll-mt-28 border-t border-slate-100 align-top ${r.targa === sceltaTarga ? "bg-amber-50" : "hover:bg-slate-50"}`} onClick={() => setAperta(aperta === r.targa ? null : r.targa)}>
                      <td className={`whitespace-nowrap px-3 py-1.5 font-medium ${r.targa === sceltaTarga ? "border-l-4 border-l-amber-500" : ""}`}>{aperta === r.targa ? "▾" : "▸"} {r.targa}</td>
                      <td className="px-2 py-1.5 tabular-nums">{r.partenza ?? "—"}</td>
                      <td className="px-2 py-1.5 tabular-nums">{r.rientro ?? "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{r.partenza ? oreMinuti(r.fuoriMin) : "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.km >= 1 ? n0(r.km) : "0"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{r.soste ? `${r.soste} · ${oreMinuti(r.sosteMin)}` : "—"}</td>
                      <td className="px-2 py-1.5">{r.sostaLunga ? <>{oreMinuti(r.sostaLunga.min)} <span className="text-slate-500">alle {r.sostaLunga.da}</span></> : "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.velMax ?? "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{r.rifornimenti ? `${r.litri.toLocaleString("it-IT", { useGrouping: "always" })} l` : "—"}</td>
                      <td className="px-2 py-1.5">{r.avvisi.length ? <ul className="flex flex-col gap-0.5">{r.avvisi.map((a) => <li key={a.codice} className={a.info ? "text-slate-600" : "text-amber-800"}>{a.testo}</li>)}</ul> : r.km >= 1 ? <span className="text-emerald-700">Niente</span> : <span className="text-slate-400">Fermo</span>}</td>
                    </tr>
                    {aperta === r.targa && <tr className={`border-t border-slate-100 ${r.targa === sceltaTarga ? "bg-amber-50" : "bg-slate-50"}`}><td colSpan={10} className={`px-3 py-3 ${r.targa === sceltaTarga ? "border-l-4 border-l-amber-500" : ""}`}><Dettaglio r={r} noti={noti} segna={segna} /></td></tr>}
                  </Fragment>
                ))}
                {righe.length === 0 && <tr><td colSpan={10} className="px-3 py-4 text-slate-500">Nessun furgone in questo elenco.</td></tr>}
              </tbody>
              {righe.length > 0 && (() => { const soste = sommaDi(righe, (r) => r.soste), litri = sommaDi(righe, (r) => (r.rifornimenti ? r.litri : 0)), vel = Math.max(0, ...righe.map((r) => r.velMax ?? 0)), segn = sommaDi(righe, (r) => r.avvisi.filter((a) => !a.info).length); return (
                <tfoot><tr className="border-t border-slate-200 font-semibold">
                  <td className="whitespace-nowrap px-3 py-1.5">Totale</td><td className="px-2 py-1.5" colSpan={2}>{quante(righe.length, "furgone", "furgoni")}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{oreMinuti(sommaDi(righe, (r) => (r.partenza ? r.fuoriMin : 0)))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{n0(sommaDi(righe, (r) => (r.km >= 1 ? r.km : 0)))}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{soste ? `${soste} · ${oreMinuti(sommaDi(righe, (r) => (r.soste ? r.sosteMin : 0)))}` : "—"}</td>
                  <td className="px-2 py-1.5"></td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{vel ? `la più alta ${vel}` : "—"}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{litri ? `${litri.toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" })} l` : "—"}</td>
                  <td className="px-2 py-1.5">{quante(segn, "cosa da guardare", "cose da guardare")}</td>
                </tr></tfoot>); })()}
            </table>
          </div>

          {dati.luoghi.length > 0 && (
            <section className="card flex flex-col gap-2 p-4">
              <h2 className="text-base font-semibold">Posti conosciuti di {dati.station}<Guida cosa="I posti segnati a mano per questa station: parcheggi, officine e case di lavoratori." da="Li segni tu dal dettaglio di un furgone, rispondendo alla domanda «Conosci questo posto?»." perche="Un furgone fermo la notte in un nostro parcheggio o in officina non è da guardare; a casa di un lavoratore sì." /></h2>
              <ul className="flex flex-col gap-1 text-sm">
                {dati.luoghi.map((l) => <li key={l.luogo} className="flex flex-wrap items-center gap-2"><span className="w-28 text-slate-500">{l.tipo === "OFFICINA" ? "Officina" : l.tipo === "CASA" ? "Casa di un lavoratore" : "Parcheggio"}</span><span>{l.luogo}{l.nota ? ` · ${l.nota}` : ""}</span><button className="text-xs text-slate-500 underline" onClick={() => segna(l.luogo, "NESSUNO")}>togli</button></li>)}
              </ul>
            </section>
          )}

          <section id="rotte-amazon" className="card flex scroll-mt-28 flex-col gap-2 p-4">
            <h2 className="text-base font-semibold">Autisti di Amazon del giorno<Guida cosa={`Gli autisti di ${dati.station} in questo giorno, ognuno con i suoi pacchi.`} da="I file «Addetti alla consegna» di Amazon, o i dati del giro del portale." come={`Un autista con più di ${PACCHI_ROTTA} pacchi ha fatto una rotta; con meno ha dato una mano a un collega o era in affiancamento. Se è in più file vale l'ultimo caricato.`} perche="Per confrontare le rotte con i furgoni usati: il GPS non dice chi guidava quale furgone." /></h2>
            {amazon === null ? <p className="text-sm text-slate-500">Leggo i dati di Amazon…</p> : amazon.length === 0 ? (
              <p className="text-sm text-slate-600">Mancano i dati di Amazon di {dati.station} per questo giorno: arrivano con il giro del portale, o con il CSV «Addetti alla consegna» caricato in Presenze Amazon.</p>
            ) : (
              <>
                <p className="text-sm text-slate-600">{rotte.length} autisti con una rotta, {amazon.length - rotte.length} con pochi pacchi (un aiuto a un collega o un affiancamento). Chi guidava quale furgone non lo so.</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">{amazon.map((d) => <span key={d.driverId} className={d.pacchi > PACCHI_ROTTA ? "" : "text-slate-500"}>{d.nome} · {d.pacchi} pacchi</span>)}</div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Dettaglio({ r, noti, segna }: { r: RigaGiornata; noti: Set<string>; segna: (luogo: string, tipo: "PARCHEGGIO" | "OFFICINA" | "CASA") => void }) {
  const ignoti = [...new Set([r.finisceA, r.parteDa].filter((l): l is string => !!l && !noti.has(l)))];
  if (!r.tappe.length) return <p className="text-sm text-slate-600">Per questo furgone il portale non dà il dettaglio di guide e soste{r.km >= 1 ? "" : ": è rimasto fermo"}.</p>;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-700">
        <span>Guida: <b>{oreMinuti(r.guidaMin)}</b></span><span>Fermo a motore acceso: <b>{oreMinuti(r.fermoAccesoMin)}</b></span>

        {r.parteDa && <span>Parte da: <b>{r.parteDa}</b></span>}{r.finisceA && <span>La sera è in: <b>{r.finisceA}</b></span>}
      </div>
      {r.rifornimenti > 0 && (
        <div className="text-slate-700">
          <b>Rifornimenti: {r.litri.toLocaleString("it-IT", { useGrouping: "always" })} litri</b>
          {r.rifDett?.length ? (
            <ul className="mt-0.5 flex flex-col">{r.rifDett.map((x, i) => <li key={i}><span className="tabular-nums">{x.ora || "ora non nota"}</span> · {x.litri.toLocaleString("it-IT", { useGrouping: "always" })} litri{x.dove ? <span className="text-slate-500"> · {x.dove}</span> : null}</li>)}</ul>
          ) : <span className="text-slate-500">. Ora e posto si scaricano in «Furgoni: il mese», con «Scarica ora, luogo e coordinate…».</span>}
        </div>
      )}
      {ignoti.map((l) => (
        <div key={l} className="flex flex-wrap items-center gap-2 text-slate-700">
          <span>Conosci <b>{l}</b>?</span>
          <button className="btn-secondary py-0.5 px-2 text-xs" onClick={() => segna(l, "PARCHEGGIO")}>È un nostro parcheggio</button>
          <button className="btn-secondary py-0.5 px-2 text-xs" onClick={() => segna(l, "OFFICINA")}>È un&apos;officina</button>
          <button className="btn-secondary py-0.5 px-2 text-xs" onClick={() => segna(l, "CASA")}>È casa di un lavoratore</button>
        </div>
      ))}
      <ol className="flex flex-col">
        {r.tappe.map((t, i) => (
          <li key={i} className="flex gap-3 border-l-2 py-0.5 pl-3" style={{ borderColor: t.t === "G" ? "#059669" : "#cbd5e1" }}>
            <span className="w-24 shrink-0 tabular-nums text-slate-600">{t.da}–{t.a}</span>
            <span className={t.t === "G" ? "font-medium" : "text-slate-600"}>{t.t === "G" ? `Guida, ${t.km.toLocaleString("it-IT", { useGrouping: "always" })} km` : `Fermo ${oreMinuti(durataMin(t))}`}{t.dove ? <span className="font-normal text-slate-500"> · {t.t === "G" ? "arriva in " : ""}{t.dove}</span> : null}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
