import Link from "next/link";
import { Guida } from "@/components/Guida";
import { meseScritto, periodoMesi } from "@/lib/mesi";
import { requireSuperAdmin } from "@/lib/auth";
import { datiPanoramica } from "@/lib/panoramica";
import { NOME_VOCE, costiDaDisegnare, mesePieno, partiCosto, posto, postoScritto, ultimiPieni, variazionePct } from "@/domain/panoramica";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { METRICHE } from "@/domain/qualitaAmazon";
import type { VoceCosto } from "@/domain/conto/economico";
import { BarraParti, BarrePezzi, LineeMese, StrisciaConfronto, VediNumeri, type RigaStriscia } from "@/components/panoramica/Grafici";
import { fmt, type Formato } from "@/components/panoramica/formati";
import { COLORI } from "@/components/panoramica/colori";
import { NumeroGrande, Porte, Riquadro, Testa, Variazione } from "@/components/panoramica/Pezzi";
import { aMeseNome, DA, eur, ggmm, infoMese, margineScritto, meseNome, num, ora, pct, puntoMese, rigaStime, sopra } from "../comune";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti di Cruscotto, Controlli e Da fare insieme: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Una station in una schermata — FleetDSP" };

/** Dove si approfondisce ogni voce di costo: la pagina che ha le sue righe. */
const PAGINA_VOCE: Record<VoceCosto, string> = { personale: "/costi", mezzi: "/vehicles", carburante: "/fatture-amazon/carburante", pedaggi: "/carburante-telepass/telepass", parcheggi: "/fatture-amazon/rimborsi", altri: "/costi/consuntivo#fornitori" };
// i giudizi sono quelli di Amazon: il colore accompagna sempre il valore scritto e la legenda con le parole
const TINTA: Record<string, string> = { "Fantastic+": "bg-ok-soft text-ok", Fantastic: "bg-ok-soft text-ok", Great: "bg-info-soft text-info", Fair: "bg-warn-soft text-warn", Poor: "bg-danger-soft text-danger font-semibold" };
const sett = (w: string) => w.replace(/^\d{4}-W?/, "");
const conSegno = (x: number | null | undefined) => (x === null || x === undefined ? null : `${x > 0 ? "+" : x < 0 ? "−" : ""}${pct(Math.abs(x))}`);

/**
 * Una station in una schermata (titolare 17/12/2026: «fai la schermata per station»): come va DER2? Soldi, rotte, persone,
 * furgoni e giudizio di Amazon di una sola station, e dove sta tra le altre. Nessun conto nuovo: sono i numeri delle altre
 * panoramiche (Conto economico, Cruscotto, Persone per le rotte, scorecard), filtrati sulla station. Senza `?ds=` si sceglie.
 */
export default async function PanoramicaStationPage({ searchParams }: { searchParams: Promise<{ ds?: string }> }) {
  const sp = await searchParams;
  // il controllo sta qui e non solo nel layout: passando da una scheda all'altra Next non riesegue il layout
  await requireSuperAdmin();
  const d = await datiPanoramica();
  const s = d.soldi, q = d.qualita;
  const dsList = Object.keys(s.perDs);
  const chiesta = (sp.ds ?? "").trim().toUpperCase();
  const ds = dsList.includes(chiesta) ? chiesta : null;
  const pillola = (on: boolean) => `inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${on ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const scelta = (
    <nav aria-label="Scegli la station" className="-mx-1 -mt-2 flex items-center gap-2 overflow-x-auto px-1 pb-1 *:shrink-0 sm:flex-wrap">
      <Link href="/panoramica/station" scroll={false} aria-current={!ds ? "true" : undefined} className={pillola(!ds)}>Tutte</Link>
      {dsList.map((k) => <Link key={k} href={`/panoramica/station?ds=${k}`} scroll={false} aria-current={ds === k ? "true" : undefined} className={pillola(ds === k)}>{k}</Link>)}
    </nav>
  );

  // ── i numeri di una station, presi dai pezzi che le altre panoramiche usano già ──
  const settQ = q?.settimanaGiudizi ?? null;
  const rotteDi = (k: string) => d.rotte?.perDs.find((x) => x.ds === k) ?? null;
  const personeDi = (k: string) => d.persone.perDs.find((x) => x.ds === k) ?? null;
  const mancanoDi = (k: string) => d.persone.mancano.find((x) => x.ds === k) ?? null;
  const flottaDi = (k: string) => d.mezzi.flotta.find((x) => x.ds === k) ?? null;
  // persone e furgoni di oggi solo se si sono letti: altrimenti il numero manca, e la pagina scrive «—»
  const personeLette = (k: string) => { const x = personeDi(k); return x && x.inForza !== null ? x : null; };
  const furgoniLetti = (k: string) => { const x = flottaDi(k); return x && x.disponibili !== null ? x : null; };
  const giudizioDi = (k: string, w: string | null) => (w ? q?.righe.find((x) => x.ds === k && x.settimana === w) ?? null : null);
  const perRotta = (x: number | null, rotte: number | null) => (x === null || !rotte ? null : Math.round((x / rotte) * 100) / 100);

  if (!ds) {
    // il mese del confronto è lo stesso per tutte: l'ultimo mese pieno di tutta Amazon
    const meseTutte = ultimiPieni(s.amazon).ultimo?.mese ?? null;
    const giorniRotte = d.rotte ? (d.rotte.giorni.length === 1 ? ggmm(d.rotte.giorni[0]) : `${ggmm(d.rotte.giorni[0])}–${ggmm(d.rotte.giorni.at(-1))}`) : "";
    const schede = dsList.map((k) => {
      const m = meseTutte ? s.perDs[k].find((x) => x.mese === meseTutte) ?? null : null, r = rotteDi(k), p = personeLette(k), f = furgoniLetti(k), g = giudizioDi(k, settQ), man = mancanoDi(k);
      return { ds: k, righe: [
        { nome: meseTutte ? `Margine di ${meseNome(meseTutte)}` : "Margine", valore: m && mesePieno(m) ? `${pct(m.marginePct) ?? "—"}` : m && m.margine !== null ? "≈ provvisorio" : null, dopo: m && mesePieno(m) ? eur(m.margine) : null },
        // a una station può mancare qualche giorno che le altre hanno: allora le date di tutte non sono le sue
        { nome: `Rotte fatte contro previste${!r ? "" : r.giorni === d.rotte?.giorni.length ? `, ${giorniRotte}` : r.giorni === 1 ? ", un giorno" : `, ${r.giorni} giorni`}`, valore: r ? conSegno(r.pct) : null, dopo: r ? `${num(r.rotte)} su ${num(r.forecast) ?? "—"}` : null },
        { nome: "Persone, oggi", valore: p ? num(p.inForza) : null, dopo: man && man.mancano ? `mancano ${num(man.mancano)}` : null },
        { nome: "Furgoni che possono uscire", valore: f ? num(f.disponibili) : null, dopo: f && f.liberi !== null ? (f.liberi < 0 ? `ne mancano ${num(-f.liberi)}` : `ne avanzano ${num(f.liberi)}`) : null },
        { nome: settQ ? `Voto di Amazon, sett. ${sett(settQ)}` : "Voto di Amazon", valore: g?.giudizio ?? null, dopo: g && g.punteggio !== null ? `punteggio ${num(g.punteggio, g.punteggio % 1 ? 1 : 0)}` : null },
      ] };
    });
    return (
      <div className="flex flex-col gap-6">
        <Testa area={sopra("/panoramica/station", "Station")} domanda="Come va ogni station?" frase="Toccane una: soldi, rotte, persone, furgoni e giudizio di Amazon." alle={ora(d.calcolatoAlle)} falliti={d.falliti} />
        {scelta}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {schede.map((c) => (
            <Link key={c.ds} href={`/panoramica/station?ds=${c.ds}`} className="card group flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-lift">
              <div className="text-[26px] font-bold tracking-[-0.02em] text-ink">{c.ds}</div>
              <dl className="mt-3 flex flex-col gap-2">
                {c.righe.map((r) => <div key={r.nome} className="border-t border-line pt-2"><dt className="text-[12px] leading-snug text-ink-muted">{r.nome}</dt><dd className="text-[18px] font-semibold tabular-nums leading-tight text-ink">{r.valore ?? <span className="text-ink-faint">—</span>}{r.dopo && <span className="ml-2 text-[12px] font-normal text-ink-muted">{r.dopo}</span>}</dd></div>)}
              </dl>
              <div className="mt-auto pt-4 text-xs font-semibold text-brand">Apri {c.ds} <span aria-hidden>→</span></div>
            </Link>
          ))}
        </div>
        <p className="text-xs text-ink-muted">Rotte: solo i giorni chiusi di questa settimana, tutti i tipi insieme. Voti: Fantastic = ottimo, Great = buono, Fair = così così, Poor = scarso. «—» = il dato manca, non è zero. DLZ3 è dentro DLZ2, DVN5 e DVN6 dentro DVN1.</p>
        <p className="text-sm text-ink-muted">Tutte in una tabella: <Link href="/cruscotto#st" className="font-semibold text-brand hover:underline">Cruscotto, station per station</Link>.</p>
      </div>
    );
  }

  // ── la schermata di una station ──
  const serieMesi = s.perDs[ds];
  const pieni = ultimiPieni(serieMesi), ultimo = pieni.ultimo, prima = pieni.prima;
  const mesi = serieMesi.map(puntoMese);
  const amazonMese = ultimo ? s.amazon.find((m) => m.mese === ultimo.mese) ?? null : null;
  const amazonPieno = !!amazonMese && mesePieno(amazonMese);
  // le altre station nello stesso mese: solo quelle che in quel mese sono piene
  const nelMese = (k: string) => { const m = ultimo ? s.perDs[k].find((x) => x.mese === ultimo.mese) ?? null : null; return m && mesePieno(m) ? m : null; };
  const parti = ultimo ? partiCosto(ultimo) : [];
  const r = rotteDi(ds), p = personeLette(ds), man = mancanoDi(ds), f = furgoniLetti(ds), g = giudizioDi(ds, settQ);
  const idSt = d.idStation[ds];
  const conto = (mese?: string | null) => `/conto-economico?${mese ? `mese=${mese}&` : ""}ds=${ds}`;
  const hrefMezzi = idSt ? `/vehicles?station=${idSt}` : "/vehicles";
  const periodoPers = periodoMesi(d.persone.mesiPersonale, true) || undefined;
  const periodoMezzi = periodoMesi(d.mezzi.mesiMezzi, true) || undefined;
  const cpp = s.costoPaccoDs[ds] ?? null;

  // il confronto con «tutte le station» solo quando le rotte ci sono per tutte
  const rotteTutte = !!d.rotte && d.rotte.perDs.length >= dsList.length;

  // dove sta la station tra le altre: una riga per misura, tutte le station sulla stessa linea
  type Misura = { nome: string; periodo?: string; formato: Formato; verso: "alto" | "basso"; di: (k: string) => number | null; tutte: number | null; href: string };
  const misure: Misura[] = [
    { nome: "Margine sui ricavi", periodo: ultimo ? meseNome(ultimo.mese) : undefined, formato: "pct", verso: "alto", di: (k) => nelMese(k)?.marginePct ?? null, tutte: amazonPieno ? amazonMese!.marginePct : null, href: conto(ultimo?.mese) },
    { nome: "Ricavo per rotta", periodo: ultimo ? meseNome(ultimo.mese) : undefined, formato: "euro2", verso: "alto", di: (k) => { const m = nelMese(k); return m ? perRotta(m.ricavi, m.rotte) : null; }, tutte: amazonPieno ? perRotta(amazonMese!.ricavi, amazonMese!.rotte) : null, href: `/fatture-amazon/fatturato?ds=${ds}` },
    { nome: "Costo per rotta", periodo: ultimo ? meseNome(ultimo.mese) : undefined, formato: "euro2", verso: "basso", di: (k) => { const m = nelMese(k); return m ? perRotta(m.costi, m.rotte) : null; }, tutte: amazonPieno ? perRotta(amazonMese!.costi, amazonMese!.rotte) : null, href: conto(ultimo?.mese) },
    { nome: "Personale per rotta", periodo: periodoPers, formato: "euro2", verso: "basso", di: (k) => personeDi(k)?.persTotRotta ?? null, tutte: d.persone.persTotRotta, href: `/conto-economico?ds=${ds}#per-ds` },
    { nome: "Furgoni per rotta", periodo: periodoMezzi, formato: "euro2", verso: "basso", di: (k) => flottaDi(k)?.mezziRotta ?? null, tutte: d.mezzi.mezziRotta, href: `/conto-economico?ds=${ds}#per-ds` },
    { nome: "Costo per pacco consegnato", periodo: s.costoPacco?.mese ? meseNome(s.costoPacco.mese) : undefined, formato: "euro3", verso: "basso", di: (k) => s.costoPaccoDs[k]?.costoPacco ?? null, tutte: s.costoPacco?.costoPacco ?? null, href: `/costo-pacco?ds=${ds}` },
    { nome: "Rotte fatte contro previste", periodo: d.rotte ? `tutti i tipi insieme, ${ggmm(d.rotte.giorni[0])}–${ggmm(d.rotte.giorni.at(-1))}` : undefined, formato: "pct", verso: "alto", di: (k) => rotteDi(k)?.pct ?? null, tutte: rotteTutte ? d.rotte!.pct : null, href: "/portale-amazon#forecast" },
    { nome: "Punteggio di Amazon", periodo: settQ ? `sett. ${sett(settQ)}` : undefined, formato: "numero1", verso: "alto", di: (k) => giudizioDi(k, settQ)?.punteggio ?? null, tutte: null, href: `/qualita-amazon?ds=${ds}` },
  ];
  const strisce: (RigaStriscia & { verso: "alto" | "basso" })[] = misure.map((m) => {
    const punti = dsList.map((k) => ({ nome: k, valore: m.di(k) }));
    return { nome: m.nome, periodo: m.periodo, formato: m.formato, verso: m.verso, punti, riferimento: m.tutte !== null ? { nome: "tutta Amazon", valore: m.tutte } : null, dopo: postoScritto(posto(punti, ds, m.verso), m.verso), href: m.href };
  }).filter((x) => x.punti.some((pt) => pt.valore !== null));
  const postoMargine = posto(dsList.map((k) => ({ nome: k, valore: nelMese(k)?.marginePct ?? null })), ds, "alto");

  // scorecard: le ultime settimane, metrica per metrica (valori e giudizi di Amazon)
  const settimane = q ? q.settimane.slice(-6) : [];
  const soloSicurezza = (w: string) => !!q && (!q.qualitaFinoA || w > q.qualitaFinoA);
  const cella = (w: string) => q?.righe.find((x) => x.ds === ds && x.settimana === w) ?? null;
  const metriche = METRICHE.filter((m) => settimane.some((w) => { const c = cella(w); return !!c && (c.valori[m.id] !== null || c.metriche[m.id] !== null); }));
  const valMetrica = (m: (typeof METRICHE)[number], v: number | null) => (v === null ? "" : m.formato === "pct" ? num(v, 1)! : m.formato === "dpmo" ? num(v, 0)! : num(v, v % 1 ? 1 : 0)!);
  const bassi = g ? METRICHE.filter((m) => ["Fair", "Poor"].includes(g.metriche[m.id] ?? "")) : [];

  // cosa manca o scade nella station
  // i dati della station, e quelli che valgono per tutte le station insieme (es. il payroll)
  const ciechi = d.controlli.ciechiElenco.filter((c) => dsAmazon(c.station) === ds || c.station === "tutte");
  const scadenze = d.mezzi.scadenze.filter((x) => x.station && dsAmazon(x.station) === ds);
  // un elenco vuoto perché la lettura non è riuscita non è «non manca niente»
  const nonLetti = [d.controlli.datiNonLetti || (d.controlli.puntiCiechi === null ? "i dati che mancano" : null), d.falliti.includes("scadenze dei mezzi") ? "le scadenze dei furgoni" : null].filter(Boolean).join(" e ");
  const NOME_SCADENZA: Record<string, string> = { BOLLO: "Bollo", REVISIONE: "Revisione", ASSICURAZIONE: "Assicurazione" };

  const quando = ultimo ? aMeseNome(ultimo.mese) : "", inPerdita = (ultimo?.margine ?? 0) < 0;
  const frase = [
    !ultimo ? `Di ${ds} nessun mese ha già tutti i dati: i soldi qui sotto sono provvisori.` : `${quando[0].toUpperCase()}${quando.slice(1)} ${inPerdita ? "sono andati persi" : "sono rimasti"} ${ultimo.stato === "stima" ? "circa " : ""}${eur(ultimo.margine === null ? null : Math.abs(ultimo.margine))} su ${eur(ultimo.ricavi)} di ricavi (${pct(ultimo.marginePct)})${postoMargine && postoMargine.su > 1 ? `: per margine è ${postoMargine.posto}ª su ${postoMargine.su}` : ""}.`,
    r && r.pct !== null ? `Questa settimana ${r.pct === 0 ? "ha fatto le rotte previste" : `ha fatto ${r.pct > 0 ? "più" : "meno"} rotte del previsto (${conSegno(r.pct)}, tutti i tipi insieme)`}.` : null,
    p ? `Ha ${num(p.inForza)} persone${f ? ` e ${num(f.disponibili)} furgoni che possono uscire` : ""}.${man && man.mancano ? ` Per le rotte previste ${man.mancano === 1 ? "manca una persona" : `mancano ${num(man.mancano)} persone`}.` : ""}${f && f.liberi !== null && f.liberi < 0 ? ` Nel giorno più pieno ${f.liberi === -1 ? "manca un furgone" : `mancano ${num(-f.liberi)} furgoni`}.` : ""}` : null,
    g?.giudizio ? `Per Amazon è ${g.giudizio} (sett. ${sett(settQ!)}).` : null,
  ].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-6">
      <Testa area={sopra("/panoramica/station", "Station")} domanda={`Come va ${ds}?`} frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />
      {scelta}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta={ultimo ? `Quanto resta: ${ds}, ${meseNome(ultimo.mese)}` : `Quanto resta: ${ds}`} valore={ultimo ? eur(ultimo.margine) ?? "—" : null} info={ultimo ? infoMese(ultimo) : { stato: "mancante", nota: "Serve un mese con tutte le fatture e tutti i costi." }}
          variazione={ultimo && prima ? <Variazione pct={variazionePct(ultimo.margine, prima.margine)} rispetto={`su ${meseNome(prima.mese)}`} /> : undefined}
          sotto={ultimo ? <>{pct(ultimo.marginePct)} dei ricavi{amazonPieno && amazonMese!.marginePct !== null ? <> · tutta Amazon: {pct(amazonMese!.marginePct)}</> : null}{rigaStime(ultimo) ? <span className="mt-0.5 block text-xs">{rigaStime(ultimo)}</span> : null}</> : undefined}
          href={conto(ultimo?.mese)} vai="Vedi quanto resta alla station"
          guida={<Guida cosa="Ricavi meno costi della station nel suo ultimo mese completo." da={DA.conto} come="Ricavi delle fatture della station meno personale, furgoni, carburante, pedaggi, parcheggi e altri costi della station nello stesso mese." perche="È il risultato del mese della station." />} />
        <NumeroGrande etichetta="Rotte fatte contro previste" valore={r ? conSegno(r.pct) ?? "—" : null}
          info={r && d.rotte ? { stato: "parziale", periodo: `${r.giorni} ${r.giorni === 1 ? "giorno chiuso" : "giorni chiusi"}`, fonte: "giro del portale, Harmony e rotte previste" } : { stato: "mancante", nota: "Nessun giorno chiuso con le rotte di questa station." }}
          sotto={r ? <>{num(r.rotte)} fatte, {num(r.forecast) ?? "—"} previste, tutti i tipi insieme{rotteTutte && d.rotte!.pct !== null ? <> · tutte le station: {conSegno(d.rotte!.pct)}</> : null}</> : "Arrivano con il giro del portale."} href="/portale-amazon#forecast" vai="Vedi le rotte fatte"
          guida={<Guida cosa="Le rotte fatte dalla station nella settimana Amazon in corso contro quelle previste, negli stessi giorni." da={DA.rotte} come="Solo i giorni chiusi con le rotte scaricate, contate come le paga Amazon; dove c'è Harmony valgono le rotte pagate." perche="È il primo segnale di una settimana sopra o sotto il previsto." />} />
        <NumeroGrande etichetta="Persone, oggi" valore={p ? num(p.inForza) : null} info={p ? { stato: "definitivo", periodo: "oggi", fonte: `file HR ${d.persone.versioneOrganico ? meseScritto(d.persone.versioneOrganico) : "—"}, file dell'agenzia ${d.persone.versioneStd ?? "—"}` } : { stato: "mancante" }}
          sotto={p ? <>{num(p.sic)} dipendenti · {num(p.std)} somministrati{man ? (man.mancano === null ? ". Se bastano non lo so: mancano le rotte previste" : man.mancano ? <>. Per le rotte ne mancano {num(man.mancano)}</> : man.rinnovi ? <>. Bastano, ma solo se rinnovi almeno {man.rinnovi === 1 ? "un contratto" : `${num(man.rinnovi)} contratti`}</> : ". Bastano per le rotte previste") : null}</> : undefined}
          href="/personale-fabbisogno" vai="Vedi autisti e contratti"
          guida={<Guida cosa="Dipendenti (SIC) e somministrati (STD) in forza oggi nella station, e se bastano per le rotte previste." da="Il file HR, il file dell'agenzia per i somministrati e le rotte previste da Amazon" come="Dipendenti dal file HR, somministrati dal file dell'agenzia. «Ne mancano» = come in Autisti e contratti in scadenza: conta chi esce, suppone il rinnovo di tutti i somministrati in scadenza e scatta solo oltre la soglia d'allarme." perche="Dice se la station ha le persone per le rotte in arrivo." />} />
        <NumeroGrande etichetta="Furgoni che possono uscire, oggi" valore={f ? num(f.disponibili) : null} info={f ? { stato: "definitivo", periodo: "oggi", fonte: "elenco dei furgoni" } : { stato: "mancante" }}
          sotto={f ? <>{f.rottaMax !== null ? <>nel giorno più pieno (rotta massima) ne servono {num(f.rottaMax)} · </> : null}{f.liberi !== null ? (f.liberi < 0 ? <>ne mancano {num(-f.liberi)} · </> : <>ne avanzano {num(f.liberi)} · </>) : null}{num(f.officina)} in officina</> : undefined}
          href={hrefMezzi} vai="Vedi i furgoni della station"
          guida={<Guida cosa="I furgoni della station che oggi possono fare una rotta, contro quelli che servono nel giorno più pieno (rotta massima)." da="L'elenco dei furgoni del sito e il forecast di Amazon" come="In servizio, più i sostitutivi solo se coprono un mezzo segnato in officina (non si sommano). Ne avanzano = furgoni che possono uscire meno il giorno con più rotte da oggi in avanti, in questa settimana e nelle due dopo." perche="Dice se servono altri furgoni o se se ne possono restituire." />} />
      </div>

      <Riquadro id="confronto" domanda={`Dove sta ${ds} tra le altre station?`} risposta="Ogni punto è una station, quello blu è questa. Chi non ha il dato non ha il punto."
        guida={<Guida cosa="Otto misure della station messe accanto a quelle delle altre sei: margine, ricavo e costo per rotta, personale e furgoni per rotta, costo per pacco, rotte fatte contro previste, punteggio di Amazon." da="Il conto economico, il Cruscotto, il costo per pacco, le rotte fatte e la scorecard di Amazon" come="Ogni riga ha la sua scala, dal valore più basso al più alto. Ogni misura è quella della sua pagina, nello stesso periodo per tutte le station (scritto sotto il nome). Nel mese del margine entrano solo le station che in quel mese sono piene. «3ª più alta su 7» conta solo le station con il dato." perche="Un numero da solo non dice se è buono: accanto alle altre station si vede subito." />}
        approfondisci={[{ href: "/cruscotto#st", testo: "Tutte le station in una tabella" }, { href: "/controlli/anomalie", testo: "Anomalie dei numeri per rotta" }]}>
        <StrisciaConfronto scelto={ds} descrizione={`${ds} tra le altre station, misura per misura`} nomeRiferimento={strisce.some((x) => x.riferimento) ? "tutta Amazon" : undefined} righe={strisce} />
        <VediNumeri colonne={["Misura", "Periodo", ...dsList, "Tutta Amazon"]} righe={strisce.map((x) => [x.nome, x.periodo ?? null, ...x.punti.map((pt) => (pt.valore === null ? null : fmt(pt.valore, x.formato))), x.riferimento ? fmt(x.riferimento.valore, x.formato) : null])} nota="Il punteggio di Amazon non ha un totale: Amazon lo dà station per station." />
      </Riquadro>

      <div className="grid gap-4 xl:grid-cols-5">
        <Riquadro className="xl:col-span-3" domanda={`I ricavi di ${ds} coprono i costi, mese per mese?`} risposta="Lo spazio tra le due linee è quanto resta. Pallino vuoto = mese non finito, con i soli ricavi fatturati finora."
          guida={<Guida cosa="Ricavi e costi della station negli ultimi 12 mesi." da={DA.conto} come="Ricavi = fatture della station nel mese. Costi = tutte le voci del conto economico della station, dalla contabilità dove c'è e dalla stima dove manca." perche="Fa vedere un mese in cui i costi salgono più dei ricavi." />}
          approfondisci={[{ href: `/panoramica/soldi?ds=${ds}`, testo: `I soldi di ${ds}, mese per mese` }, { href: conto(ultimo?.mese), testo: "Quanto ci resta" }]}>
          <LineeMese mesi={mesi} formato="euro" descrizione={`Ricavi e costi di ${ds} per mese`} vaiA={`/panoramica/soldi?ds=${ds}&mese={mese}`}
            serie={[{ nome: "Ricavi", colore: COLORI.blu, valori: serieMesi.map((m) => m.ricavi) }, { nome: "Costi", colore: COLORI.arancio, valori: costiDaDisegnare(serieMesi) }]}
            extra={[{ nome: "Margine", valori: serieMesi.map(margineScritto) }]} />
          <VediNumeri colonne={["Mese", "Ricavi", "Costi", "Margine", "Rotte", "Stato"]} righe={serieMesi.map((m, i) => [mesi[i].nome, eur(m.ricavi), eur(m.costi), margineScritto(m), num(m.rotte), m.stato === "mancante" ? "manca qualcosa" : m.stato])} nota="≈ = provvisorio: il mese non è finito o manca una voce di costo." />
        </Riquadro>

        <Riquadro className="xl:col-span-2" domanda={ultimo ? `Dove sono andati i soldi di ${ds}, ${aMeseNome(ultimo.mese)}?` : `Dove vanno i soldi di ${ds}?`} risposta={parti.length ? `${NOME_VOCE[parti[0].voce]} è la voce più grande: ${pct(parti[0].quota * 100)} dei costi.` : undefined}
          guida={<Guida cosa="I costi della station nel suo ultimo mese completo, divisi per voce." da={DA.conto} come="Ogni voce in euro e in percentuale del totale dei costi dello stesso mese. Una voce che manca non compare: non è zero." perche="Dice dove ha senso guardare per primo." />}
          approfondisci={ultimo ? [{ href: conto(ultimo.mese), testo: "Le voci del conto economico" }, { href: `/costi?ds=${ds}`, testo: "Costo del personale Amazon" }] : undefined}>
          <BarraParti formato="euro" descrizione={`Costi di ${ds} per voce`} parti={parti.map((x) => ({ nome: NOME_VOCE[x.voce], valore: x.valore, href: PAGINA_VOCE[x.voce] }))} />
          {ultimo && ultimo.ricavi ? <p className="mt-3 text-xs text-ink-muted">Sul fatturato della station nello stesso mese: {parti.slice(0, 3).map((x) => `${NOME_VOCE[x.voce].toLowerCase()} ${pct((x.valore / ultimo.ricavi!) * 100)}`).join(", ")}.</p> : null}
        </Riquadro>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda={`${ds} ha persone e furgoni per le rotte?`} risposta="Se la barra arriva oltre il segno scuro, bastano."
          guida={<Guida cosa="Le persone in forza contro quelle che servono per le rotte previste, e i furgoni che possono uscire contro la rotta massima." da="Le persone in forza, l'elenco dei furgoni e il forecast di Amazon" come="Ne servono = rotte previste × persone per rotta di oggi, nella settimana con il buco più grande. Rotta massima = il giorno con più furgoni fuori da oggi in avanti, in questa settimana e nelle due dopo." perche="Sono le due cose che fermano una rotta: chi la guida e con che cosa." />}
          approfondisci={[{ href: "/personale-fabbisogno", testo: "Autisti e contratti in scadenza" }, { href: "/cruscotto#rm", testo: "Rotta massima per station" }, { href: hrefMezzi, testo: "I furgoni della station" }]}>
          {p && <BarrePezzi largoNome={64} descrizione={`Persone di ${ds} e persone che servono`} serie={[{ nome: "Dipendenti", colore: COLORI.blu }, { nome: "Somministrati", colore: COLORI.arancio }]} segnoNome={man && man.mancano !== null && man.necessari !== null ? "ne servono" : undefined}
            righe={[{ nome: "Persone", parti: [p.sic, p.std], segno: man && man.mancano !== null ? man.necessari : null, href: "/personale-fabbisogno", dopo: !man ? undefined : man.mancano === null ? "non lo so" : man.mancano ? `${man.mancano === 1 ? "manca" : "mancano"} ${num(man.mancano)}` : man.rinnovi ? `se rinnovi ${num(man.rinnovi)}` : "bastano", nota: man && man.mancano !== null ? `In forza ${num(p.inForza)}, ne servono ${num(man.necessari) ?? "—"} nella settimana del ${ggmm(man.settimana)}; rinnovi che servono come minimo: ${num(man.rinnovi)}` : undefined }]} />}
          {f && <div className="mt-4"><BarrePezzi largoNome={64} descrizione={`Furgoni di ${ds} e furgoni che servono nel giorno più pieno`} serie={[{ nome: "In servizio", colore: COLORI.acqua }, { nome: "Sostitutivi al posto di un mezzo in officina", colore: COLORI.giallo }]} segnoNome={f.rottaMax !== null ? "ne servono" : undefined}
            righe={[{ nome: "Furgoni", parti: [f.attivi, f.alPosto], segno: f.rottaMax, href: hrefMezzi, dopo: f.liberi === null ? (f.officina ? `${num(f.officina)} in officina` : undefined) : f.liberi < 0 ? `${f.liberi === -1 ? "manca" : "mancano"} ${num(-f.liberi)}` : `ne avanzano ${num(f.liberi)}` }]} /></div>}
          <VediNumeri colonne={["", "Ne ho", "Ne servono", "Bastano?"]} righe={[
            ["Persone", p ? num(p.inForza) : null, man && man.mancano !== null ? num(man.necessari) : null, man && man.mancano !== null ? (man.mancano ? `${man.mancano === 1 ? "manca" : "mancano"} ${num(man.mancano)}` : man.rinnovi ? `se rinnovi ${num(man.rinnovi)}` : "bastano") : null],
            ["Furgoni che possono uscire", f ? num(f.disponibili) : null, f ? num(f.rottaMax) : null, f && f.liberi !== null ? (f.liberi < 0 ? `${f.liberi === -1 ? "manca" : "mancano"} ${num(-f.liberi)}` : `ne avanzano ${num(f.liberi)}`) : null],
          ]} nota="Per le persone si conta anche chi esce nelle prossime settimane e chi si può rinnovare: per questo non è la differenza tra le due colonne." />
        </Riquadro>

        <Riquadro id="amazon" domanda={`Come giudica Amazon ${ds}?`} risposta={!q ? "Il giudizio di Amazon arriva con il giro del portale." : g?.giudizio ? `Sett. ${sett(settQ!)}: ${g.giudizio}${g.punteggio !== null ? `, punteggio ${num(g.punteggio, g.punteggio % 1 ? 1 : 0)}` : ""}.${bassi.length ? ` Fair o Poor: ${bassi.map((m) => m.sigla).join(", ")}.` : " Nessuna metrica è Fair o Poor."}` : "Amazon non ha ancora dato un giudizio a questa station."}
          guida={<Guida cosa="La scorecard di Amazon della station nelle ultime settimane: il punteggio e ogni metrica, con il valore e il giudizio." da={DA.giudizio} come="Valori e giudizi (Fantastic, Great, Fair, Poor) sono quelli di Amazon, letti dal giro del portale: il sito non li ricalcola e non mette soglie sue. Quello che manca resta vuoto, mai zero. Passa sopra una sigla per il suo nome completo." perche="Il giudizio pesa sui rapporti con Amazon e sugli incentivi: qui si vede su quale metrica la station perde punti." />}
          approfondisci={[{ href: `/qualita-amazon?ds=${ds}`, testo: "Come ci giudica Amazon" }, { href: `/costo-pacco/driver?ds=${ds}`, testo: "Pacchi non ricevuti (DNR), autista per autista" }, { href: `/incentivi-peak?ds=${ds}`, testo: "Premi di Natale da Amazon" }]}>
          {q && settimane.length > 0 && (
            <>
              {/* griglia fatta di riquadri e non una tabella: sul telefono le tabelle diventano schede */}
              <div className="min-w-0">
                <div role="table" aria-label={`Scorecard di ${ds} per settimana`} className="grid items-center gap-1 text-sm" style={{ gridTemplateColumns: `4.4rem repeat(${settimane.length}, minmax(0, 1fr))` }}>
                  <div role="row" className="contents">
                    <span role="columnheader" className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Sett.</span>
                    {settimane.map((w) => <span role="columnheader" key={w} className="text-center text-xs font-semibold text-ink-muted" title={soloSicurezza(w) ? "Solo sicurezza: la qualità non è ancora arrivata" : undefined}>{sett(w)}{soloSicurezza(w) ? "*" : ""}</span>)}
                  </div>
                  <div role="row" className="contents">
                    <span role="rowheader" className="text-[13px] font-semibold text-ink">Punteggio</span>
                    {settimane.map((w) => { const c = cella(w), gg = c?.giudizio ?? null, ha = c?.punteggio !== null && c?.punteggio !== undefined; return <span role="cell" key={w}><Link href={`/qualita-amazon?settimana=${w}&ds=${ds}`} title={`Settimana ${sett(w)}: ${ha ? `punteggio ${num(c!.punteggio, 1)}` : "punteggio non ancora dato"}${gg ? `, ${gg}` : ""}`} className={`flex h-8 items-center justify-center rounded-[5px] text-[12px] font-semibold tabular-nums sm:text-[13px] ${gg ? TINTA[gg] : "bg-surface-sunken text-ink-faint"} ${soloSicurezza(w) ? "opacity-60" : ""}`}>{ha ? num(c!.punteggio, c!.punteggio! % 1 ? 1 : 0) : ""}</Link></span>; })}
                  </div>
                  {metriche.map((m) => (
                    <div role="row" key={m.id} className="contents">
                      <span role="rowheader" className="cursor-help truncate text-[12px] text-ink sm:text-[13px]" title={`${m.nome}${m.cosa ? `. ${m.cosa}` : ""} ${m.meglio === "alto" ? "Più alto è meglio." : "Più basso è meglio."}`}>{m.sigla}</span>
                      {settimane.map((w) => { const c = cella(w), v = c?.valori[m.id] ?? null, gg = c?.metriche[m.id] ?? null; return <span role="cell" key={w} title={`${m.sigla}, settimana ${sett(w)}: ${v === null ? "valore non ancora dato" : `${valMetrica(m, v)}${m.formato === "pct" ? "%" : ""}`}${gg ? `, ${gg}` : ""}`} className={`flex h-7 items-center justify-center overflow-hidden rounded-[5px] text-[11px] tabular-nums sm:text-[12px] ${gg ? TINTA[gg] : v !== null ? "bg-surface-sunken text-ink" : "bg-surface-sunken text-ink-faint"}`}>{valMetrica(m, v)}</span>; })}
                    </div>
                  ))}
                </div>
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-ok-soft align-middle" />Fantastic o Fantastic+</span>
                <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-info-soft align-middle" />Great</span>
                <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-warn-soft align-middle" />Fair</span>
                <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-danger-soft align-middle" />Poor</span>
                <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-surface-sunken align-middle" />senza giudizio</span>
              </p>
              <p className="mt-1 text-xs text-ink-muted">DCR, POD, CC, DVIC e VSA: più alto è meglio. DPMO (difetti per milione): più basso è meglio.{settimane.some(soloSicurezza) ? " * = solo la sicurezza: la qualità non è ancora arrivata." : ""}</p>
            </>
          )}
        </Riquadro>
      </div>

      <Riquadro id="manca" domanda={`Cosa manca o scade a ${ds}?`} risposta={ciechi.length || scadenze.length || (man && man.rinnovi) ? undefined : nonLetti ? `In quello che ho letto non manca e non scade niente, ma adesso non riesco a leggere ${nonLetti}.` : "✓ I dati della station che dovevano esserci ci sono, e nessun furgone ha scadenze nelle prossime 8 settimane."}
        guida={<Guida cosa="I dati della station che dovevano già esserci, le scadenze dei suoi furgoni (bollo, revisione, assicurazione scritti nella scheda) e i contratti di somministrati da rinnovare per coprire le rotte." da="Il Registro di completezza, le schede dei mezzi e i contratti dei somministrati" come="Un dato manca quando la sua scadenza è passata (stesse regole del Registro). Scadenze dei mezzi: bollo, revisione e assicurazione nelle prossime 8 settimane. Rinnovi: quanti dei contratti di somministrati in scadenza servono come minimo." perche="Sono le cose della station che non si sistemano da sole." />}
        approfondisci={[{ href: "/caricamenti?sezione=registro", testo: "Cosa c'è e cosa manca" }, { href: "/home", testo: "Da fare" }, { href: "/controlli", testo: "Cosa non torna" }]}>
        {(ciechi.length > 0 || scadenze.length > 0 || (man && man.rinnovi > 0)) && (
          <ul className="flex flex-col">
            {ciechi.map((c) => <li key={`${c.dato}|${c.station}`} className="border-t border-line first:border-t-0"><Link href={c.href} className="group flex items-baseline justify-between gap-3 py-2"><span className="min-w-0 text-sm text-ink"><span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full bg-danger align-middle" /><b className="font-semibold">Manca: {c.dato}</b>{c.station === "tutte" ? " (tutte le station)" : c.station !== ds ? ` (${c.station})` : ""}{c.mancaDal ? <span className="text-ink-muted"> · da {/^\d{4}-\d{2}$/.test(c.mancaDal) ? meseScritto(c.mancaDal) : ggmm(c.mancaDal)}</span> : null}</span><span aria-hidden className="shrink-0 text-ink-faint group-hover:text-brand">→</span></Link></li>)}
            {scadenze.map((x, i) => <li key={`${x.tipo}|${x.scadenza}|${i}`} className="border-t border-line first:border-t-0"><Link href={hrefMezzi} className="group flex items-baseline justify-between gap-3 py-2"><span className="min-w-0 text-sm text-ink"><span aria-hidden className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${x.passata ? "bg-danger" : "bg-warn"}`} /><b className="font-semibold">{NOME_SCADENZA[x.tipo] ?? x.tipo} di un furgone</b><span className="text-ink-muted"> · {x.passata ? "scaduta il" : "scade il"} {ggmm(x.scadenza)}</span></span><span aria-hidden className="shrink-0 text-ink-faint group-hover:text-brand">→</span></Link></li>)}
            {man && man.rinnovi > 0 && <li className="border-t border-line first:border-t-0"><Link href="/personale-fabbisogno" className="group flex items-baseline justify-between gap-3 py-2"><span className="min-w-0 text-sm text-ink"><span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full bg-warn align-middle" /><b className="font-semibold">{man.rinnovi === 1 ? "Un contratto di somministrato" : `Almeno ${num(man.rinnovi)} contratti di somministrati`} da rinnovare</b><span className="text-ink-muted"> · per coprire le rotte previste</span></span><span aria-hidden className="shrink-0 text-ink-faint group-hover:text-brand">→</span></Link></li>}
          </ul>
        )}
      </Riquadro>

      <Porte titolo={`Approfondisci ${ds}`} gruppi={[
        { domanda: "I soldi della station", porte: [
          { href: conto(), titolo: "Quanto ci resta", descr: `ricavi e costi di ${ds}, mese per mese` },
          { href: `/panoramica/soldi?ds=${ds}`, titolo: "Panoramica dei soldi", descr: "ricavo e costo per rotta, mese da scegliere" },
          { href: `/fatture-amazon/fatturato?ds=${ds}`, titolo: "Fatturato", descr: "per mese e classe; rotte e € per rotta" },
          { href: `/costo-pacco?ds=${ds}`, titolo: "Costo di un pacco Amazon", descr: "costo, ricavo e quanto resta per pacco" },
          { href: `/costi?ds=${ds}`, titolo: "Costo del personale Amazon", descr: "la stima e poi il costo vero" },
        ] },
        { domanda: "Rotte e Amazon", porte: [
          { href: `/fatture-amazon/forecast?ds=${ds}`, titolo: "Rotte previste", descr: "le prossime settimane e la stima del mese" },
          { href: "/portale-amazon#forecast", titolo: "Rotte fatte", descr: "la settimana in corso, contro quelle previste" },
          { href: `/qualita-amazon?ds=${ds}`, titolo: "Come ci giudica Amazon", descr: "punteggio e giudizio, settimana per settimana" },
          { href: `/incentivi-peak?ds=${ds}`, titolo: "Premi di Natale da Amazon", descr: "quanto spetta, quanto è pagato, cosa contestare" },
        ] },
        { domanda: "Persone e furgoni", porte: [
          { href: "/personale-fabbisogno", titolo: "Autisti e contratti in scadenza", descr: "quante ne servono nelle prossime settimane" },
          { href: `/personale-buste/anagrafica?station=${ds}`, titolo: "Scheda dei dipendenti", descr: "i dipendenti della station" },
          { href: `/personale-buste/archivio?station=${ds}`, titolo: "Cedolini", descr: "i cedolini della station" },
          { href: hrefMezzi, titolo: "Elenco dei furgoni", descr: "le targhe della station" },
          ...(idSt ? [{ href: `/dashboard?station=${idSt}`, titolo: "Situazione per station", descr: "furgoni e canoni" }] : []),
          { href: `/telematica/mappa?station=${ds}`, titolo: "Mappa della telematica", descr: "dove sono i furgoni adesso" },
        ] },
      ]} />
    </div>
  );
}
