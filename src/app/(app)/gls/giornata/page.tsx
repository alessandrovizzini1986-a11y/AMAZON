import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { SelettoreMese } from "@/components/SelettoreMese";
import { LineeSerie, ScaricaExcel } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { requireSuperAdmin } from "@/lib/auth";
import { etichettaMese, isMese, meseSpostato } from "@/lib/mesi";
import { datiGiornataTipo, mesiGiornataTipo } from "@/lib/gls/controllo";
import { NOME_GRUPPO, meseAnnoPrima, type GruppoMezzo } from "@/domain/gls/controllo";
import { NOME_ORARIO, NOME_TRATTO, ORARI, TRATTI, durataScritta, giornataTipo, hhmm, trattiDella, type GiornataTipo, type Tratto } from "@/domain/gls/giornataTipo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Giornata tipo dell'autista GLS — FleetDSP" };

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const n = (x: number | null | undefined) => (x == null ? "—" : x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions));
const nome = (g: GiornataTipo["gruppo"]) => (g === "TOTALE" ? "Tutti i mezzi" : NOME_GRUPPO[g as GruppoMezzo]);
const COLORE: Record<Tratto, string> = { carico: COLORI.grigio, viaggio: COLORI.giallo, consegne: COLORI.blu, ritiri: COLORI.arancio, rientro: COLORI.acqua, chiusura: "#8792a2" };

/** La fascia oraria di un gruppo: sopra carico → viaggio → consegne → rientro → chiusura, sotto i ritiri (che si fanno mentre si consegna). */
function Fascia({ t, da, a }: { t: GiornataTipo; da: number; a: number }) {
  const tratti = trattiDella(t), x = (m: number) => `${((m - da) / (a - da)) * 100}%`, w = (p: { da: number; a: number }) => `${((p.a - p.da) / (a - da)) * 100}%`;
  if (!tratti.length) return <p className="text-sm text-ink-muted">Per {nome(t.gruppo).toLowerCase()} non ci sono orari da disegnare.</p>;
  return (
    <div role="img" aria-label={`${nome(t.gruppo)}: ${tratti.map((p) => `${NOME_TRATTO[p.tratto].toLowerCase()} dalle ${hhmm(p.da)} alle ${hhmm(p.a)}`).join(", ")}`}>
      <div className="relative h-5 rounded-sm bg-surface">{tratti.filter((p) => p.tratto !== "ritiri").map((p) => <span key={p.tratto} title={`${NOME_TRATTO[p.tratto]}: ${hhmm(p.da)}–${hhmm(p.a)}`} className="absolute inset-y-0 border-r-2 border-white" style={{ left: x(p.da), width: w(p), background: COLORE[p.tratto] }} />)}</div>
      <div className="relative mt-0.5 h-2.5 rounded-sm bg-surface">{tratti.filter((p) => p.tratto === "ritiri").map((p) => <span key={p.tratto} title={`Ritiri: ${hhmm(p.da)}–${hhmm(p.a)}`} className="absolute inset-y-0 rounded-sm" style={{ left: x(p.da), width: w(p), background: COLORE.ritiri }} />)}</div>
    </div>
  );
}

export default async function GiornataTipoPage({ searchParams }: { searchParams: Promise<{ mese?: string; gruppo?: string }> }) {
  await requireSuperAdmin();
  const oggi = oggiRoma(), sp = await searchParams;
  const mesi = await mesiGiornataTipo();
  // di base l'ultimo mese chiuso che ha le consegne; se nessuno le ha, l'ultimo con il log
  const chiusi = mesi.filter((m) => m.mese < oggi.slice(0, 7));
  const predefinito = [...chiusi].reverse().find((m) => m.consegne > 0)?.mese ?? [...mesi].reverse().find((m) => m.consegne > 0)?.mese ?? chiusi.at(-1)?.mese ?? meseSpostato(oggi.slice(0, 7), -1);
  const mese = isMese(sp.mese) ? sp.mese : predefinito;
  const d = await datiGiornataTipo(`${mese}-01`, `${mese}-31`);
  const tipi = giornataTipo(d.giornate), tot = tipi.find((t) => t.gruppo === "TOTALE") ?? null;
  // lo stesso mese dell'anno prima, se nel sito c'è: si disegna in trasparenza sotto ogni fascia
  const mesePrima = meseAnnoPrima(mese), haPrima = mesi.some((m) => m.mese === mesePrima);
  const prima = haPrima ? giornataTipo((await datiGiornataTipo(`${mesePrima}-01`, `${mesePrima}-31`)).giornate) : [];
  const scelto = tipi.find((t) => t.gruppo === sp.gruppo) ?? tot;
  const nomeMese = etichettaMese(mese).toLowerCase();
  const tutti = [...tipi, ...prima].flatMap((t) => trattiDella(t)), da = tutti.length ? Math.floor((Math.min(...tutti.map((p) => p.da)) - 20) / 60) * 60 : 480, a = tutti.length ? Math.ceil((Math.max(...tutti.map((p) => p.a)) + 20) / 60) * 60 : 1140;
  const ore = Array.from({ length: (a - da) / 60 + 1 }, (_, i) => da + i * 60);
  const href = (m: string, g?: string) => `/gls/giornata?mese=${m}${g && g !== "TOTALE" ? `&gruppo=${encodeURIComponent(g)}` : ""}`;
  const fasce = scelto ? [...new Set([...scelto.fasceConsegne, ...scelto.fasceRitiri].map((f) => f.minuti))].filter((m) => m >= da - 60 && m <= a + 60).sort((x, y) => x - y) : [];
  const quota = (xs: { minuti: number; quota: number }[], m: number) => { const f = xs.find((x) => x.minuti === m); return f ? f.quota * 100 : xs.length ? 0 : null; };
  const righeTabella: [string, (t: GiornataTipo) => string][] = [
    ...ORARI.map((k): [string, (t: GiornataTipo) => string] => [NOME_ORARIO[k], (t) => hhmm(t.orari[k])]),
    ["Carico in magazzino", (t) => durataScritta(t.caricoMin)], ["In giro", (t) => durataScritta(t.inGiroMin)], ["Giornata intera", (t) => durataScritta(t.giornataMin)],
    ["Giornate contate", (t) => n(t.giornate)], ["di cui con gli orari del log", (t) => n(t.conLog)], ["di cui con le consegne", (t) => n(t.conConsegne)], ["di cui con i ritiri", (t) => n(t.conRitiri)],
  ];
  const mancaQualcosa = d.giorniCon.consegne < d.giorniCon.log || d.giorniCon.ritiri < d.giorniCon.log;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/giornata" title="Giornata tipo dell'autista"
        subtitle="A che ora un autista di GLS arriva in magazzino, parte, fa la prima consegna, finisce, ritira e rientra: la giornata «di mezzo» del mese, per tipo di mezzo. Non è la media: è la mediana, così un rientro alle dieci di sera non la sposta." />
      <div className="flex flex-wrap items-end gap-3">
        <SelettoreMese value={mese} href="/gls/giornata" da={mesi[0]?.mese ?? "2026-03"} mesiAvanti={0} ricorda={false} />
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/gls/controllo?mese=${mese}&mezzi=1`} className="btn-secondary">Com&apos;è andata il mese</Link>
          <Link href={`/gls/file?mese=${mese}`} className="btn-secondary">Quali file mancano</Link>
        </div>
      </div>

      {!tot ? (
        <section className="card p-4 md:p-5">
          <p className="font-semibold">Per {nomeMese} non c&apos;è ancora una giornata da calcolare.</p>
          <p className="mt-1 text-sm text-ink-muted">Servono il log giornaliero (orari di arrivo, partenza e rientro), le stampe delle consegne e dei ritiri e il mandato. Di questo mese nel sito ci sono: log di {n(d.giorniCon.log)} giorni, consegne di {n(d.giorniCon.consegne)}, ritiri di {n(d.giorniCon.ritiri)}. <Link href={`/gls/file?mese=${mese}`} className="font-semibold text-brand underline">Vai a caricare i file</Link></p>
        </section>
      ) : (<>
        <section id="sintesi" className="card scroll-mt-28 p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">{etichettaMese(mese)}: la giornata di un autista<Guida cosa="Gli orari della giornata tipo, su tutti i mezzi." da="Log giornaliero di GLS (arrivo, partenza, rientro, fine giro), stampa delle consegne (ora di ogni esito), stampe dei ritiri (ora di ogni esito e zona), mandato (quali palmari hanno fatto una rotta)." come="Per ogni autista e giorno si prendono i suoi orari; la giornata tipo è la mediana di ogni orario sulle giornate da lunedì a venerdì. Fine consegne = l'ora in cui ha chiuso il 95% degli esiti (gli ultimi uno o due spesso si chiudono in sede dopo il rientro). I ritiri hanno la zona, non il palmare: la zona si lega al palmare con il pannello dello stesso giorno, solo se quel giorno la zona è di un palmare solo." perche="Dice com'è fatta una giornata normale: quanto dura il carico, quando si è nel pieno delle consegne, quando cominciano i ritiri." /></h2>
          <p className="mb-3 text-[15px]">Arriva in magazzino alle <b>{hhmm(tot.orari.e1)}</b> e parte alle <b>{hhmm(tot.orari.u1)}</b>. Prima consegna alle <b>{hhmm(tot.orari.primaConsegna)}</b>, a metà alle {hhmm(tot.orari.metaConsegne)}, finisce di consegnare alle <b>{hhmm(tot.orari.fineConsegne)}</b>.{tot.orari.primoRitiro !== null ? <> I ritiri vanno dalle {hhmm(tot.orari.primoRitiro)} alle {hhmm(tot.orari.ultimoRitiro)}.</> : null} Rientra alle <b>{hhmm(tot.orari.e2)}</b> e chiude alle <b>{hhmm(tot.orari.u2)}</b>.</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <a href="#orari" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Giornata intera</span><span className="text-[24px] font-bold leading-tight">{durataScritta(tot.giornataMin)}</span><span className="text-xs text-ink-muted">dall&apos;arrivo alla fine del giro</span></a>
            <a href="#orari" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Carico in magazzino</span><span className="text-[24px] font-bold leading-tight">{durataScritta(tot.caricoMin)}</span><span className="text-xs text-ink-muted">dall&apos;arrivo alla partenza</span></a>
            <a href="#orari" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">In giro</span><span className="text-[24px] font-bold leading-tight">{durataScritta(tot.inGiroMin)}</span><span className="text-xs text-ink-muted">dalla partenza al rientro</span></a>
            <a href="#orari" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Giornate contate</span><span className="text-[24px] font-bold leading-tight">{n(tot.giornate)}</span><span className="text-xs text-ink-muted">{n(tot.conLog)} con gli orari del log, {n(tot.conConsegne)} con le consegne</span></a>
          </div>
          <p className={`mt-3 text-xs ${mancaQualcosa ? "rounded-control border border-warn bg-warn-soft px-3 py-2 text-ink" : "text-ink-muted"}`}>Di {nomeMese} nel sito ci sono: log di {n(d.giorniCon.log)} {d.giorniCon.log === 1 ? "giorno" : "giorni"}, consegne di {n(d.giorniCon.consegne)}, ritiri con l&apos;orario di {n(d.giorniCon.ritiri)}, pannello dei ritiri di {n(d.giorniCon.pannello)}.{mancaQualcosa ? <> Gli orari di consegne e ritiri sono calcolati solo sui giorni che hanno la loro stampa. <Link href={`/gls/file?mese=${mese}`} className="font-semibold text-brand underline">Carica quelle che mancano</Link></> : null}</p>
        </section>

        <section id="fasce" className="card scroll-mt-28 p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">La giornata sull&apos;orologio, per tipo di mezzo<Guida cosa="Una fascia per ogni tipo di mezzo: i tratti della giornata, uno dopo l'altro, sull'asse delle ore. Sotto, più sottile, quando si fanno i ritiri." da="Gli stessi orari della tabella qui sotto." come="Carico = dall'arrivo alla partenza. Viaggio = dalla partenza alla prima consegna. Consegne = dalla prima al 95% degli esiti. Rientro = dall'ultima cosa fatta (consegna o ritiro) al rientro in magazzino. Chiusura = dal rientro alla fine del giro. I ritiri si fanno mentre si consegna: per questo hanno una riga loro." perche="A colpo d'occhio si vede chi parte prima, chi finisce prima e chi fa ritiri fino a sera." /></h2>
          {prima.length > 0 && <p className="mb-2 text-sm text-ink-muted">Sotto ogni fascia, più chiara, la stessa di {etichettaMese(mesePrima).toLowerCase()}: un anno prima{prima[0] ? <> (giornata di {durataScritta(prima[0].giornataMin)}, fine consegne alle {hhmm(prima[0].orari.fineConsegne)})</> : null}.</p>}
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">{TRATTI.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-2.5 w-4 rounded-sm" style={{ background: COLORE[k] }} />{NOME_TRATTO[k]}</span>)}</div>
          <div className="flex flex-col gap-3">
            {tipi.map((t) => (
              <div key={t.gruppo} className="grid grid-cols-1 items-center gap-1 md:grid-cols-[150px_1fr]">
                <div className="text-sm"><b>{nome(t.gruppo)}</b> <span className="text-xs text-ink-muted">· {n(t.giornate)} {t.giornate === 1 ? "giornata" : "giornate"}</span></div>
                <div className="flex flex-col gap-1">
                  <Fascia t={t} da={da} a={a} />
                  {prima.find((x) => x.gruppo === t.gruppo) && <div className="opacity-40" title={`${etichettaMese(mesePrima)}, un anno prima`}><Fascia t={prima.find((x) => x.gruppo === t.gruppo)!} da={da} a={a} /></div>}
                </div>
              </div>
            ))}
            <div className="grid grid-cols-1 md:grid-cols-[150px_1fr]" aria-hidden><span /><div className="relative h-4 text-[11px] text-ink-muted">{ore.map((m, i) => <span key={m} className={`absolute -translate-x-1/2 ${i % 2 ? "hidden sm:inline" : ""}`} style={{ left: `${((m - da) / (a - da)) * 100}%` }}>{String(m / 60).padStart(2, "0")}</span>)}</div></div>
          </div>
        </section>

        <section id="curva" className="card scroll-mt-28 p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Quando si consegna e quando si ritira<Guida cosa="Per ogni mezz'ora, che parte delle consegne e dei ritiri della giornata si chiude in quella mezz'ora." da="L'ora di ogni esito nelle stampe delle consegne e dei ritiri." come="Esiti chiusi nella mezz'ora ÷ tutti gli esiti del gruppo nel periodo. Le due linee sommano ognuna a 100%." perche="Si vede il pieno delle consegne in tarda mattinata e quello dei ritiri nel pomeriggio." /></h2>
          <nav aria-label="Tipo di mezzo" className="mb-3 flex gap-2 overflow-x-auto pb-1 text-sm">{tipi.map((t) => <Link key={t.gruppo} href={href(mese, t.gruppo) + "#curva"} className={`shrink-0 rounded-full border px-3 py-1.5 ${scelto?.gruppo === t.gruppo ? "border-brand bg-brand text-white" : "border-line"}`}>{nome(t.gruppo)}</Link>)}</nav>
          {scelto && fasce.length >= 2 ? (
            <LineeSerie formato="pct" differenza={false} daZero descrizione={`Quota di consegne e ritiri per mezz'ora, ${nome(scelto.gruppo).toLowerCase()}, ${nomeMese}`}
              periodi={fasce.map((m, i) => ({ chiave: String(m), etichetta: m % 60 === 0 ? hhmm(m).slice(0, 2) : "", stretta: m % 120 === 0 ? hhmm(m).slice(0, 2) : "", nome: `dalle ${hhmm(m)} alle ${hhmm(m + 30)}`, nota: i === 0 ? undefined : undefined }))}
              serie={[{ nome: "Consegne", colore: COLORI.blu, valori: fasce.map((m) => quota(scelto.fasceConsegne, m)) }, { nome: "Ritiri", colore: COLORI.arancio, valori: fasce.map((m) => quota(scelto.fasceRitiri, m)) }]} />
          ) : <p className="text-sm text-ink-muted">Per {nomeMese} non ci sono stampe di consegne o ritiri da cui disegnare la curva.</p>}
        </section>

        <section id="orari" className="card scroll-mt-28 p-4 md:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[19px] font-semibold">Gli orari, tipo per tipo<Guida cosa="Tutti gli orari e le durate della giornata tipo, un tipo di mezzo per colonna, e su quante giornate sono calcolati." da="Log, consegne, ritiri e mandato del mese." come="Ogni cella è la mediana delle giornate di quel tipo (lunedì–venerdì). Gli orari del log entrano solo dalle giornate con i quattro orari completi e in ordine. «Non abbinato» = rotte di cui non si sa il mezzo." perche="Un furgone e una motrice non hanno la stessa giornata: le motrici consegnano poco e ritirano fino a sera." /></h2>
            <ScaricaExcel file={`GLS_giornata_tipo_${mese}`} colonne={["Voce", ...tipi.map((t) => nome(t.gruppo))]} righe={righeTabella.map(([voce, f]) => [voce, ...tipi.map((t) => f(t))])} nota="Mediana delle giornate da lunedì a venerdì. Orari in ore e minuti." />
          </div>
          {/* sul telefono resta una tabella che scorre di lato: a schede sarebbero sedici schede da sette righe */}
          <div className="relative overflow-x-auto">
            <table className="table-base text-[13px] [&_td]:whitespace-nowrap [&_td]:px-2 [&_th]:px-2 [&_th]:normal-case [&_th]:tracking-normal" data-tabella="larga" data-tabella-intera>
              <thead><tr><ThSpiegato cosa="L'orario o la durata. Le ultime righe dicono su quante giornate è calcolata la colonna.">Voce</ThSpiegato>{tipi.map((t) => <ThSpiegato key={t.gruppo} className="text-right" cosa={t.gruppo === "TOTALE" ? "Tutte le rotte abbinate a un mezzo nostro, insieme." : `Le rotte fatte con ${nome(t.gruppo).toLowerCase()}.`}>{nome(t.gruppo)}</ThSpiegato>)}</tr></thead>
              <tbody>{righeTabella.map(([voce, f], i) => <tr key={voce} className={i === ORARI.length || i === ORARI.length + 3 ? "border-t-2 border-line" : ""}><td className={i >= ORARI.length + 3 ? "text-ink-muted" : "font-semibold"}>{voce}</td>{tipi.map((t) => <td key={t.gruppo} className={`text-right ${i >= ORARI.length + 3 ? "text-ink-muted" : ""}`}>{f(t)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>

        <Esplodi id="mesi" titolo="Che cosa c'è, mese per mese" riassunto={<>{n(mesi.filter((m) => m.consegne > 0).length)} mesi con le stampe delle consegne, {n(mesi.filter((m) => m.log > 0).length)} con il log.</>}>
          <p className="mb-2 text-sm text-ink-muted">Quanti giorni di ogni mese hanno il log e le consegne nel sito: la giornata tipo di un mese vale quanto i giorni che ha.<Guida cosa="Per ogni mese, i giorni che hanno il log giornaliero e quelli che hanno la stampa delle consegne." da="I file di GLS caricati in «Carica i file GLS»." come="Si contano i giorni distinti." perche="Per sapere di quali mesi la giornata tipo è completa e di quali mancano le stampe." /></p>
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr><ThSpiegato cosa="Il mese; toccandolo si apre la sua giornata tipo.">Mese</ThSpiegato><ThSpiegato className="text-right" cosa="Giorni del mese con il log giornaliero.">Giorni con il log</ThSpiegato><ThSpiegato className="text-right" cosa="Giorni del mese con la stampa delle consegne.">Giorni con le consegne</ThSpiegato></tr></thead>
            <tbody>{mesi.map((m) => <tr key={m.mese} className={m.mese === mese ? "font-semibold" : ""}><td><Link href={href(m.mese)} className="text-brand underline">{etichettaMese(m.mese)}</Link></td><td className="text-right">{n(m.log)}</td><td className="text-right">{n(m.consegne)}</td></tr>)}</tbody>
            <tfoot><tr className="font-bold"><td>Totale</td><td className="text-right">{n(mesi.reduce((t, m) => t + m.log, 0))}</td><td className="text-right">{n(mesi.reduce((t, m) => t + m.consegne, 0))}</td></tr></tfoot>
          </table>
        </Esplodi>
      </>)}
    </div>
  );
}
