import Link from "next/link";
import { Guida } from "@/components/Guida";
import { requireSuperAdmin } from "@/lib/auth";
import { datiPanoramica } from "@/lib/panoramica";
import { percheManca } from "@/domain/cruscotto";
import { fraseDecisioni } from "@/domain/coda";
import { costiDaDisegnare, fraseAzienda, salute, ultimiPieni, variazionePct, type Salute } from "@/domain/panoramica";
import { LineeMese, Scintilla, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { RottePrevisione } from "@/components/panoramica/RottePrevisione";
import { NumeroGrande, Riquadro, StatoArea, Testa, Variazione } from "@/components/panoramica/Pezzi";
import { eur, ggmm, infoMese, margineScritto, meseNome, num, ora, pct, puntoMese, rigaStime } from "./comune";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti di Cruscotto, Controlli e Da fare insieme: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Panoramica — FleetDSP" };

/**
 * Tutta l'azienda in una schermata (titolare 16/12/2026: «poche cose e chiare, e la possibilità di approfondire»).
 * Quattro numeri, un grafico, e una porta per area. Nessun conto nuovo: i numeri sono quelli di Cruscotto, Conto economico,
 * Controlli e Registro di completezza (src/lib/panoramica.ts).
 */
export default async function PanoramicaPage({ searchParams }: { searchParams: Promise<{ rv?: string; rds?: string; rt?: string; rc?: string; rm?: string }> }) {
  const sp = await searchParams;
  // il controllo sta qui e non solo nel layout: passando da una scheda all'altra Next non riesegue il layout
  await requireSuperAdmin();
  const d = await datiPanoramica();
  const s = d.soldi, { ultimo, prima } = ultimiPieni(s.amazon);
  const liv = d.controlli.livelli, dec = d.controlli.decisioni;
  const mesi = s.amazon.map(puntoMese);
  const perGruppo = (nomi: string[]) => d.controlli.perGruppo.filter((g) => nomi.includes(g.gruppo)).reduce((a, g) => ({ rossi: a.rossi + g.rosso, gialli: a.gialli + g.guarda }), { rossi: 0, gialli: 0 });
  const ciechi = (area: string) => d.controlli.ciechiPerArea?.[area] ?? 0;
  const statoPer = (rossi: number, gialli: number): { salute: Salute; testo: string } => { const sl = salute({ rossi, gialli, senzaDato: !liv }); return { salute: sl, testo: sl === "nd" ? "dato mancante" : sl === "ok" ? "in ordine" : [rossi ? `${rossi} da sistemare` : "", gialli ? `${gialli} da guardare` : ""].filter(Boolean).join(" · ") }; };
  const salutePer = (nomi: string[], area: string) => { const g = perGruppo(nomi); return statoPer(g.rossi, g.gialli + ciechi(area)); };
  const conDato = d.persone.mancano.filter((m) => m.mancano !== null), mancanoTot = conDato.reduce((a, m) => a + (m.mancano ?? 0), 0);
  const furgoni = d.mezzi.totale.disponibili;
  // scorecard: l'ultima settimana con un giudizio, e quante station sono Great o meglio (giudizi di Amazon)
  const qualitaSett = d.qualita?.settimanaGiudizi ?? null;
  const qualitaRighe = qualitaSett ? d.qualita!.righe.filter((x) => x.settimana === qualitaSett && x.giudizio !== null) : [];
  const qualitaTutte = qualitaRighe.length, qualitaAlte = qualitaRighe.filter((x) => x.giudizio !== "Fair" && x.giudizio !== "Poor").length;
  const nPoor = qualitaRighe.filter((x) => x.giudizio === "Poor").length, nFair = qualitaRighe.filter((x) => x.giudizio === "Fair").length;
  const saluteQualita: { salute: Salute; testo: string } = !qualitaSett ? { salute: "nd", testo: "scorecard non scaricata" } : nPoor ? { salute: "rosso", testo: `${nPoor} Poor${nFair ? ` · ${nFair} Fair` : ""}` } : nFair ? { salute: "guarda", testo: `${nFair} Fair` } : { salute: "ok", testo: "tutte Great o meglio" };
  const frase = fraseAzienda({ meseNome: ultimo ? meseNome(ultimo.mese) : null, marginePct: ultimo?.marginePct ?? null, stima: ultimo?.stato === "stima", rottePct: d.rotte?.pct ?? null, rossi: liv ? liv.rosso : null, puntiCiechi: d.controlli.puntiCiechi ?? 0 });

  const aree: { titolo: string; href: string; salute: { salute: Salute; testo: string }; domanda: string; righe: { nome: string; valore: string | null }[]; grafico?: React.ReactNode }[] = [
    {
      titolo: "Soldi", href: "/panoramica/soldi", salute: salutePer(["Amazon"], "Soldi"), domanda: "Guadagno? Dove vanno i soldi?",
      righe: [
        { nome: ultimo ? `Margine di ${meseNome(ultimo.mese)}` : "Margine", valore: ultimo ? eur(ultimo.margine) : null },
        { nome: "Costo per pacco consegnato", valore: s.costoPacco ? eur(s.costoPacco.costoPacco, 3) : null },
      ],
      grafico: <Scintilla valori={s.amazon.map((m) => (m.stato === "definitivo" || m.stato === "stima" ? m.marginePct : null))} />,
    },
    {
      titolo: "Persone", href: "/panoramica/persone", salute: salutePer(["Persone", "Buste paga"], "Persone"), domanda: "Ho le persone che servono?",
      righe: [
        { nome: "In forza oggi (SIC + STD)", valore: num(d.persone.inForza) },
        { nome: "Mancano per le rotte previste", valore: conDato.length ? num(mancanoTot) : null },
      ],
      grafico: <Scintilla valori={d.persone.inBusta.map((m) => (m.sic === null || m.std === null ? null : m.sic + m.std))} colore={COLORI.acqua} />,
    },
    {
      titolo: "Mezzi", href: "/panoramica/mezzi", salute: salutePer(["Mezzi"], "Mezzi"), domanda: "Ho i furgoni che servono?",
      righe: [
        { nome: "Furgoni per le rotte", valore: num(furgoni) },
        { nome: "Liberi nella settimana più carica", valore: num(d.mezzi.totale.liberi) },
      ],
    },
    {
      titolo: "Rotte e qualità", href: "/panoramica/amazon", salute: saluteQualita, domanda: "Come mi giudica Amazon?",
      righe: [
        { nome: "Rotte contro forecast, settimana", valore: d.rotte ? `${(d.rotte.pct ?? 0) > 0 ? "+" : ""}${pct(d.rotte.pct) ?? "—"}` : null },
        { nome: `Station Great o meglio${qualitaSett ? `, sett. ${qualitaSett.replace(/^\d{4}-W?/, "")}` : ""}`, valore: qualitaSett ? `${qualitaAlte} su ${qualitaTutte}` : null },
      ],
    },
    {
      titolo: "Controlli e dati", href: "/panoramica/controlli", salute: statoPer(liv?.rosso ?? 0, liv?.guarda ?? 0), domanda: "C'è qualcosa che non va?",
      righe: [
        { nome: "Controlli rossi, gialli, verdi", valore: liv ? `${liv.rosso} · ${liv.guarda} · ${liv.ok}` : null },
        { nome: "Dati che mancano oltre la scadenza", valore: num(d.controlli.puntiCiechi) },
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Testa area="Oggi · Panoramica" domanda="Come sta andando?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />
      <RottePrevisione vista={sp.rv} ds={sp.rds} tipo={sp.rt} rotte={sp.rc} misura={sp.rm} furgoni={d.mezzi.totale.disponibili === null ? null : Object.fromEntries(d.mezzi.flotta.map((f) => [f.ds, f.disponibili ?? 0]))} />

      {/* è la pagina d'ingresso del titolare (17/12/2026): Cruscotto e Da fare restano a un tocco */}
      <div className="-mt-2 flex flex-wrap gap-2 text-sm print:hidden">
        <Link href="/cruscotto" className="btn-secondary">Cruscotto, station per station</Link>
        <Link href="/home" className="btn-secondary">Da fare</Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta={ultimo ? `Margine Amazon di ${meseNome(ultimo.mese)}` : "Margine Amazon"} valore={ultimo ? pct(ultimo.marginePct) : null}
          info={ultimo ? infoMese(ultimo) : { stato: "mancante", nota: "Nessun mese pieno nell'anno." }}
          variazione={ultimo && prima && ultimo.marginePct !== null && prima.marginePct !== null ? <span className="text-[13px] text-ink-muted">{meseNome(prima.mese)}: <b className="font-semibold text-ink">{pct(prima.marginePct)}</b></span> : undefined}
          sotto={ultimo ? <>{eur(ultimo.margine)} su {eur(ultimo.ricavi)} di ricavi{rigaStime(ultimo) ? <span className="mt-0.5 block text-xs">{rigaStime(ultimo)}</span> : null}</> : "Serve un mese con le fatture fino all'ultimo giorno e tutti i costi."}
          href={ultimo ? `/conto-economico?mese=${ultimo.mese}` : "/conto-economico"} vai="Apri il Conto economico"
          guida={<Guida cosa="Il margine di Amazon nell'ultimo mese pieno: ricavi meno costi, in percentuale dei ricavi." da="Conto economico" come="Ricavi delle fatture Amazon meno personale, furgoni, carburante, pedaggi, parcheggi e altri costi dello stesso mese. Vale l'ultimo mese con le fatture fino all'ultimo giorno e senza voci mancanti." perche="È il numero che dice se il mese ha guadagnato." />} />
        <NumeroGrande etichetta={s.meseCorr ? `Fatturato Amazon di ${meseNome(s.meseCorr)}` : "Fatturato Amazon del mese"} valore={eur(s.fattCorr)}
          info={s.meseCorr && s.fattCorr !== null ? { stato: "parziale", periodo: s.taglioCorrMin === s.taglioCorrMax ? `01–${ggmm(s.taglioCorrMax)}` : `fino al ${ggmm(s.taglioCorrMin)}–${ggmm(s.taglioCorrMax)}`, fonte: "fatture Amazon" } : { stato: "mancante", nota: percheManca(d.falliti, "fatturato", "Nessuna fattura del mese in corso.") }}
          variazione={<Variazione pct={variazionePct(s.fattCorr, s.fattPrecStessiGiorni)} rispetto={`su ${meseNome(s.mesePrec)}, stessi giorni`} />}
          sotto={<>Da inizio anno: {eur(s.fattYtd) ?? "—"}</>} href="/fatture-amazon/fatturato" vai="Apri il Fatturato"
          guida={<Guida cosa="L'imponibile delle fatture Amazon del mese in corso, fino all'ultimo giorno fatturato." da="Fatturato" come="Somma delle righe di fattura del mese. Il confronto è con il mese prima negli stessi giorni, non con il mese intero." perche="Dice a che punto è il mese senza aspettare la fine." />} />
        <NumeroGrande etichetta="Rotte della settimana contro il forecast" valore={d.rotte ? `${(d.rotte.pct ?? 0) > 0 ? "+" : ""}${pct(d.rotte.pct) ?? "—"}` : null}
          info={d.rotte ? { stato: "parziale", periodo: `${ggmm(d.rotte.giorni[0])}–${ggmm(d.rotte.giorni.at(-1))}`, fonte: "giro del portale, Harmony e forecast" } : { stato: "mancante", nota: "Nessun giorno chiuso con le rotte scaricate." }}
          sotto={d.rotte ? <>{num(d.rotte.rotte)} rotte contro {num(d.rotte.forecast)} previste, negli stessi giorni, tutti i tipi insieme</> : "Si riempie dopo il giro del portale."}
          href="/portale-amazon#forecast" vai="Apri Rotte contro forecast"
          guida={<Guida cosa="Le rotte fatte nella settimana Amazon in corso contro quelle del forecast, negli stessi giorni." da="Dati Amazon" come="Solo i giorni chiusi con le rotte scaricate, contate come le paga Amazon; dove c'è Harmony valgono le rotte pagate." perche="È il primo segnale di una settimana sotto o sopra le attese." />} />
        <NumeroGrande etichetta="Decisioni che aspettano te" valore={dec ? num(dec.totale) : null}
          variazione={dec && dec.urgenti > 0 ? <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-danger"><span aria-hidden className="inline-block h-2 w-2 rounded-full bg-danger" />{dec.urgenti} urgenti</span> : undefined}
          info={dec?.nonLette.length ? { stato: "parziale", periodo: "oggi", fonte: "Da fare" } : undefined}
          sotto={dec?.prime.length ? <>La prima: {dec.prime[0].titolo}{dec.nonLette.length > 0 && <>. {fraseDecisioni(dec)}</>}</> : fraseDecisioni(dec)} href="/home" vai="Apri Da fare"
          guida={<Guida cosa="Quante voci ha la coda delle decisioni di oggi, e quante sono urgenti." da="Da fare" come="Semafori rossi e gialli, dati che mancano, eccezioni dei totali, anomalie, persone per le rotte, doppioni: una voce per caso." perche="Sono le cose che non si sistemano da sole." />} />
      </div>

      <Riquadro domanda="I ricavi coprono i costi, mese per mese?" risposta="Amazon: lo spazio tra le due linee è il margine. Un mese con il pallino vuoto non è pieno: si vedono solo i ricavi fatturati finora."
        guida={<Guida cosa="Ricavi e costi di Amazon per ogni mese dell'anno." da="Conto economico" come="Ricavi = fatture Amazon del mese. Costi = personale, furgoni, carburante, pedaggi, parcheggi e altri costi dello stesso mese, dalla contabilità dove c'è e dalla stima dove manca." perche="Fa vedere subito un mese in cui i costi salgono più dei ricavi." />}
        approfondisci={[{ href: "/panoramica/soldi", testo: "Panoramica dei soldi" }, { href: "/conto-economico", testo: "Conto economico" }]}>
        <LineeMese mesi={mesi} formato="euro" descrizione="Ricavi e costi di Amazon per mese"
          serie={[{ nome: "Ricavi", colore: COLORI.blu, valori: s.amazon.map((m) => m.ricavi) }, { nome: "Costi", colore: COLORI.arancio, valori: costiDaDisegnare(s.amazon) }]}
          extra={[{ nome: "Margine", valori: s.amazon.map(margineScritto) }]} />
        <VediNumeri colonne={["Mese", "Ricavi", "Costi", "Margine", "Stato"]} righe={s.amazon.map((m, i) => [mesi[i].nome, eur(m.ricavi), eur(m.costi), margineScritto(m), m.stato === "mancante" ? "manca qualcosa" : m.stato])} nota="Un mese parziale ha i ricavi solo fino all'ultimo giorno fatturato: il suo margine è provvisorio." />
      </Riquadro>

      <section aria-label="Le aree">
        <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-muted">Entra in un&apos;area</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {aree.map((a) => (
            <Link key={a.titolo} href={a.href} className="card group flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-lift">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[19px] font-bold tracking-[-0.01em] text-ink">{a.titolo}</div>
                {a.grafico}
              </div>
              <div className="mt-0.5 text-[13px] text-ink-muted">{a.domanda}</div>
              <dl className="mt-4 flex flex-col gap-2">
                {a.righe.map((r) => <div key={r.nome} className="border-t border-line pt-2"><dt className="text-[12px] leading-snug text-ink-muted">{r.nome}</dt><dd className="whitespace-nowrap text-[20px] font-semibold tabular-nums leading-tight text-ink">{r.valore ?? <span className="text-ink-faint">—</span>}</dd></div>)}
              </dl>
              <div className="mt-auto flex items-end justify-between gap-2 pt-4"><StatoArea salute={a.salute.salute} testo={a.salute.testo} /><span className="shrink-0 text-xs font-semibold text-brand">Apri <span aria-hidden>→</span></span></div>
            </Link>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-muted">Il pallino viene dai semafori dei <Link href="/controlli" className="underline hover:text-brand">Controlli</Link> e dai dati che mancano nel <Link href="/caricamenti?sezione=registro" className="underline hover:text-brand">Registro di completezza</Link>: rosso se c&apos;è un controllo grave, giallo se c&apos;è qualcosa da guardare o un dato che manca. Per «Rotte e qualità» vale il giudizio di Amazon nella scorecard.</p>
      </section>

      <section aria-label="Le station">
        <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-muted">Entra in una station</h2>
        <div className="flex flex-wrap gap-2">
          {Object.keys(s.perDs).map((k) => <Link key={k} href={`/panoramica/station?ds=${k}`} className="inline-flex h-11 items-center rounded-full border border-[#d5dbe3] bg-surface-raised px-5 text-[15px] font-semibold text-ink transition-colors hover:border-brand hover:text-brand">{k}</Link>)}
          <Link href="/panoramica/station" className="inline-flex h-11 items-center px-2 text-[13px] font-semibold text-brand hover:underline">Tutte a confronto <span aria-hidden className="ml-1">→</span></Link>
        </div>
        <p className="mt-2 text-xs text-ink-muted">Come va una station: soldi, rotte, persone, furgoni e giudizio di Amazon in una schermata, e dove sta tra le altre.</p>
      </section>

      <p className="text-sm text-ink-muted">Cerchi il dettaglio di tutte le station in una pagina? È nel <Link href="/cruscotto" className="font-semibold text-brand hover:underline">Cruscotto</Link>. Le cose da decidere sono in <Link href="/home" className="font-semibold text-brand hover:underline">Da fare</Link>.</p>
    </div>
  );
}
