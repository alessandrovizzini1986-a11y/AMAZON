import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Riquadro } from "@/components/panoramica/Pezzi";
import { BarreClassifica, LineeSerie, ScaricaExcel, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { Fascia, LegendaFascia, OreFascia, estremi } from "@/components/gls/Fascia";
import { requirePenaliGls } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { oggiRoma } from "@/lib/portale-sync/server";
import { datiAutista, gpsAutista } from "@/lib/gls/autistiKpi";
import { datiZonaPersona, datiZone } from "@/lib/gls/zone";
import { datiMappaZone, vedeMappaZone } from "@/lib/gls/mappaZone";
import { indirizzoZona, zonaScritta } from "@/domain/gls/zone";
import { livello } from "@/domain/gls/chiInZona";
import { COME_MAPPA, frasePersonaZone } from "../../zone/sintesi";
import { MappaColori } from "../../zone/MappaColori";
import { COLORE_GIORNATE } from "../../zone/mappa";
import { settimanaScritta } from "@/lib/mesi";
import { NOME_GRUPPO } from "@/domain/gls/controllo";
import { durataScritta, hhmm, type GiornataTipo } from "@/domain/gls/giornataTipo";
import { tipoGps } from "@/domain/gls/gpsGiornata";
import { SETTIMANE_GRAFICO, SETTIMANE_SCELTE, chiDaIndirizzo, indirizzoAutista, motiviInVista, quota, senzaMotivo } from "@/domain/gls/autistiKpi";
import { corta, giornate, num, pct, punti, rispettoAltri, rispostaAutista } from "../sintesi";
import { FasciaGps, Telematica } from "./Telematica";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Scheda autista GLS — FleetDSP" };

const TONO = { ok: "border-ok bg-ok-soft", guarda: "border-warn bg-warn-soft", neutro: "border-line bg-surface-raised" };

/** La scheda di un autista di GLS (titolare 28/12/2026: «per ogni autista anche il grafico della giornata tipo»). */
export default async function SchedaAutistaGls({ params, searchParams }: { params: Promise<{ chi: string }>; searchParams: Promise<{ sett?: string }> }) {
  const user = await requirePenaliGls(), nomeMezzo = (g: keyof typeof NOME_GRUPPO) => (g === "NON ABBINATO" ? "Mezzo non conosciuto" : NOME_GRUPPO[g]), chi = chiDaIndirizzo(decodeURIComponent((await params).chi)), sp = await searchParams, sett = SETTIMANE_SCELTE.find((x) => String(x) === sp.sett) ?? 4;
  const [d, zp] = chi ? await Promise.all([datiAutista(chi, oggiRoma(), sett), datiZonaPersona().catch(() => undefined)]) : [null, null];
  if (!chi || !d) notFound();
  // la telematica si legge solo per chi la può vedere: agli altri non arriva nemmeno il fatto che c'è
  const vede = !!user.superAdmin || can(user, "gls.telematica"), gps = vede ? await gpsAutista(chi, d.periodo.dal, d.periodo.al).catch((e) => { console.error("[scheda autista GLS]", e); return null; }) : null, tg = gps && tipoGps(gps);
  // in quali zone va: le ultime otto settimane, come in «Zone di GLS»
  const dove = await (async () => {
    if (!vedeMappaZone(user)) return null;
    const z = await datiZone(8), m = z && (await datiMappaZone(z.dal, z.al));
    if (!z || !m) return null;
    const giorni = new Map(z.zone.flatMap((y) => { const q = y.presenze.find((k) => k.chi === chi); return q ? [[y.codice, q.giorni] as const] : []; })), nomi = new Map(z.zone.map((y) => [y.codice, y.nome]));
    const forme = m.zone.map(({ codice, anelli, centro }) => { const n = giorni.get(codice) ?? 0, l = livello(n); return { codice, anelli, centro, livello: l, titolo: zonaScritta(codice, nomi.get(codice) ?? null), tinta: COLORE_GIORNATE[l].tinta, spenta: !n, riga: n ? giornate(n) : "nessuna giornata", href: `${indirizzoZona(codice)}?sett=8` }; });
    return { dal: z.dal, al: z.al, zone: [...giorni].sort((y, k) => k[1] - y[1]), forme, legenda: Object.entries(COLORE_GIORNATE).map(([k, y]) => ({ ...y, quanti: forme.filter((f) => f.livello === k).length })).filter((y) => y.quanti) };
  })().catch((e) => { console.error("[scheda autista GLS] mappa", e); return null; });
  const x = d.riga, c = d.cruscotto, p = d.periodo, noto = x?.gruppo !== "NON ABBINATO", metro = x ? c.metro[x.gruppo] ?? null : null, r = rispostaAutista(d.nome, x, metro, sett, noto), mezzo = x ? nomeMezzo(x.gruppo) : "Tutti i mezzi";
  const pill = (on: boolean) => `inline-flex min-h-[40px] items-center rounded-full border px-4 text-[14px] font-semibold ${on ? "border-brand bg-brand text-white" : "border-line bg-surface-raised"}`;
  const tutti = new Map(c.settimane.map((s) => [s.settimana, s])), sue = new Map(d.settimane.map((s) => [s.settimana, s])), sett26 = c.settimane, q = (a?: { consegnate: number; affidate: number }) => { const y = a ? quota(a.consegnate, a.affidate) : null; return y === null ? null : y * 100; };
  const motivi = motiviInVista(d.motivi), stampe = d.rotte.filter((y) => y.motivi).length, mancate = motivi.reduce((s, m) => s + m.quanti, 0), tuttiMotivi = Object.values(c.motivi).reduce((s, m) => s + m, 0);
  const t = d.tipo, u = d.tipoAltri, { da, a } = estremi([t, u], tg ? [tg.parte, tg.rientra] : []);
  const righeOrari: [string, (y: GiornataTipo) => string][] = [["Arriva", (y) => hhmm(y.orari.e1)], ["Parte", (y) => hhmm(y.orari.u1)], ["Prima consegna", (y) => hhmm(y.orari.primaConsegna)], ["Metà delle consegne", (y) => hhmm(y.orari.metaConsegne)], ["Fine consegne", (y) => hhmm(y.orari.fineConsegne)], ["Rientra", (y) => hhmm(y.orari.e2)], ["Chiude", (y) => hhmm(y.orari.u2)], ["Carico in magazzino", (y) => durataScritta(y.caricoMin)], ["In giro", (y) => durataScritta(y.inGiroMin)], ["Giornata intera", (y) => durataScritta(y.giornataMin)]];
  const fasce = t && u ? [...new Set([...t.fasceConsegne, ...u.fasceConsegne].map((f) => f.minuti))].filter((m) => m >= da - 60 && m <= a + 60).sort((y, z) => y - z) : [], parte = (y: GiornataTipo, m: number) => (y.fasceConsegne.length ? (y.fasceConsegne.find((f) => f.minuti === m)?.quota ?? 0) * 100 : null);
  const orari = new Map(d.giornate.map((g) => [`${g.data}|${g.pda}`, g])), giorni = [...d.rotte].reverse(), somma = (f: (y: (typeof giorni)[number]) => number) => giorni.reduce((s, y) => s + f(y), 0), penali = d.penali, confronto = noto && x ? mezzo : "Tutti i mezzi", storto = !!t && ((t.orari.fineConsegne !== null && t.orari.e2 !== null && t.orari.fineConsegne > t.orari.e2 + 5) || (t.orari.primaConsegna !== null && t.orari.u1 !== null && t.orari.primaConsegna < t.orari.u1 - 5));
  const numeri: [string, string, string, string][] = x ? [
    ["Pacchi consegnati", pct(x.resa), x.primaResa === null ? `nessuna giornata nelle ${sett} settimane prima` : `${punti(x.resa, x.primaResa)}, prima ${pct(x.primaResa)}`, "#andamento"],
    ["Ritiri fatti", pct(quota(x.ritiriFatti, x.ritiri)), x.ritiri ? `${num(x.ritiriFatti)} su ${num(x.ritiri)}` : "nessun ritiro", "#giorni"],
    ["Rispetto agli altri", rispettoAltri(x.inPiu), noto ? "pacchi riportati, contro chi guida lo stesso mezzo" : "pacchi riportati, contro tutti: non so che mezzo guida", "#motivi"],
    ["Senza un motivo", x.conStampa ? num(x.senzaMotivo) : "—", x.conStampa ? `in ${giornate(x.conStampa)}` : "mancano le stampe", "#motivi"],
    ["Consegne all'ora", num(x.allOra, 1), "tra partenza e rientro", "#giornata"],
    [`Penali, ${SETTIMANE_GRAFICO} settimane`, penali === null ? "—" : num(penali.length), penali === null ? "non si leggono adesso" : penali.length ? `${num(penali.reduce((s, y) => s + y.euro, 0), 2)} €` : "nessuna trovata, per ora", "#penali"],
  ] : [];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/cruscotto" title={d.nome} subtitle={x ? `${mezzo} · ${giornate(x.giornate)} e ${num(x.affidate)} pacchi, dal ${corta(p.dal)} al ${corta(p.al)}.` : `Dal ${corta(p.dal)} al ${corta(p.al)}.`} backHref={`/gls/cruscotto?sett=${sett}#autisti`} backLabel="Tutti gli autisti" />
      <nav aria-label="Periodo" className="flex flex-wrap gap-2">{SETTIMANE_SCELTE.map((s) => <Link key={s} href={`${indirizzoAutista(chi)}?sett=${s}`} scroll={false} aria-current={s === sett ? "page" : undefined} className={pill(s === sett)}>{s} settimane</Link>)}</nav>
      <section id="risposta" className={`rounded-card border-l-4 px-4 py-3 ${TONO[r.tono]}`}>
        <h2 className="text-[14px] font-semibold text-ink-muted">Migliora?</h2>
        <p className="mt-0.5 text-[19px] font-semibold leading-snug">{r.testo}<Guida cosa="Se la sua resa sale o scende davvero." da="Mandato di GLS e log giornaliero." come={`Ultime ${sett} settimane contro le ${sett} prima. Serve un cambio di almeno un punto, e più grande delle sue solite oscillazioni. Servono sei giornate in tutti e due i periodi.`} perche="La resa di una persona balla molto da un giorno all'altro: senza questa regola quasi tutti sembrerebbero cambiati." /></p>
        {d.altroContratto.length > 0 && <p className="mt-1 text-[14px] text-ink-muted">C&apos;è un&apos;altra scheda con lo stesso nome, di solito la stessa persona con un altro contratto: {d.altroContratto.map((k, i) => <span key={k}>{i > 0 && ", "}<Link href={`${indirizzoAutista(k)}?sett=${sett}`} className="font-semibold text-brand underline">aprila</Link></span>)}.</p>}
        {x && x.inPiu >= 1 && <p className="mt-1 text-[14px] text-ink-muted">Prima di parlarne guarda i motivi.</p>}
        {zp && <p className="mt-1 text-[14px] text-ink-muted">{frasePersonaZone(zp.persone.find((y) => y.chiave === chi))} <Link href="/gls/zone#zona-o-persona" className="font-semibold text-brand underline">Come lo so</Link></p>}
      </section>

      {numeri.length > 0 && <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{numeri.map(([k, v, s, h]) => <a key={k} href={h} className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">{k}</span><span className="text-[26px] font-bold leading-tight tabular-nums">{v}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{s}</span></a>)}</div>}

      <Riquadro id="andamento" domanda="Com'è andata, settimana per settimana?" risposta="In blu la sua resa, in grigio quella di tutti gli autisti insieme. Dove la linea si ferma, nel log non risulta in giro.">
        <LineeSerie formato="pct" descrizione={`Pacchi consegnati da ${d.nome} e da tutti, settimana per settimana`} periodi={sett26.map((s, i) => ({ chiave: s.settimana, etichetta: i % 4 === 0 ? corta(s.dal) : "", stretta: i % 8 === 0 ? corta(s.dal) : "", nome: settimanaScritta(s.settimana, s.dal, s.al) }))}
          serie={[{ nome: d.nome, colore: COLORI.blu, valori: sett26.map((s) => q(sue.get(s.settimana))) }, { nome: "Tutti gli autisti", colore: COLORI.grigio, valori: sett26.map((s) => q(tutti.get(s.settimana))) }]} />
        <VediNumeri file={`GLS ${d.nome} settimane`} colonne={["Settimana", "Giornate", "Pacchi affidati", "Consegnati", "Consegnati %", "Tutti %"]} formati={[null, "numero", "numero", "numero", "pct", "pct"]} righe={sett26.map((s) => { const y = sue.get(s.settimana); return [settimanaScritta(s.settimana, s.dal, s.al), y?.giorni ?? 0, y?.affidate ?? null, y?.consegnate ?? null, q(y), q(s)]; })}
          totale={(() => { const y = d.settimane.reduce((o, s) => ({ g: o.g + s.giorni, affidate: o.affidate + s.affidate, consegnate: o.consegnate + s.consegnate }), { g: 0, affidate: 0, consegnate: 0 }); return ["Totale", y.g, y.affidate, y.consegnate, q(y), null]; })()} />
      </Riquadro>

      {dove && dove.zone.length > 0 && <section id="dove" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">In quali zone va?<Guida cosa="Le zone in cui è uscito questo autista, e quante volte." da="Log giornaliero di GLS per le zone, giri di Bettermile per i confini." come={`${COME_MAPPA} «La conosce bene» = almeno 15 giornate, «ci sa andare» = almeno 5.`} perche="Per vedere se le sue zone sono vicine, e dove può dare una mano." /></h2>
        <p className="mb-3 mt-1 text-[15px]">{dove.zone.length === 1 ? "Una zona sola" : `${dove.zone.length} zone`} dal {corta(dove.dal)} al {corta(dove.al)}: {dove.zone.slice(0, 5).map(([k, n]) => `${k} (${n})`).join(", ")}{dove.zone.length > 5 ? ` e altre ${dove.zone.length - 5}` : ""}. Tra parentesi le giornate.</p>
        {dove.forme.length > 0 && <MappaColori forme={dove.forme} legenda={dove.legenda} invito="Tocca una zona per vedere quante giornate ci ha fatto." attorno={dove.zone.map(([k]) => k)} />}
      </section>}

      <section id="giornata" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">La sua giornata tipo<Guida cosa="A che ora di solito arriva, parte, consegna e rientra, accanto a chi guida lo stesso tipo di mezzo." da="Log giornaliero di GLS e ora di ogni esito nelle stampe di consegne e ritiri." come="Ogni orario è quello di mezzo delle sue giornate, da lunedì a venerdì. Fine consegne = quando ha chiuso il 95% degli esiti. I ritiri si contano solo se la zona quel giorno era solo sua." perche="Dice se parte tardi, se finisce presto o se allunga il giro." /></h2>
        {!t ? <p className="mt-1 text-[15px]">Non lo so: nel periodo non ci sono giornate da lunedì a venerdì con log o stampe.</p> : <>
          <p className="mb-3 mt-1 text-[15px]">{t.orari.u1 !== null ? <>Arriva alle <b>{hhmm(t.orari.e1)}</b> e parte alle <b>{hhmm(t.orari.u1)}</b>.</> : "Nel log mancano i suoi orari."}{t.orari.primaConsegna !== null && <> Prima consegna alle <b>{hhmm(t.orari.primaConsegna)}</b>, finisce alle <b>{hhmm(t.orari.fineConsegne)}</b>.</>}{t.orari.e2 !== null && <> Rientra alle <b>{hhmm(t.orari.e2)}</b>.</>}</p>
          {storto && <p className="-mt-1 mb-3 rounded-control bg-warn-soft px-3 py-2 text-[14px] text-warn">Il log e le stampe non tornano tra loro: gli esiti delle consegne cadono fuori dagli orari scritti nel log. Uno dei due è sbagliato.</p>}
          <LegendaFascia />
          <div className="flex flex-col gap-3">
            {([[d.nome, t, giornate(t.giornate)], ...(u ? [[confronto, u, giornate(u.giornate)]] : [])] as [string, GiornataTipo, string][]).map(([nome, y, sotto]) => <div key={nome} className="grid grid-cols-1 items-center gap-1 md:grid-cols-[190px_1fr]"><div className="text-sm"><b>{nome}</b> <span className="text-xs text-ink-muted">· {sotto}</span></div><Fascia t={y} da={da} a={a} nome={nome} /></div>)}
            {tg && tg.giorni > 0 && <div className="grid grid-cols-1 items-center gap-1 md:grid-cols-[190px_1fr]"><div className="text-sm"><b>Dalla telematica</b> <span className="text-xs text-ink-muted">· {giornate(tg.giorni)}</span></div><FasciaGps t={tg} da={da} a={a} /></div>}
            <div className="grid grid-cols-1 md:grid-cols-[190px_1fr]" aria-hidden><span /><OreFascia da={da} a={a} /></div>
          </div>
          {fasce.length >= 2 && <div className="mt-5"><h3 className="mb-1 text-[16px] font-semibold">Quando consegna, mezz&apos;ora per mezz&apos;ora</h3><LineeSerie formato="pct" daZero differenza={false} descrizione={`Quota delle consegne per mezz'ora, ${d.nome} e chi guida lo stesso mezzo`} periodi={fasce.map((m) => ({ chiave: String(m), etichetta: m % 60 === 0 ? hhmm(m).slice(0, 2) : "", stretta: m % 120 === 0 ? hhmm(m).slice(0, 2) : "", nome: `dalle ${hhmm(m)} alle ${hhmm(m + 30)}` }))} serie={[{ nome: d.nome, colore: COLORI.blu, valori: fasce.map((m) => parte(t, m)) }, { nome: confronto, colore: COLORI.grigio, valori: fasce.map((m) => parte(u!, m)) }]} /></div>}
          {u && <div className="mt-3"><Esplodi dentro id="orari" titolo="Tutti gli orari, uno per uno" riassunto={`Giornata intera: ${durataScritta(t.giornataMin)}, gli altri ${durataScritta(u.giornataMin)}`}><div className="overflow-x-auto"><table className="table-base text-[14px]" data-tabella="larga" data-tabella-intera><thead><tr><th>Orario</th><th className="text-right">{d.nome}</th><th className="text-right">{confronto}</th></tr></thead><tbody>{righeOrari.map(([k, f]) => <tr key={k}><td>{k}</td><td className="text-right font-semibold tabular-nums">{f(t)}</td><td className="text-right tabular-nums text-ink-muted">{f(u)}</td></tr>)}</tbody></table></div></Esplodi></div>}
        </>}
      </section>

      {vede && (gps && tg ? <Telematica gps={gps} tipo={tg} uscite={new Set(d.rotte.map((y) => y.data)).size} /> : <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">In questo momento non riesco a leggere la telematica: ricarica la pagina.</p>)}

      {x && <Riquadro id="motivi" domanda="Perché riporta indietro i pacchi?" risposta={!stampe ? "Mancano le stampe delle consegne di quei giorni: non so i motivi." : mancate ? `${num(mancate)} pacchi non consegnati, per motivo. Accanto la sua quota e quella di tutti.` : `Nessun pacco riportato, nelle stampe di ${giornate(stampe)}.`}>
        {mancate > 0 && <BarreClassifica nomeSopra formato="numero" descrizione={`Pacchi non consegnati da ${d.nome}, per motivo`} righe={motivi.map((m) => ({ nome: m.nome, valore: m.quanti, dopo: `${pct(quota(m.quanti, mancate))}${m.id ? `, tutti ${pct(quota(c.motivi[m.id] ?? 0, tuttiMotivi))}` : ""}` }))} />}
      </Riquadro>}

      <section id="penali" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Penali nate nelle sue giornate<Guida cosa="Le penali di GLS su una spedizione o un ritiro che quel giorno era sul suo palmare." da="Mandati e stampe di GLS." come="Si cerca il numero scritto nella penale nelle stampe: dice il giorno e il palmare. Per i ritiri il palmare viene dalla zona, se quel giorno era di uno solo. Il log dice chi lo aveva." perche="Sono un fatto da capire insieme, non una colpa: alcune GLS le scrive per sbaglio." /></h2>
        {d.penali === null ? <p className="mt-1 text-[15px] text-warn">In questo momento non riesco a leggerle: ricarica la pagina.</p> : !d.penali.length ? <p className="mt-1 text-[15px]">Nessuna trovata nelle ultime {SETTIMANE_GRAFICO} settimane. Le penali arrivano uno o due mesi dopo: le ultime mancano ancora.</p> : <>
          <p className="mb-2 mt-1 text-[15px]">Nelle ultime {SETTIMANE_GRAFICO} settimane. Le penali arrivano uno o due mesi dopo: le ultime mancano ancora.</p>
          <div className="overflow-x-auto"><table className="table-base text-[14px]"><thead><tr><ThSpiegato cosa="Il giorno vero: quello della stampa, non quello del mandato.">Giorno</ThSpiegato><th>Penale</th><ThSpiegato cosa="La spedizione o il ritiro, com'è scritto nella penale.">Numero</ThSpiegato><th className="text-right">Euro</th></tr></thead><tbody>{d.penali.map((y, i) => <tr key={`${y.numero}${i}`}><td className="whitespace-nowrap">{corta(y.giorno)}</td><td>{y.causale.charAt(0) + y.causale.slice(1).toLowerCase()}</td><td className="font-mono text-xs">{y.numero}</td><td className="text-right tabular-nums">{num(y.euro, 2)}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td colSpan={3}>Totale, {d.penali.length}</td><td className="text-right tabular-nums">{num(d.penali.reduce((s, y) => s + y.euro, 0), 2)}</td></tr></tfoot></table></div></>}
      </section>

      <Esplodi id="giorni" titolo="Giorno per giorno" riassunto={giorni.length ? `${giorni.length === 1 ? "Una giornata" : `${giorni.length} giornate`}: pacchi, ritiri e orari, da scaricare anche in Excel` : "Nessuna uscita in questo periodo"}>
        <div className="flex justify-end">
          {giorni.length > 0 && <ScaricaExcel file={`GLS ${d.nome} ${p.dal} ${p.al}`} colonne={["Giorno", "Palmare", "Mezzo", "Pacchi affidati", "Consegnati", "Consegnati %", "Senza un motivo", "Ritiri", "Ritiri fatti", "Parte", "Fine consegne", "Rientra"]} formati={[null, null, null, "numero", "numero", "pct", "numero", "numero", "numero", null, null, null]}
            righe={giorni.map((y) => { const o = orari.get(`${y.data}|${y.pda}`); return [`${corta(y.data)}/${y.data.slice(0, 4)}`, `PDA ${y.pda}`, nomeMezzo(y.gruppo), y.affidate, y.consegnate, y.affidate ? (y.consegnate / y.affidate) * 100 : null, senzaMotivo(y.motivi), y.ritiriFatti + y.ritiriNon, y.ritiriFatti, hhmm(o?.u1), hhmm(o?.fineConsegne), hhmm(o?.e2)]; })}
            totale={["Totale", "", "", somma((y) => y.affidate), somma((y) => y.consegnate), somma((y) => y.affidate) ? (somma((y) => y.consegnate) / somma((y) => y.affidate)) * 100 : null, somma((y) => senzaMotivo(y.motivi) ?? 0), somma((y) => y.ritiriFatti + y.ritiriNon), somma((y) => y.ritiriFatti), null, null, null]} />}</div>
        {giorni.length > 0 && <div className="mt-2 overflow-x-auto"><table className="table-base text-[14px] [&_td]:whitespace-nowrap" data-tabella="larga">
          <thead><tr><th>Giorno</th><th className="text-right">Palmare</th><ThSpiegato className="text-right" cosa="Pacchi affidati." da="Mandato.">Pacchi</ThSpiegato><ThSpiegato className="text-right" cosa="Consegnati su affidati." da="Mandato.">Consegnati</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi tornati senza un motivo del cliente. «—» = manca la stampa." da="Stampa delle consegne.">Senza motivo</ThSpiegato><th className="text-right">Ritiri fatti</th><ThSpiegato className="text-right" cosa="Ora di partenza." da="Log giornaliero.">Parte</ThSpiegato><ThSpiegato className="text-right" cosa="Quando ha chiuso il 95% degli esiti." come="Gli ultimi esiti spesso si chiudono in sede: contarli allungherebbe la giornata." da="Stampa delle consegne.">Fine consegne</ThSpiegato><ThSpiegato className="text-right" cosa="Ora di rientro." da="Log giornaliero.">Rientra</ThSpiegato></tr></thead>
          <tbody>{giorni.map((y) => { const o = orari.get(`${y.data}|${y.pda}`); return <tr key={`${y.data}${y.pda}`}><td className="whitespace-nowrap">{corta(y.data)}</td><td className="text-right tabular-nums">{y.pda}</td><td className="text-right tabular-nums">{num(y.affidate)}</td><td className="text-right tabular-nums">{pct(quota(y.consegnate, y.affidate))}</td><td className="text-right tabular-nums">{num(senzaMotivo(y.motivi))}</td><td className="text-right tabular-nums">{y.ritiriFatti} su {y.ritiriFatti + y.ritiriNon}</td><td className="text-right tabular-nums">{hhmm(o?.u1)}</td><td className="text-right tabular-nums">{hhmm(o?.fineConsegne)}</td><td className="text-right tabular-nums">{hhmm(o?.e2)}</td></tr>; })}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale, {giorni.length}</td><td /><td className="text-right tabular-nums">{num(somma((y) => y.affidate))}</td><td className="text-right tabular-nums">{pct(quota(somma((y) => y.consegnate), somma((y) => y.affidate)))}</td><td className="text-right tabular-nums">{num(somma((y) => senzaMotivo(y.motivi) ?? 0))}</td><td className="text-right tabular-nums">{somma((y) => y.ritiriFatti)} su {somma((y) => y.ritiriFatti + y.ritiriNon)}</td><td /><td /><td /></tr></tfoot>
        </table></div>}
      </Esplodi>
    </div>
  );
}
