import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroGrande } from "@/components/panoramica/Pezzi";
import { ScaricaExcel } from "@/components/panoramica/Grafici";
import { requirePenaliGls } from "@/lib/auth";
import { datiZonaPersona, datiZone, type RigaZona } from "@/lib/gls/zone";
import { NOME_GRUPPO } from "@/domain/gls/controllo";
import { hhmm } from "@/domain/gls/giornataTipo";
import { SETTIMANE_GRAFICO, indirizzoAutista, quota } from "@/domain/gls/autistiKpi";
import { MIN_GIORNATE_RUOLO, MIN_ZONE_JOLLY, indirizzoZona, zonaScritta } from "@/domain/gls/zone";
import { corta, num, pct } from "../cruscotto/sintesi";
import { CorreggiJolly } from "./Correggi";
import { ZonaPersona } from "./ZonaPersona";
import { MappaZone } from "./MappaZone";
import { quotaPrivati, zoneInMappa } from "./mappa";
import { datiMappaZone, vedeMappaZone } from "@/lib/gls/mappaZone";
import { datiChiInZona } from "@/lib/gls/chiInZona";
import { oggiRoma } from "@/lib/portale-sync/server";
import { MIN_GIORNI_MAPPA } from "@/domain/gls/mappaZone";
import { daElenchi } from "@/domain/gls/chiInZona";
import { scelte } from "./chi/sintesi";
import { COME_MAPPA, NOTA_USO, SETTIMANE_ZONE, quantiRuoli, rispostaZone, ruoloScritto, zoneVere } from "./sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Zone di GLS — FleetDSP" };

const TONO = { ok: "border-ok bg-ok-soft", guarda: "border-warn bg-warn-soft", neutro: "border-line bg-surface-raised" };

/** Chi va in ogni zona di GLS, chi ne è il titolare e chi fa il jolly (titolare 30/12/2026). Regole in src/domain/gls/zone.ts. */
export default async function ZoneGls({ searchParams }: { searchParams: Promise<{ sett?: string; v?: string }> }) {
  const user = await requirePenaliGls();
  const sp = await searchParams, sett = SETTIMANE_ZONE.find((x) => String(x) === sp.sett) ?? 8, senzaT = sp.v === "senza", [d, zp] = await Promise.all([datiZone(sett), datiZonaPersona().catch((e) => { console.error("[zona o persona]", e); return undefined; })]);
  const testa = <PageHeader pagina="/gls/zone" title="Zone di GLS" subtitle="Chi va in ogni zona, chi ne è il titolare e come va." />;
  if (!d) return <div className="flex flex-col gap-4">{testa}<p className="card p-5">Ancora nessun log giornaliero: si carica in <Link href="/gls/file" className="font-semibold text-brand underline">Carica i file GLS</Link>.</p></div>;
  const r = rispostaZone(d), vere = zoneVere(d.zone), senza = vere.filter((z) => !z.titolare), righe = senzaT ? senza : d.zone, ruoli = quantiRuoli(d.persone), nome = (k: string) => d.nomi[k] ?? "Nome non trovato";
  // si legge solo per chi può vederla: agli altri non arriva niente
  const vede = vedeMappaZone(user), [mappa, chi] = await Promise.all([vede ? datiMappaZone(d.dal, d.al).catch((e) => { console.error("[mappa zone GLS]", e); return undefined; }) : null, vede ? datiChiInZona(oggiRoma()).catch((e) => { console.error("[mappa zone GLS] riserve", e); return null; }) : null]);
  const sanno = chi && new Map(scelte(daElenchi(chi.abilita), chi.zone, chi.persone.map((p) => p.chi)).map((x) => [x.z.codice, { abituale: x.z.abituale, quanti: x.sanno.length }]));
  const inMappa = mappa ? zoneInMappa(mappa.zone, d.zone, nome, sett, mappa.dentro, sanno) : [], fuori = vere.filter((z) => !inMappa.some((x) => x.codice === z.codice));
  const href = (x: { sett?: number; v?: string | null }) => { const s = x.sett ?? sett, v = x.v === undefined ? (senzaT ? "senza" : null) : x.v; return `/gls/zone?sett=${s}${v ? `&v=${v}` : ""}`; }, dentro = (z: RigaZona) => `${indirizzoZona(z.codice)}?sett=${sett}`;
  const pill = (on: boolean) => `inline-flex min-h-[40px] items-center rounded-full border px-4 text-[14px] font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised"}`;
  const som = (f: (z: RigaZona) => number) => righe.reduce((s, z) => s + f(z), 0), resa = (z: RigaZona) => quota(z.volumi.consegnate, z.volumi.affidate), aff = som((z) => z.volumi.affidate), cons = som((z) => z.volumi.consegnate), rotte = som((z) => z.volumi.rotte), rit = som((z) => z.volumi.ritiri), ritF = som((z) => z.volumi.ritiriFatti);
  const tit = (z: RigaZona) => (z.titolare ? nome(z.titolare.chi) : z.giorni < MIN_GIORNATE_RUOLO ? "—" : "Nessuno"), quotaT = (z: RigaZona) => z.presenze.find((p) => p.chi === z.titolare?.chi) ?? null;
  const inFila = [...d.persone].sort((a, b) => nome(a.chi).localeCompare(nome(b.chi), "it"));
  return (
    <div className="flex flex-col gap-5">
      {testa}
      <nav aria-label="Periodo" className="flex flex-wrap items-center gap-2">{SETTIMANE_ZONE.map((s) => <Link key={s} href={href({ sett: s })} scroll={false} aria-current={s === sett ? "page" : undefined} className={pill(s === sett)}>{s} settimane</Link>)}</nav>

      <section id="risposta" className={`rounded-card border-l-4 px-4 py-3 ${TONO[r.tono]}`}>
        <h2 className="text-[14px] font-semibold text-ink-muted">Ogni zona ha il suo titolare?</h2>
        <p className="mt-0.5 text-[19px] font-semibold leading-snug">{r.testo}<Guida cosa="Se ogni zona ha una persona che ci va quasi sempre." da="Log giornaliero di GLS: zona e autista di ogni giorno." come={`Titolare = chi ha fatto almeno il ${num(d.soglie.titolare)}% dei giorni della zona, e almeno ${MIN_GIORNATE_RUOLO}. Contano le zone uscite almeno ${MIN_GIORNATE_RUOLO} giorni. Se una persona ha scritto il titolare a mano, vale quello.`} perche="Nessun file di GLS dice chi è il titolare: questa è la proposta del sito, e si corregge." /></p>
        <p className="mt-1 text-[14px] text-ink-muted">Dal {corta(d.dal)} al {corta(d.al)}, dal log di GLS. {NOTA_USO}</p>
      </section>
      <Link href="/gls/zone/chi" className="card flex items-center justify-between gap-3 p-4 hover:border-brand md:p-5"><span><b className="block text-[17px] text-brand">Manca qualcuno? Chi mando in quale zona</b><span className="block text-[14.5px] text-ink-muted">Segni chi non c&apos;è e il sito propone chi mandare. Con le riserve di ogni zona.</span></span><span aria-hidden className="text-xl text-ink-muted">›</span></Link>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <NumeroGrande etichetta="Zone uscite" valore={num(d.zone.length)} sotto={d.zone.length > vere.length ? `${num(d.zone.length - vere.length)} per meno di ${MIN_GIORNATE_RUOLO} giorni` : `tutte almeno ${MIN_GIORNATE_RUOLO} giorni`} href="#zone" vai="Vedi le zone" />
        <NumeroGrande etichetta="Senza titolare" valore={num(senza.length)} sotto="nessuno ci va abbastanza spesso" href={href({ v: "senza" }) + "#zone"} vai="Vedi quali" />
        <NumeroGrande etichetta="Autisti titolari" valore={num(ruoli.titolare)} sotto={`su ${num(d.persone.length)} usciti`} href="#persone" vai="Vedi gli autisti" />
        <NumeroGrande etichetta="Jolly" valore={num(ruoli.jolly)} sotto={`girano in ${MIN_ZONE_JOLLY} zone o più`} href="#persone" vai="Vedi gli autisti" />
      </div>

      {vede && <section id="mappa" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Dove sono le zone, e cosa c&apos;è dentro?<Guida cosa="I confini di ogni zona e cosa c'è dentro, ricavati da dove si consegna." da="I giri letti da Bettermile, e la zona scritta nel log di quel giorno." come={COME_MAPPA} perche="GLS non ci dà i confini: questa è una ricostruzione. Si rifà da sola a ogni giro di Bettermile e migliora con i giorni." /></h2>
        {mappa === undefined ? <p className="mt-1 text-[15px]">Non riesco a leggere la mappa adesso. Ricarica la pagina.</p> : !inMappa.length ? <p className="mt-1 text-[15px]">Non lo so ancora: servono almeno {MIN_GIORNI_MAPPA} giorni di giri letti da Bettermile, con il log degli stessi giorni.</p> : <>
          <p className="mt-1 text-[15px]">Ecco {inMappa.length} zone, viste in {mappa!.giorni} giorni di consegne{mappa!.ultimo ? `, fino al ${corta(mappa!.ultimo)}` : ""}. I confini sono indicativi.</p>
          <MappaZone zone={inMappa} privati={quotaPrivati(mappa!.dentro)} />
          {fuori.length > 0 && <p className="mt-3 text-[14px] text-ink-muted">Non disegnate: {fuori.map((z) => z.codice).join(", ")}. Lì ho visto poche consegne, o ci va più spesso un'altra zona.</p>}</>}
      </section>}

      <ZonaPersona d={zp} nomeZona={(k) => d.zone.find((z) => z.codice === k)?.nome ?? null} />

      <section id="zone" className="card scroll-mt-28 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-[19px] font-semibold">Zona per zona<Guida cosa="Ogni zona con chi ci va, il mezzo, gli orari e la resa. Tocca una zona per aprirla." da="Log giornaliero (zona, autista, mezzo, orari) e mandato (pacchi e ritiri)." come="I pacchi vanno a una zona solo se quel giorno il palmare ne aveva una sola. Il nome viene dal paese dei ritiri, e si può cambiare." perche="Per sapere chi conosce il posto quando qualcuno manca." /></h2>
          <p className="mt-1 text-[15px]">{senzaT ? "Solo le zone senza titolare." : "Tocca una zona per vedere chi ci va e come va."}</p></div>
          <ScaricaExcel file={`Zone GLS ${d.dal} ${d.al}`} nota={NOTA_USO} colonne={["Zona", "Nome", "Giorni", "Titolare", "Come lo so", "Giorni del titolare", "Sostituto", "Autisti", "Giri", "Pacchi affidati", "Consegnati", "Consegnati %", "Ritiri", "Ritiri fatti", "Mezzo", "Parte", "Rientra", "Penali", "Penali €"]} formati={[null, null, "numero", null, null, "numero", null, "numero", "numero", "numero", "numero", "pct", "numero", "numero", null, null, null, "numero", "euro2"]}
            righe={righe.map((z) => [z.codice, z.nome ?? "", z.giorni, tit(z), z.titolare?.fonte === "deciso" ? `deciso da ${z.scelta!.da}` : z.titolare ? "calcolato" : "", quotaT(z)?.giorni ?? null, z.sostituto ? nome(z.sostituto) : "", z.presenze.length, z.volumi.rotte, z.volumi.affidate, z.volumi.consegnate, z.volumi.affidate ? resa(z)! * 100 : null, z.volumi.ritiri, z.volumi.ritiriFatti, z.gruppo ? NOME_GRUPPO[z.gruppo] : "", hhmm(z.parte), hhmm(z.rientra), z.penali?.quante ?? null, z.penali?.euro ?? null])}
            totale={["Totale", "", null, null, null, null, null, null, rotte, aff, cons, aff ? (cons / aff) * 100 : null, rit, ritF, null, null, null, d.conPenali ? som((z) => z.penali!.quante) : null, d.conPenali ? som((z) => z.penali!.euro) : null]} />
        </div>
        <nav aria-label="Quali zone" className="mt-3 flex flex-wrap gap-2"><Link href={href({ v: null }) + "#zone"} scroll={false} aria-current={!senzaT ? "page" : undefined} className={pill(!senzaT)}>Tutte ({d.zone.length})</Link><Link href={href({ v: "senza" }) + "#zone"} scroll={false} aria-current={senzaT ? "page" : undefined} className={pill(senzaT)}>Senza titolare ({senza.length})</Link></nav>
        {(() => { const voce = (z: RigaZona) => <li key={z.codice}><Link href={dentro(z)} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><b className="block truncate text-[15px] text-brand">{zonaScritta(z.codice, z.nome)}</b><span className="block truncate text-[13px] text-ink-muted">{z.titolare ? tit(z) : tit(z) === "—" ? "poche giornate" : `nessun titolare, ${z.presenze.length} autisti`}</span></span><span className="shrink-0 text-right"><b className="block tabular-nums">{pct(resa(z))}</b><span className="block text-[13px] text-ink-muted">{z.giorni} giorni</span></span></Link></li>; return <>
          <ul className="mt-3 divide-y divide-line md:hidden">{righe.slice(0, 10).map(voce)}</ul>
          {righe.length > 10 && <details className="md:hidden"><summary className="cursor-pointer py-3 font-semibold text-brand">Mostra le altre {righe.length - 10}</summary><ul className="divide-y divide-line">{righe.slice(10).map(voce)}</ul></details>}</>; })()}
        <div className="mt-3 hidden overflow-x-auto md:block"><table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2">
          <thead><tr><th>Zona</th><ThSpiegato cosa="Chi ci va di solito, e in quanti dei giorni in cui la zona è uscita." da="Log giornaliero." come="Almeno la metà dei giorni. «Deciso» = l'ha scritto una persona.">Titolare</ThSpiegato><ThSpiegato cosa="Chi ci va più spesso quando il titolare manca." da="Log giornaliero.">Sostituto</ThSpiegato><ThSpiegato className="text-right" cosa="Giorni in cui la zona è uscita." da="Log giornaliero.">Giorni</ThSpiegato><ThSpiegato className="text-right" cosa="Quante persone diverse ci sono andate." da="Log giornaliero.">Autisti</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi affidati in un giro, in media." come="Pacchi affidati ÷ giri." da="Mandato.">Pacchi per giro</ThSpiegato><ThSpiegato className="text-right" cosa="Consegnati su affidati." da="Mandato.">Consegnati</ThSpiegato><ThSpiegato cosa="Il mezzo che ci va più spesso." da="Log giornaliero e scheda del mezzo.">Mezzo</ThSpiegato><ThSpiegato className="text-right" cosa="Gli orari di mezzo del periodo." da="Log giornaliero.">Parte e rientra</ThSpiegato><ThSpiegato className="text-right" cosa={`Penali nate in quella zona, nelle ultime ${SETTIMANE_GRAFICO} settimane.`} come="Solo quelle ritrovate nelle stampe. Arrivano uno o due mesi dopo. Le zone nel log sono complete da agosto 2026.">Penali</ThSpiegato></tr></thead>
          <tbody>{righe.map((z) => { const q = quotaT(z); return (
            <tr key={z.codice}><td className="font-semibold"><Link href={dentro(z)} className="text-brand underline">{z.codice}</Link>{z.nome && <span className="block text-xs font-normal text-ink-muted">{z.nome}</span>}</td>
              <td>{z.titolare ? <Link href={indirizzoAutista(z.titolare.chi)} className="text-brand underline">{tit(z)}</Link> : <span className={tit(z) === "—" ? "" : "font-semibold text-warn"}>{tit(z)}</span>}<span className="block text-xs text-ink-muted">{z.titolare?.fonte === "deciso" ? `deciso da ${z.scelta!.da}` : q ? `${q.giorni} giorni, ${num(q.quota * 100)}%` : tit(z) === "—" ? "poche giornate" : z.decisoNessuno ? `deciso da ${z.scelta!.da}` : ""}</span></td>
              <td>{z.sostituto ? nome(z.sostituto) : "—"}</td><td className="text-right tabular-nums">{z.giorni}</td><td className="text-right tabular-nums">{z.presenze.length}</td><td className="text-right tabular-nums">{num(quota(z.volumi.affidate, z.volumi.rotte))}</td><td className="text-right font-semibold tabular-nums">{pct(resa(z))}</td><td>{z.gruppo ? NOME_GRUPPO[z.gruppo] : "—"}</td><td className="whitespace-nowrap text-right tabular-nums">{hhmm(z.parte)} · {hhmm(z.rientra)}</td><td className="text-right tabular-nums">{z.penali ? num(z.penali.quante) : "—"}</td></tr>); })}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale, {righe.length} zone</td><td>{num(righe.filter((z) => z.titolare).length)} con titolare</td><td>—</td><td className="text-right">—</td><td className="text-right">—</td><td className="text-right tabular-nums">{num(quota(aff, rotte))}</td><td className="text-right tabular-nums">{pct(quota(cons, aff))}</td><td>—</td><td className="text-right">—</td><td className="text-right tabular-nums">{d.conPenali ? num(som((z) => z.penali!.quante)) : "—"}</td></tr></tfoot>
        </table></div>
        {d.senzaZona > 0 && <p className="mt-2 text-[14px] text-ink-muted">Fuori dall&apos;elenco {num(d.senzaZona)} uscite su {num(d.uscite)}: nel log al posto della zona c&apos;è scritto «volume», «ritiri», «affiancamento», o niente.</p>}
      </section>

      <Esplodi id="persone" titolo="Autista per autista: chi è titolare, chi è jolly" riassunto={`${ruoli.titolare} titolari, ${ruoli.jolly} jolly, ${ruoli.poche} in poche zone, ${ruoli.nuovo} con poche giornate, ${ruoli.senzaZona} senza una zona nel log`}>
        <p className="mb-3 text-[14.5px]">Jolly = almeno {MIN_ZONE_JOLLY} zone diverse, e in nessuna più del {num(d.soglie.jolly)}% dei suoi giorni.<Guida cosa="Il ruolo di ogni autista uscito nel periodo." da="Log giornaliero di GLS." come={`Titolare di una zona, altrimenti jolly se gira in almeno ${MIN_ZONE_JOLLY} zone. Con meno di ${MIN_GIORNATE_RUOLO} giornate non si dice.`} perche="Un jolly si confronta con gli altri in modo diverso da chi va sempre nello stesso posto." /></p>
        <div className="overflow-x-auto"><table className="table-base text-[14px]">
          <thead><tr><th>Autista</th><th>Ruolo</th><ThSpiegato className="text-right" cosa="Giorni in cui è uscito." da="Log giornaliero.">Giornate</ThSpiegato><ThSpiegato cosa="Le zone in cui è andato di più, con i giorni." da="Log giornaliero.">Dove va</ThSpiegato></tr></thead>
          <tbody>{d.persone.map((p) => <tr key={p.chi}><td className="font-semibold"><Link href={indirizzoAutista(p.chi)} className="text-brand underline">{nome(p.chi)}</Link></td><td>{ruoloScritto(p)}{p.scelta && <span className="block text-xs text-ink-muted">deciso da {p.scelta.da}</span>}</td><td className="text-right tabular-nums">{p.giornate}</td><td>{p.zone.length ? p.zone.slice(0, 5).map((z) => `${z.codice} (${z.giorni})`).join(", ") + (p.zone.length > 5 ? ` e altre ${p.zone.length - 5}` : "") : "—"}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale, {d.persone.length} autisti</td><td>{ruoli.jolly} jolly</td><td className="text-right tabular-nums">{num(d.persone.reduce((s, p) => s + p.giornate, 0))}</td><td>—</td></tr></tfoot>
        </table></div>
        <div className="mt-4 rounded-control border border-line p-3 md:p-4"><h3 className="mb-2 text-[15px] font-semibold">Il ruolo non è giusto? Correggilo</h3><CorreggiJolly persone={inFila.map((p) => ({ chi: p.chi, nome: nome(p.chi), scelto: !p.scelta ? "calcola" as const : p.ruolo === "jolly" ? "jolly" as const : "no" as const }))} /></div>
      </Esplodi>
    </div>
  );
}
