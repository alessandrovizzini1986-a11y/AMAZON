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
import { fmtDate } from "@/lib/format";
import { settimanaScritta } from "@/lib/mesi";
import { datiZona, datiZonaPersona } from "@/lib/gls/zone";
import { durataScritta, hhmm } from "@/domain/gls/giornataTipo";
import { SETTIMANE_GRAFICO, indirizzoAutista, motiviInVista, quota } from "@/domain/gls/autistiKpi";
import { MIN_GIORNATE_RUOLO, zonaDaIndirizzo, zonaScritta } from "@/domain/gls/zone";
import { corta, giornate, num, pct } from "../../cruscotto/sintesi";
import { datiMappaZone, vedeMappaZone } from "@/lib/gls/mappaZone";
import { CorreggiZona } from "../Correggi";
import { MappaZone } from "../MappaZone";
import { conVicine, quotaPrivati, zoneInMappa } from "../mappa";
import { COME_MAPPA, NOTA_USO, SETTIMANE_ZONE, TIPO_SCRITTO, fraseZonaDifficile, rispostaZona } from "../sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Zona di GLS — FleetDSP" };

/** Una zona di GLS: chi ci va, con che mezzo, a che ora, come va (titolare 30/12/2026). */
export default async function ZonaGls({ params, searchParams }: { params: Promise<{ z: string }>; searchParams: Promise<{ sett?: string }> }) {
  const user = await requirePenaliGls();
  const codice = zonaDaIndirizzo(decodeURIComponent((await params).z)), sp = await searchParams, sett = SETTIMANE_ZONE.find((x) => String(x) === sp.sett) ?? 8, [s, zp] = codice ? await Promise.all([datiZona(codice, sett), datiZonaPersona().catch(() => undefined)]) : [null, null];
  if (!codice || !s) notFound();
  const { d, zona: z } = s, v = z.volumi, nome = (k: string) => d.nomi[k] ?? "Nome non trovato", motivi = motiviInVista(s.motivi, 6), mancate = motivi.reduce((t, m) => t + m.quanti, 0), t = s.tipo, { da, a } = estremi([t]), giorniMezzi = s.mezzi.reduce((x, m) => x + m.giorni, 0);
  const pill = (on: boolean) => `inline-flex min-h-[40px] items-center rounded-full border px-4 text-[14px] font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised"}`, q = (x?: { consegnate: number; affidate: number }) => { const y = x ? quota(x.consegnate, x.affidate) : null; return y === null ? null : y * 100; };
  const resaTutte = quota([...s.tutte.values()].reduce((x, y) => x + y.consegnate, 0), [...s.tutte.values()].reduce((x, y) => x + y.affidate, 0));
  const numeri: [string, string, string, string][] = [
    ["Pacchi consegnati", pct(quota(v.consegnate, v.affidate)), `tutte le zone ${pct(resaTutte)}`, "#andamento"],
    ["Pacchi per giro", num(quota(v.affidate, v.rotte)), `${num(v.affidate)} in ${num(v.rotte)} giri`, "#andamento"],
    ["Ritiri fatti", pct(quota(v.ritiriFatti, v.ritiri)), v.ritiri ? `${num(v.ritiriFatti)} su ${num(v.ritiri)}` : "nessun ritiro", "#chi"],
    ["Autisti diversi", num(z.presenze.length), `in ${z.giorni} ${z.giorni === 1 ? "giorno" : "giorni"}`, "#chi"],
    ["Parte e rientra", `${hhmm(t ? t.orari.u1 : z.parte)} · ${hhmm(t ? t.orari.e2 : z.rientra)}`, `tutte le zone ${hhmm(s.tutteOrari.parte)} · ${hhmm(s.tutteOrari.rientra)}`, "#giornata"],
    [`Penali, ${SETTIMANE_GRAFICO} settimane`, z.penali ? num(z.penali.quante) : "—", z.penali ? (z.penali.quante ? `${num(z.penali.euro, 2)} €` : "nessuna trovata, per ora") : "non si leggono adesso", "#penali"],
  ];
  const colTot = { giorni: s.chi.reduce((x, c) => x + c.giorni, 0), rotte: s.chi.reduce((x, c) => x + c.volumi.rotte, 0), aff: s.chi.reduce((x, c) => x + c.volumi.affidate, 0), cons: s.chi.reduce((x, c) => x + c.volumi.consegnate, 0), rit: s.chi.reduce((x, c) => x + c.volumi.ritiri, 0), ritF: s.chi.reduce((x, c) => x + c.volumi.ritiriFatti, 0) };
  const mappa = vedeMappaZone(user) ? await datiMappaZone(d.dal, d.al).catch((e) => { console.error("[mappa zone GLS]", e); return undefined; }) : null, inMappa = mappa ? conVicine(zoneInMappa(mappa.zone, d.zone, nome, sett, mappa.dentro), z.codice) : [];
  const scelte = [...d.persone.map((p) => p.chi), ...(z.titolare && !d.persone.some((p) => p.chi === z.titolare!.chi) ? [z.titolare.chi] : [])].map((chi) => ({ chi, nome: nome(chi) })).sort((x, y) => x.nome.localeCompare(y.nome, "it"));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/zone" title={`Zona ${zonaScritta(z.codice, z.nome)}`} subtitle={`Dal ${corta(d.dal)} al ${corta(d.al)}, dal log e dai mandati di GLS.`} backHref={`/gls/zone?sett=${sett}#zone`} backLabel="Tutte le zone" />
      <nav aria-label="Periodo" className="flex flex-wrap gap-2">{SETTIMANE_ZONE.map((x) => <Link key={x} href={`/gls/zone/${z.codice}?sett=${x}`} scroll={false} aria-current={x === sett ? "page" : undefined} className={pill(x === sett)}>{x} settimane</Link>)}</nav>

      <section id="risposta" className="rounded-card border-l-4 border-line bg-surface-raised px-4 py-3">
        <h2 className="text-[14px] font-semibold text-ink-muted">Chi è il titolare?</h2>
        <p className="mt-0.5 text-[19px] font-semibold leading-snug">{rispostaZona(z, nome)}<Guida cosa="La persona che va in questa zona quasi sempre." da="Log giornaliero di GLS." come={`Almeno il ${num(d.soglie.titolare)}% dei giorni in cui la zona è uscita, e almeno ${MIN_GIORNATE_RUOLO}. Quello scritto a mano vince.`} perche="Nessun file di GLS lo dice." /></p>
        <p className="mt-1.5 text-[15px]">{zp === undefined ? "Se la zona è difficile non riesco a leggerlo adesso." : fraseZonaDifficile(zp?.zone.find((x) => x.chiave === z.codice))} <Link href="/gls/zone#zona-o-persona" className="font-semibold text-brand underline">Come lo so</Link></p>
        <p className="mt-1 text-[14px] text-ink-muted">{z.scelta?.titolare ? `Deciso da ${z.scelta.da} il ${fmtDate(z.scelta.il)}.` : "Calcolato dal sito: "}{!z.scelta?.titolare && <a href="#correggi" className="font-semibold text-brand underline">se non è giusto correggilo</a>}{!z.scelta?.titolare && "."} {NOTA_USO}</p>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{numeri.map(([k, val, sotto, h]) => <a key={k} href={h} className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">{k}</span><span className="text-[24px] font-bold leading-tight tabular-nums">{val}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{sotto}</span></a>)}</div>

      {mappa !== null && <section id="mappa" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Cosa c&apos;è dentro la zona?<Guida cosa="Dove si consegna di più, dove si torna indietro, se sono privati o aziende." da="I giri letti da Bettermile, e la zona scritta nel log di quel giorno." come={COME_MAPPA} perche="Per preparare chi ci va la prima volta, e per capire dove si perdono le consegne." /></h2>
        {mappa === undefined ? <p className="mt-1 text-[15px]">Non riesco a leggere la mappa adesso. Ricarica la pagina.</p> : !inMappa.length ? <p className="mt-1 text-[15px]">Non lo so ancora: qui ho visto poche consegne, o ci va più spesso un&apos;altra zona.</p> : <>
          <MappaZone zone={inMappa} privati={quotaPrivati(mappa.dentro)} fissa={z.codice} />
          <p className="mt-2 text-[14px] text-ink-muted">Visto in {mappa.zone.find((x) => x.codice === z.codice)!.giorni} giorni di consegne, fino al {corta(mappa.ultimo!)}. I confini sono indicativi.</p></>}
      </section>}

      <section id="chi" className="card scroll-mt-28 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-[19px] font-semibold">Chi ci va?<Guida cosa="Tutte le persone uscite in questa zona, da chi ci va di più." da="Log giornaliero (chi e quando) e mandato (pacchi)." come="Un giorno conta una volta. Se escono in due nella stessa zona, conta per tutti e due." perche="Per sapere chi mandarci quando il titolare manca." /></h2>
          <ScaricaExcel file={`Zona ${z.codice} GLS ${d.dal} ${d.al}`} nota={NOTA_USO} colonne={["Autista", "Giorni", "Dei giorni %", "Ultima volta", "Giri", "Pacchi affidati", "Consegnati", "Consegnati %", "Ritiri", "Ritiri fatti"]} formati={[null, "numero", "pct", null, "numero", "numero", "numero", "pct", "numero", "numero"]} righe={s.chi.map((c) => [nome(c.chi), c.giorni, c.quota * 100, corta(c.ultima), c.volumi.rotte, c.volumi.affidate, c.volumi.consegnate, q(c.volumi), c.volumi.ritiri, c.volumi.ritiriFatti])} totale={["Totale", colTot.giorni, null, null, colTot.rotte, colTot.aff, colTot.cons, q({ affidate: colTot.aff, consegnate: colTot.cons }), colTot.rit, colTot.ritF]} /></div>
        <ul className="mt-3 divide-y divide-line md:hidden">{s.chi.map((c) => <li key={c.chi}><Link href={indirizzoAutista(c.chi)} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><b className="block truncate text-[15px] text-brand">{nome(c.chi)}</b><span className="block text-[13px] text-ink-muted">{z.titolare?.chi === c.chi ? "titolare · " : z.sostituto === c.chi ? "sostituto · " : ""}{c.giorni} {c.giorni === 1 ? "giorno" : "giorni"}, l&apos;ultimo il {corta(c.ultima)}</span></span><span className="shrink-0 text-right"><b className="block tabular-nums">{pct(quota(c.volumi.consegnate, c.volumi.affidate))}</b><span className="block text-[13px] text-ink-muted">{num(c.volumi.affidate)} pacchi</span></span></Link></li>)}
          <li className="flex justify-between gap-3 py-2.5 font-semibold"><span>Totale, {s.chi.length} autisti</span><span className="tabular-nums">{pct(quota(colTot.cons, colTot.aff))} su {num(colTot.aff)} pacchi</span></li></ul>
        <div className="mt-3 hidden overflow-x-auto md:block"><table className="table-base text-[14px]">
          <thead><tr><th>Autista</th><ThSpiegato className="text-right" cosa="Giorni in cui è andato in questa zona, e quanti sono sul totale dei giorni in cui è uscita." da="Log giornaliero.">Giorni</ThSpiegato><th className="text-right">Ultima volta</th><ThSpiegato className="text-right" cosa="Pacchi affidati in questa zona." da="Mandato, nei giorni con una zona sola.">Pacchi</ThSpiegato><ThSpiegato className="text-right" cosa="Consegnati su affidati, solo qui. Con poche giornate balla molto." da="Mandato.">Consegnati</ThSpiegato><ThSpiegato className="text-right" cosa="Ritiri fatti sui ritiri avuti." da="Mandato.">Ritiri fatti</ThSpiegato></tr></thead>
          <tbody>{s.chi.map((c) => <tr key={c.chi}><td className="font-semibold"><Link href={indirizzoAutista(c.chi)} className="text-brand underline">{nome(c.chi)}</Link>{z.titolare?.chi === c.chi ? <span className="block text-xs font-normal text-ink-muted">titolare</span> : z.sostituto === c.chi ? <span className="block text-xs font-normal text-ink-muted">sostituto</span> : null}</td><td className="text-right tabular-nums">{c.giorni}<span className="block text-xs text-ink-muted" data-quota>{num(c.quota * 100)}%</span></td><td className="text-right tabular-nums">{corta(c.ultima)}</td><td className="text-right tabular-nums">{num(c.volumi.affidate)}</td><td className="text-right font-semibold tabular-nums">{pct(quota(c.volumi.consegnate, c.volumi.affidate))}</td><td className="text-right tabular-nums">{c.volumi.ritiri ? `${c.volumi.ritiriFatti} su ${c.volumi.ritiri}` : "—"}</td></tr>)}
            {!s.chi.length && <tr><td colSpan={6}>Nel log manca chi guidava.</td></tr>}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale, {s.chi.length} autisti</td><td className="text-right tabular-nums">{colTot.giorni}</td><td className="text-right">—</td><td className="text-right tabular-nums">{num(colTot.aff)}</td><td className="text-right tabular-nums">{pct(quota(colTot.cons, colTot.aff))}</td><td className="text-right tabular-nums">{colTot.ritF} su {colTot.rit}</td></tr></tfoot>
        </table></div>
        {v.affidate > colTot.aff && <p className="mt-2 text-[14px] text-ink-muted">Altri {num(v.affidate - colTot.aff)} pacchi sono di giri in cui nel log non riconosco chi guidava.</p>}
      </section>

      <Riquadro id="andamento" domanda="Come va, settimana per settimana?" risposta="In blu questa zona, in grigio tutte le zone insieme.">
        <LineeSerie formato="pct" descrizione={`Pacchi consegnati nella zona ${z.codice} e in tutte, settimana per settimana`} periodi={s.settimane.map((x) => ({ chiave: x.settimana, etichetta: corta(x.dal), stretta: corta(x.dal), nome: settimanaScritta(x.settimana, x.dal, x.al) }))} serie={[{ nome: `Zona ${z.codice}`, colore: COLORI.blu, valori: s.settimane.map((x) => q(x)) }, { nome: "Tutte le zone", colore: COLORI.grigio, valori: s.settimane.map((x) => q(s.tutte.get(x.settimana))) }]} />
        <VediNumeri file={`Zona ${z.codice} GLS settimane`} colonne={["Settimana", "Giri", "Pacchi affidati", "Consegnati", "Consegnati %", "Tutte le zone %"]} formati={[null, "numero", "numero", "numero", "pct", "pct"]} righe={s.settimane.map((x) => [settimanaScritta(x.settimana, x.dal, x.al), x.rotte, x.affidate, x.consegnate, q(x), q(s.tutte.get(x.settimana))])} totale={["Totale", v.rotte, v.affidate, v.consegnate, q(v), resaTutte === null ? null : resaTutte * 100]} />
      </Riquadro>

      <Riquadro id="motivi" domanda="Perché qui torniamo indietro con i pacchi?" risposta={!s.rotteConStampa ? "Mancano le stampe delle consegne di quei giorni." : mancate ? `${num(mancate)} pacchi non consegnati, in ${s.rotteConStampa} giri su ${v.rotte} con la stampa.` : "Nessun pacco riportato."}>
        {mancate > 0 && <BarreClassifica nomeSopra formato="numero" descrizione={`Pacchi non consegnati nella zona ${z.codice}, per motivo`} righe={motivi.map((m) => ({ nome: m.nome, valore: m.quanti, dopo: pct(quota(m.quanti, mancate)) }))} />}
      </Riquadro>

      <section id="giornata" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">La giornata tipo in questa zona<Guida cosa="A che ora di solito si parte, si consegna, si ritira e si rientra." da="Log giornaliero e ora di ogni esito nelle stampe." come="Ogni orario è quello di mezzo, da lunedì a venerdì." perche="Dice se la zona è lontana, o se riempie tutta la giornata." /></h2>
        {!t ? <p className="mt-1 text-[15px]">Non lo so: non ci sono giornate con log o stampe.</p> : <>
          <p className="mb-3 mt-1 text-[15px]">Si parte alle <b>{hhmm(t.orari.u1)}</b>, prima consegna alle <b>{hhmm(t.orari.primaConsegna)}</b>, si rientra alle <b>{hhmm(t.orari.e2)}</b>. In giro {durataScritta(t.inGiroMin)}, su {giornate(t.giornate)}.</p>
          <LegendaFascia /><Fascia t={t} da={da} a={a} nome={`Zona ${z.codice}`} /><div aria-hidden><OreFascia da={da} a={a} /></div></>}
      </section>

      <Esplodi id="mezzi" titolo="Con che mezzo ci si va" riassunto={s.mezzi.length ? `Più spesso ${s.mezzi[0].targa}${s.mezzi[0].tipo ? `, ${TIPO_SCRITTO[s.mezzi[0].tipo].toLowerCase()}` : ""}: ${s.mezzi[0].giorni} giorni. ${s.mezzi.length} mezzi diversi in tutto` : "Nel log non ci sono targhe"}>
        <table className="table-base text-[14px]"><thead><tr><th>Targa</th><th>Tipo</th><th className="text-right">Giorni</th></tr></thead><tbody>{s.mezzi.map((m) => <tr key={m.targa}><td className="font-semibold">{m.targa}</td><td>{m.tipo ? TIPO_SCRITTO[m.tipo] ?? m.tipo : "—"}</td><td className="text-right tabular-nums">{m.giorni}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td>Totale, {s.mezzi.length} mezzi</td><td>—</td><td className="text-right tabular-nums">{giorniMezzi}</td></tr></tfoot></table>
      </Esplodi>

      <section id="penali" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[17px] font-semibold">Penali nate qui</h2>
        <p className="mt-1 text-[15px]">{!z.penali ? "Non riesco a leggerle adesso. Ricarica la pagina." : z.penali.quante ? `${z.penali.quante === 1 ? "Una penale" : `${z.penali.quante} penali`} per ${num(z.penali.euro, 2)} €, nelle ultime ${SETTIMANE_GRAFICO} settimane.` : `Nessuna trovata nelle ultime ${SETTIMANE_GRAFICO} settimane.`} Arrivano uno o due mesi dopo: le ultime mancano ancora. <Link href="/costi/gls/mandati" className="font-semibold text-brand underline">Tutte le penali</Link></p>
      </section>

      <section id="correggi" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-1 text-[17px] font-semibold">Correggi nome e titolare</h2>
        <p className="mb-3 text-[14.5px] text-ink-muted">Quello che scrivi vince sul calcolo, con il tuo nome e la data. Se svuoti la casella torna quello del sito.</p>
        <CorreggiZona codice={z.codice} nome={z.scelta?.nome ?? ""} nomeCalcolato={z.nomeCalcolato} titolare={z.scelta?.titolare ?? ""} persone={scelte} />
      </section>
    </div>
  );
}
