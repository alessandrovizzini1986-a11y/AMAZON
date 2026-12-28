import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroGrande, Porte, Riquadro } from "@/components/panoramica/Pezzi";
import { BarreClassifica, LineeSerie, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { requirePenaliGls } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { oggiRoma } from "@/lib/portale-sync/server";
import { datiCruscottoGls } from "@/lib/gls/autistiKpi";
import { mattineAperte } from "@/lib/gls/mattina";
import { ultimiFileGls } from "@/lib/gls/file";
import { datiContestazioni } from "@/lib/gls/contestaPenali";
import { datiPenaliGls } from "@/lib/gls/penali";
import { db } from "@/lib/db";
import { personeDaGuardare } from "@/lib/guardaComeElenco";
import { PulsantiGuardaCome } from "@/components/GuardaCome";
import { statoPerChiave } from "@/domain/casi";
import { meseScritto, settimanaScritta } from "@/lib/mesi";
import { NOME_GRUPPO } from "@/domain/gls/controllo";
import { giornoScritto } from "@/domain/gls/mattina";
import { NOME_VERSO, SETTIMANE_GRAFICO, SETTIMANE_SCELTE, indirizzoAutista, motiviInVista, quota, type RigaAutista, type Verso } from "@/domain/gls/autistiKpi";
import { classeVerso, corta, fraseAutisti, fraseTop, giornate, rispettoAltri, num, pct, punti, quantiSenzaMotivo, quantiVerso, rispettoA, rispostaCruscotto, scrittaVerso } from "./sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Cruscotto GLS — FleetDSP" };

const TONO = { ok: "border-ok bg-ok-soft", guarda: "border-warn bg-warn-soft", neutro: "border-line bg-surface-raised" };

/** Cosa c'è da fare adesso su GLS: giornate da chiudere, file che mancano, penali da contestare. Null = in questo momento non si legge. */
async function daFare(oggi: string) {
  const prova = async <T,>(cosa: string, f: () => Promise<T>) => { try { return await f(); } catch (e) { console.error(`[cruscotto GLS] ${cosa}`, e); return null; } };
  const [giornate, file, contesta, penali] = await Promise.all([
    prova("giornate", () => mattineAperte(oggi)), prova("file", async () => (await ultimiFileGls(oggi)).filter((x) => x.manca.length)),
    prova("contestazioni", async () => { const [d, casi] = await Promise.all([datiContestazioni(), db.controlloCaso.findMany({ where: { controllo: "PENALE_GLS" } })]), s = statoPerChiave(casi, "PENALE_GLS"); return d.xs.filter((x) => x.entro >= oggi && s[x.id]?.stato !== "GESTITO").sort((a, b) => a.entro.localeCompare(b.entro)); }),
    prova("penali", async () => { const d = await datiPenaliGls(), xs = d.pezzi.filter((x) => x.mandato === d.ultimo); return d.ultimo ? { mese: d.ultimo, quante: xs.length, euro: xs.reduce((s, x) => s + x.euro, 0) } : { mese: null, quante: 0, euro: 0 }; }),
  ]);
  return { giornate, file, contesta, penali };
}

export default async function CruscottoGlsPage({ searchParams }: { searchParams: Promise<{ sett?: string; v?: string }> }) {
  const user = await requirePenaliGls(), sp = await searchParams, oggi = oggiRoma();
  const sett = SETTIMANE_SCELTE.find((x) => String(x) === sp.sett) ?? 4, filtro = sp.v === "migliora" || sp.v === "peggiora" ? (sp.v as Verso) : null;
  const [c, f, persone] = await Promise.all([datiCruscottoGls(oggi, sett), daFare(oggi), personeDaGuardare(user)]);
  const testa = <PageHeader pagina="/gls/cruscotto" title="Cruscotto GLS" subtitle="Come va Castel Maggiore, chi migliora e cosa guardare per primo." action={persone.length ? <div className="flex flex-wrap gap-2"><PulsantiGuardaCome persone={persone} /></div> : undefined} />;
  if (!c) return <div className="flex flex-col gap-4">{testa}<p className="card p-5">Non c&apos;è ancora nessun mandato di GLS. <Link href="/gls/file" className="font-semibold text-brand underline">Carica i file GLS</Link></p></div>;
  const p = c.periodo, r = rispostaCruscotto(c, sett), q = quantiVerso(c.righe), href = (x: { sett?: number; v?: Verso | null }) => { const s = x.sett ?? sett, v = x.v === undefined ? filtro : x.v; return `/gls/cruscotto?sett=${s}${v ? `&v=${v}` : ""}`; };
  const rit = quota(c.ora.ritiriFatti, c.ora.ritiri), ritPrima = quota(c.prima.ritiriFatti, c.prima.ritiri), perRotta = quota(c.ora.affidate, c.ora.rotte), perRottaPrima = quota(c.prima.affidate, c.prima.rotte), sm = quantiSenzaMotivo(c.motivi), smPrima = quantiSenzaMotivo(c.motiviPrima);
  const top = c.top.map((k) => c.righe.find((x) => x.chi === k)!), nome = (x: RigaAutista) => c.nomi[x.chi], mezzo = (x: RigaAutista) => (x.gruppo === "NON ABBINATO" ? "mezzo non conosciuto" : NOME_GRUPPO[x.gruppo]), righe = filtro ? c.righe.filter((x) => x.verso === filtro) : c.righe;
  const settimane = c.settimane.map((s, i) => ({ chiave: s.settimana, etichetta: i % 4 === 0 ? corta(s.dal) : "", stretta: i % 8 === 0 ? corta(s.dal) : "", nome: settimanaScritta(s.settimana, s.dal, s.al) }));
  const motivi = motiviInVista(c.motivi), nonCons = Object.values(c.motivi).reduce((s, x) => s + x, 0);
  const senza = { rotte: c.ora.rotte - c.conAutista.rotte, affidate: c.ora.affidate - c.conAutista.affidate, consegnate: c.ora.consegnate - c.conAutista.consegnate, ritiri: c.ora.ritiri - c.conAutista.ritiri, ritiriFatti: c.ora.ritiriFatti - c.conAutista.ritiriFatti };
  const pen = (x: RigaAutista) => c.penali?.[x.chi] ?? null, som = (g: (x: RigaAutista) => number) => righe.reduce((s, x) => s + g(x), 0), affR = som((x) => x.affidate), conR = som((x) => x.consegnate), ritR = som((x) => x.ritiri);
  const voce = (x: RigaAutista) => <li key={x.chi}><Link href={`${indirizzoAutista(x.chi)}?sett=${sett}`} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><b className="block truncate text-[15px] text-brand">{nome(x)}</b><span className="block text-[13px] text-ink-muted">{giornate(x.giornate)} · {num(x.affidate)} pacchi · {x.inPiu >= 1 ? `riportati ${rispettoAltri(x.inPiu)}` : rispettoAltri(x.inPiu)}</span></span><span className="shrink-0 text-right"><b className="block tabular-nums">{pct(x.resa)}</b><span className={`block text-[13px] font-semibold ${classeVerso[x.verso]}`}>{scrittaVerso(x.verso)}</span></span></Link></li>;
  const pill = (on: boolean) => `inline-flex min-h-[40px] items-center rounded-full border px-4 text-[14px] font-semibold ${on ? "border-brand bg-brand text-white" : "border-line bg-surface-raised"}`;
  const cose = [
    f.giornate === null ? "le giornate da chiudere" : null, f.file === null ? "i file che mancano" : null, f.contesta === null ? "le penali da contestare" : null,
  ].filter((x): x is string => !!x), niente = !cose.length && !f.giornate!.length && !f.file!.length && !f.contesta!.length;
  return (
    <div className="flex flex-col gap-5">
      {testa}
      <nav aria-label="Periodo" className="flex flex-wrap items-center gap-2">{SETTIMANE_SCELTE.map((s) => <Link key={s} href={href({ sett: s })} scroll={false} aria-current={s === sett ? "page" : undefined} className={pill(s === sett)}>{s} settimane</Link>)}
        <a href={`/api/gls/cruscotto?sett=${sett}`} className="btn-secondary inline-flex min-h-[44px] md:ml-auto">Scarica l&apos;Excel con le formule</a></nav>

      <section id="risposta" className={`rounded-card border-l-4 px-4 py-3 ${TONO[r.tono]}`}>
        <h2 className="text-[14px] font-semibold text-ink-muted">Stiamo migliorando?</h2>
        <p className="mt-0.5 text-[19px] font-semibold leading-snug">{r.testo}<Guida cosa="Se la resa di GLS sale o scende: pacchi consegnati, compresi quelli lasciati al GLS Point, su pacchi affidati." da="I mandati di GLS." come={`Ultime ${sett} settimane contro le ${sett} prima. Si dice «migliora» o «peggiora» solo se cambia di almeno un punto, e più di quanto balla da sola da un giorno all'altro. Contano solo le nostre rotte: senza le motrici di terzi, quindi può essere di qualche decimo diversa da «Com'è andata GLS».`} perche="Un giorno storto non è una tendenza." /></p>
        <p className="mt-1 text-[14px] text-ink-muted">Dal {corta(p.dal)} al {corta(p.al)}, contro il periodo dal {corta(p.primaDal)} al {corta(p.primaAl)}. Ho il mandato di {c.ora.giorni} giorni.{c.mancano.length > 0 && <> Manca {c.mancano.length <= 3 ? `quello del ${c.mancano.map(corta).join(" e del ")}` : `quello di ${c.mancano.length} giorni`}: <Link href={`/gls/file?mese=${c.mancano[c.mancano.length - 1].slice(0, 7)}#manca`} className="font-semibold text-brand underline">carica i file</Link>.</>}</p>
      </section>

      <section id="da-fare" className="card p-4 md:p-5">
        <h2 className="text-[17px] font-semibold">Da fare adesso</h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-[15px]">
          {!!f.giornate?.length && <li>• <Link href={`/gls/mattina?giorno=${f.giornate[0]}`} className="font-semibold text-brand underline">{f.giornate.length === 1 ? `Chiudi la giornata di ${giornoScritto(f.giornate[0])}` : `Chiudi ${f.giornate.length} giornate`}</Link></li>}
          {!!f.file?.length && <li>• <Link href={`/gls/file?mese=${f.file[f.file.length - 1].giorno.slice(0, 7)}#manca`} className="font-semibold text-brand underline">{f.file.length === 1 ? `Carica i file di ${giornoScritto(f.file[0].giorno)}` : `Carica i file di ${f.file.length} giorni`}</Link></li>}
          {!!f.contesta?.length && <li>• <Link href="/costi/gls/mandati/contesta" className="font-semibold text-brand underline">{f.contesta.length === 1 ? "Contesta una penale" : `Contesta ${f.contesta.length} penali`}</Link> entro il {corta(f.contesta[0].entro)}</li>}
          {niente && <li className="text-ok">✓ Niente: giornate, file e penali sono a posto.</li>}
          {cose.length > 0 && <li className="text-warn">In questo momento non riesco a leggere {cose.join(" e ")}: ricarica la pagina.</li>}
        </ul>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <NumeroGrande etichetta="Pacchi consegnati" valore={pct(c.resaOra.resa)} sotto={rispettoA(c.resaOra.resa, c.resaPrima.resa, sett)} href="#andamento" vai="Vedi l'andamento" />
        <NumeroGrande etichetta="Ritiri fatti" valore={pct(rit)} sotto={rispettoA(rit, ritPrima, sett)} href="#andamento" vai="Vedi l'andamento" />
        <NumeroGrande etichetta="Pacchi per rotta" valore={num(perRotta)} sotto={`erano ${num(perRottaPrima)} nelle ${sett} settimane prima`} href="/gls/controllo" vai="Giorno per giorno" />
        <NumeroGrande etichetta="Riportati senza un motivo" valore={num(sm)} sotto={c.stampate.ora ? `${num((sm / c.stampate.ora) * 100, 1)} ogni 100 pacchi con la stampa${c.stampate.prima ? `, erano ${num((smPrima / c.stampate.prima) * 100, 1)}` : ""}` : "mancano le stampe"} href="#motivi" vai="Vedi i motivi" />
        <NumeroGrande etichetta="Autisti che peggiorano" valore={num(q.peggiora)} sotto={`${num(q.migliora)} migliorano, su ${num(c.righe.length)}`} href="#autisti" vai="Vedi gli autisti" />
        <NumeroGrande etichetta={f.penali?.mese ? `Penali nel mandato di ${meseScritto(f.penali.mese)}` : "Penali"} valore={f.penali?.mese ? num(f.penali.euro) : null} unita="€" sotto={f.penali === null ? "non si leggono adesso" : f.penali.mese ? "quanto ci toglie GLS" : "nessuna nei mandati caricati"} href="/costi/gls/mandati" vai="Vedi le penali" />
      </div>

      <Riquadro id="andamento" domanda="Come va, settimana per settimana?" risposta="Le ultime 26 settimane. La settimana in corso può essere a metà.">
        <LineeSerie formato="pct" differenza={false} descrizione="Pacchi consegnati e ritiri fatti di GLS, settimana per settimana" periodi={settimane} serie={[{ nome: "Pacchi consegnati", colore: COLORI.blu, valori: c.settimane.map((s) => { const x = quota(s.consegnate, s.affidate); return x === null ? null : x * 100; }) }, { nome: "Ritiri fatti", colore: COLORI.arancio, valori: c.settimane.map((s) => { const x = quota(s.ritiriFatti, s.ritiri); return x === null ? null : x * 100; }) }]} />
        <VediNumeri file="GLS settimana per settimana" colonne={["Settimana", "Rotte", "Pacchi affidati", "Consegnati", "Consegnati %", "Ritiri", "Ritiri fatti", "Ritiri fatti %"]} formati={[null, "numero", "numero", "numero", "pct", "numero", "numero", "pct"]}
          righe={c.settimane.map((s, i) => [settimane[i].nome, s.rotte, s.affidate, s.consegnate, (quota(s.consegnate, s.affidate) ?? 0) * 100, s.ritiri, s.ritiriFatti, s.ritiri ? (s.ritiriFatti / s.ritiri) * 100 : null])}
          totale={(() => { const t = c.settimane.reduce((o, s) => ({ r: o.r + s.rotte, a: o.a + s.affidate, c: o.c + s.consegnate, i: o.i + s.ritiri, f: o.f + s.ritiriFatti }), { r: 0, a: 0, c: 0, i: 0, f: 0 }); return ["Totale", t.r, t.a, t.c, t.a ? (t.c / t.a) * 100 : null, t.i, t.f, t.i ? (t.f / t.i) * 100 : null]; })()} />
      </Riquadro>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Riquadro id="top" domanda="Top offender: chi riporta più pacchi degli altri?" risposta={fraseTop(top, c.ora)} guida={<Guida cosa="Gli autisti che riportano indietro più pacchi di chi guida lo stesso tipo di mezzo." da="Mandato (pacchi) e log giornaliero (chi guidava)." come="Pacchi affidati × resa media del suo tipo di mezzo − pacchi consegnati. Se il mezzo non si conosce, il confronto è con tutti. Così conta sia la resa, sia quanti pacchi ha avuto. Servono almeno tre giornate." perche="Dice da dove cominciare. Una zona difficile può pesare più della persona: guarda i motivi prima di parlarne." />}>
          <BarreClassifica nomeSopra formato="numero" colore={COLORI.arancio} descrizione="Pacchi riportati in più degli altri, per autista" righe={top.map((x) => ({ nome: nome(x), valore: Math.round(x.inPiu), href: `${indirizzoAutista(x.chi)}?sett=${sett}`, dopo: `in più degli altri · consegna ${pct(x.resa)}` }))} />
        </Riquadro>
        <Riquadro id="motivi" domanda="Perché torniamo indietro con i pacchi?" risposta={c.giorniStampa ? `${num(nonCons)} pacchi non consegnati, dalle stampe di ${c.giorniStampa} giorni su ${c.ora.giorni}.` : "Mancano le stampe delle consegne di questo periodo."} guida={<Guida cosa="I motivi scritti sul palmare per ogni pacco non consegnato, dal più frequente." da="Le stampe delle consegne di GLS." come="«Da guardare» = dipendono da noi, o nessuno ha scritto il perché." perche="Un motivo del cliente non si corregge con l'autista. Uno senza spiegazione sì." />}>
          {motivi.length > 0 && <BarreClassifica nomeSopra formato="numero" descrizione="Pacchi non consegnati per motivo" righe={motivi.map((m) => ({ nome: m.nome, valore: m.quanti, dopo: pct(quota(m.quanti, nonCons)) }))} />}
        </Riquadro>
      </div>

      <section id="autisti" className="card scroll-mt-28 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-[19px] font-semibold">Autista per autista: chi migliora?<Guida cosa="Tutti gli autisti usciti nel periodo, con la resa, quella di prima e se migliorano o no. Tocca un nome per la sua scheda." da="Mandato, log giornaliero e stampe delle consegne di GLS." come="«Migliora» e «peggiora» si scrivono solo se la resa cambia di almeno un punto, e più di quanto balla da sola da un giorno all'altro. Servono sei giornate in tutti e due i periodi." perche="Per premiare chi migliora e aiutare chi scende, senza decidere su un caso." /></h2><p className="mt-1 text-[15px]">{fraseAutisti(c.righe)}</p></div>
        </div>
        <nav aria-label="Quali autisti" className="mt-3 flex flex-wrap gap-2">{([[null, `Tutti (${c.righe.length})`], ["peggiora", `▼ Peggiorano (${q.peggiora})`], ["migliora", `▲ Migliorano (${q.migliora})`]] as [Verso | null, string][]).map(([v, t]) => <Link key={t} href={href({ v }) + "#autisti"} scroll={false} aria-current={v === filtro ? "page" : undefined} className={pill(v === filtro)}>{t}</Link>)}</nav>
        {/* sul telefono un autista per riga: a schede dieci persone farebbero quattro schermate */}
        <ul className="mt-3 divide-y divide-line md:hidden">{righe.slice(0, 10).map(voce)}</ul>
        {righe.length > 10 && <details className="md:hidden"><summary className="cursor-pointer py-3 font-semibold text-brand">Mostra gli altri {righe.length - 10}</summary><ul className="divide-y divide-line">{righe.slice(10).map(voce)}</ul></details>}
        <div className="mt-3 hidden overflow-x-auto md:block"><table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2">
          <thead><tr><th>Autista</th><ThSpiegato className="text-right" cosa="Giorni in cui è uscito." da="Log e mandato.">Giornate</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi affidati nel periodo." da="Mandato.">Pacchi</ThSpiegato><ThSpiegato className="text-right" cosa="Consegnati su affidati, e com'era prima." come="Consegnati e lasciati al GLS Point ÷ affidati.">Consegnati</ThSpiegato><ThSpiegato cosa="Se la resa sale o scende davvero." come="Almeno un punto, e più delle sue solite oscillazioni.">Andamento</ThSpiegato><ThSpiegato className="text-right" cosa="Ritiri fatti sui ritiri avuti." da="Mandato.">Ritiri fatti</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi non consegnati senza un motivo del cliente." da="Stampe delle consegne.">Senza motivo</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi riportati in più o in meno di chi guida lo stesso mezzo." come="Affidati × resa media del suo mezzo − consegnati.">Rispetto agli altri</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi consegnati in un'ora di giro." come="Consegnati ÷ ore tra partenza e rientro del log.">All&apos;ora</ThSpiegato><ThSpiegato className="text-right" cosa={`Penali di GLS nate in una sua giornata, nelle ultime ${SETTIMANE_GRAFICO} settimane.`} come="Solo quelle ritrovate nelle stampe. Arrivano uno o due mesi dopo: quelle delle ultime settimane mancano ancora.">Penali, {SETTIMANE_GRAFICO} sett.</ThSpiegato></tr></thead>
          <tbody>{righe.map((x) => { const d = punti(x.resa, x.primaResa), y = pen(x); return (
            <tr key={x.chi}><td className="font-semibold"><Link href={`${indirizzoAutista(x.chi)}?sett=${sett}`} className="text-brand underline">{nome(x)}</Link><span className="block text-xs font-normal text-ink-muted">{mezzo(x)}</span></td><td className="text-right tabular-nums">{x.giornate}</td><td className="text-right tabular-nums">{num(x.affidate)}</td><td className="text-right tabular-nums"><b>{pct(x.resa)}</b>{d && <span className="block text-xs text-ink-muted" data-quota>{d}</span>}</td><td className={`whitespace-nowrap font-semibold ${classeVerso[x.verso]}`}>{scrittaVerso(x.verso)}</td><td className="text-right tabular-nums">{pct(quota(x.ritiriFatti, x.ritiri))}</td><td className="text-right tabular-nums">{x.conStampa ? num(x.senzaMotivo) : "—"}</td><td className="text-right tabular-nums">{rispettoAltri(x.inPiu)}</td><td className="text-right tabular-nums">{num(x.allOra, 1)}</td><td className="text-right tabular-nums">{!c.penali ? "—" : y ? <>{y.quante}<span className="block text-xs text-ink-muted" data-quota>{num(y.euro)} €</span></> : "0"}</td></tr>); })}
            {!righe.length && <tr><td colSpan={10}>Nessuno, in questo periodo.</td></tr>}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale, {righe.length} autisti</td><td className="text-right tabular-nums">{num(som((x) => x.giornate))}</td><td className="text-right tabular-nums">{num(affR)}</td><td className="text-right tabular-nums">{pct(quota(conR, affR))}</td><td>—</td><td className="text-right tabular-nums">{pct(quota(som((x) => x.ritiriFatti), ritR))}</td><td className="text-right tabular-nums">{num(som((x) => x.senzaMotivo))}</td><td className="text-right">—</td><td className="text-right">—</td><td className="text-right tabular-nums">{c.penali ? num(som((x) => pen(x)?.quante ?? 0)) : "—"}</td></tr></tfoot>
        </table></div>
        {senza.rotte > 0 && <p className="mt-2 text-[14px] text-ink-muted">Fuori dall&apos;elenco {senza.rotte === 1 ? "una rotta" : `${num(senza.rotte)} rotte`} con {num(senza.affidate)} pacchi: nel log manca chi guidava, o c&apos;è un nome che non conosco. {num(sm - c.righe.reduce((t, x) => t + x.senzaMotivo, 0))} di quei pacchi sono tornati senza un motivo.</p>}
        {!!c.penaliSenza && <p className="mt-1 text-[14px] text-ink-muted">{c.penaliSenza === 1 ? "Di una penale ritrovata" : `Di ${c.penaliSenza} penali ritrovate`} non so chi guidava: non {c.penaliSenza === 1 ? "è" : "sono"} nella colonna.</p>}
      </section>

      <Esplodi id="mezzi" titolo="Il metro: la resa di ogni tipo di mezzo" riassunto={c.gruppi.map((g) => `${NOME_GRUPPO[g.gruppo]} ${pct(g.resa)}`).join(" · ")}>
        <p className="text-[14.5px]">Un furgone e una sponda non hanno lo stesso giro. Per questo un autista si confronta con chi guida lo stesso tipo di mezzo.</p>
      </Esplodi>

      <Porte titolo="Tutto il resto di GLS" gruppi={[
        { domanda: "Com'è andata", porte: [{ href: "/gls/controllo", titolo: "Com'è andata GLS", descr: "giorno per giorno, con la previsione" }, { href: "/gls/giornata", titolo: "Giornata tipo dell'autista", descr: "a che ora si parte, si consegna e si rientra" }] },
        { domanda: "Cosa fare", porte: [{ href: "/gls/mattina", titolo: "Controllo di ogni mattina", descr: "la resa di ieri e cosa chiudere" }, { href: "/gls/file", titolo: "Carica i file GLS", descr: "i file di ogni giorno" }, { href: "/costi/gls/mandati", titolo: "Penali e mandati GLS", descr: "quanto costano e cosa contestare" }] },
        ...(user.superAdmin || can(user, "gls.costi") ? [{ domanda: "Quanto costa", porte: [{ href: "/gls/pacco", titolo: "Costo di un pacco GLS", descr: "quanto costa e quanto rende" }, { href: "/conto-economico/rotta?cliente=gls", titolo: "Quanto costa una rotta", descr: "voce per voce" }] }] : []),
      ]} />
    </div>
  );
}
