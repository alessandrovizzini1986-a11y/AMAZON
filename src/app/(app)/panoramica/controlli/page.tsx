import Link from "next/link";
import { Guida } from "@/components/Guida";
import { requireSuperAdmin } from "@/lib/auth";
import { datiPanoramica } from "@/lib/panoramica";
import { BarreClassifica, BarrePezzi, VediNumeri } from "@/components/panoramica/Grafici";
import { NumeroGrande, Porte, Riquadro, Testa } from "@/components/panoramica/Pezzi";
import { fraseDecisioni } from "@/domain/coda";
import { DA, eur, ggmm, meseCorto, num, ora, sopra } from "../comune";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti di Cruscotto, Controlli e Da fare insieme: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Panoramica di controlli e dati — FleetDSP" };

// colori di stato del sito (rosso, giallo, verde, grigio): sempre con il numero o la parola accanto, mai da soli
const STATO = { rosso: "#b3261e", giallo: "#d99400", verde: "#17754a", grigio: "#c5cbd3" };
const GRAVITA: Record<string, { classe: string; nome: string }> = { alta: { classe: "badge-danger", nome: "urgente" }, media: { classe: "badge-warn", nome: "da fare" }, bassa: { classe: "badge-neutral", nome: "quando puoi" } };

/**
 * Controlli e dati in una schermata: c'è qualcosa che non va? mi manca qualche dato? I numeri sono i semafori dei Controlli,
 * la coda delle decisioni di Da fare e il Registro di completezza: qui si contano e si mettono in fila, senza regole nuove.
 */
export default async function PanoramicaControlliPage() {
  // il controllo sta qui e non solo nel layout: passando da una scheda all'altra Next non riesegue il layout
  await requireSuperAdmin();
  const d = await datiPanoramica();
  const c = d.controlli, liv = c.livelli;
  const conSoldi = c.semafori.filter((s) => (s.euro ?? 0) > 0 && s.livello !== "ok").sort((a, b) => (b.euro ?? 0) - (a.euro ?? 0));
  const soldi = conSoldi.reduce((a, s) => a + (s.euro ?? 0), 0);
  const gruppi = [...c.perGruppo].sort((a, b) => b.rosso - a.rosso || b.guarda - a.guarda);
  const mancaOra = c.matrice.map((r) => ({ ...r, manca: r.celle.reduce((a, x) => a + x.mancante, 0) })).filter((r) => r.manca > 0).sort((a, b) => b.manca - a.manca);
  const frase = liv
    ? `${liv.rosso === 0 ? "Nessun controllo è rosso" : `${liv.rosso} ${liv.rosso === 1 ? "controllo è rosso" : "controlli sono rossi"}`} e ${liv.guarda} ${liv.guarda === 1 ? "è" : "sono"} da guardare, su ${c.semafori.length}.${soldi > 0 ? ` In gioco ci sono circa ${eur(soldi)}.` : ""}${c.puntiCiechi ? ` ${c.puntiCiechi} ${c.puntiCiechi === 1 ? "dato manca" : "dati mancano"} oltre la scadenza${mancaOra.length ? `: il più indietro è «${mancaOra[0].nome}»` : ""}.` : c.puntiCiechi === 0 ? " Nessun dato manca oltre la scadenza." : ""}`
    : "I controlli non sono disponibili in questo momento.";
  const cella = (x: { ok: number; parziale: number; atteso: number; mancante: number }) => x.mancante > 0 ? { classe: "bg-danger-soft text-danger font-semibold", testo: String(x.mancante), titolo: `${x.mancante} station senza il dato, scadenza passata` }
    : x.ok + x.parziale > 0 && x.atteso === 0 ? { classe: "bg-ok-soft text-ok", testo: "✓", titolo: x.parziale ? "c'è, in parte fino a un giorno" : "c'è per tutte le station" }
      : x.ok + x.parziale > 0 ? { classe: "bg-ok-soft text-ok", testo: "✓·", titolo: `c'è per ${x.ok + x.parziale} station; ${x.atteso} lo aspettano, non ancora dovuto` }
        : x.atteso > 0 ? { classe: "bg-surface-sunken text-ink-muted", testo: "…", titolo: "atteso: non ancora dovuto" } : { classe: "text-ink-faint", testo: "", titolo: "non previsto" };

  return (
    <div className="flex flex-col gap-6">
      <Testa area={sopra("/panoramica/controlli", "Controlli e dati")} domanda="C'è qualcosa che non va?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta="Controlli rossi" valore={liv ? num(liv.rosso) : null} unita={liv ? `su ${c.semafori.length}` : undefined} info={liv ? { stato: "definitivo", periodo: "adesso", fonte: "Controlli" } : { stato: "mancante" }}
          sotto={liv ? <>{num(liv.guarda)} da guardare · {num(liv.ok)} in ordine{liv.nd ? <> · {num(liv.nd)} senza dato</> : null}</> : undefined} href="/controlli" vai="Apri tutti i controlli"
          guida={<Guida cosa="Quanti controlli del sito hanno casi aperti gravi (rossi), quanti hanno qualcosa da guardare (gialli) e quanti sono in ordine." da="Controlli" come="Ogni controllo ricalcola i suoi casi; quelli segnati «gestito» non contano più." perche="Rosso vuol dire soldi o regole in gioco: va guardato per primo." />} />
        <NumeroGrande etichetta="Soldi in gioco nei controlli" valore={liv ? eur(soldi) : null} info={liv ? { stato: "stima", periodo: "casi aperti", fonte: "Controlli" } : { stato: "mancante" }}
          sotto={conSoldi.length ? <>Il più grande: {conSoldi[0].titolo}</> : liv ? "Nessun controllo aperto ha un importo calcolabile." : undefined} href="/home" vai="Apri le decisioni di oggi"
          guida={<Guida cosa="La somma degli importi in gioco nei controlli aperti: pagati in più, da recuperare, da contestare." da="Controlli" come="Solo i controlli che sanno calcolare un importo; gli altri non entrano nella somma." perche="Mette in ordine le cose da fare per quanto valgono." />} />
        <NumeroGrande etichetta="Decisioni che aspettano te" valore={c.decisioni ? num(c.decisioni.totale) : null} info={c.decisioni ? { stato: c.decisioni.nonLette.length ? "parziale" : "definitivo", periodo: "oggi", fonte: "Da fare" } : { stato: "mancante" }}
          sotto={c.decisioni ? <>{num(c.decisioni.urgenti)} urgenti · ci sono dentro anche i controlli aperti{c.decisioni.nonLette.length > 0 && <>. {fraseDecisioni(c.decisioni)}</>}</> : undefined} href="/home" vai="Apri Da fare"
          guida={<Guida cosa="Le voci della coda delle decisioni di oggi." da="Da fare" come="Una voce per ogni caso: semafori, dati che mancano, eccezioni dei totali, anomalie, persone per le rotte, doppioni. I controlli rossi e gialli sono già compresi: non si sommano ai numeri qui accanto." perche="Sono le cose che non si sistemano da sole." />} />
        <NumeroGrande etichetta="Dati che mancano oltre la scadenza" valore={num(c.puntiCiechi)} info={c.puntiCiechi !== null ? { stato: c.datiNonLetti ? "parziale" : "definitivo", periodo: "oggi", fonte: "Registro di completezza" } : { stato: "mancante" }}
          sotto={mancaOra.length ? <>Il più indietro: {mancaOra[0].nome}</> : c.datiNonLetti ? `Adesso non riesco a leggere ${c.datiNonLetti}.` : c.puntiCiechi === 0 ? "Tutti i dati dovuti ci sono." : undefined} href="/caricamenti?sezione=registro" vai="Apri il Registro di completezza"
          guida={<Guida cosa="Quante coppie dato e station hanno almeno un mese mancante con la scadenza passata: sono i punti ciechi." da={DA.registro} come="Per ogni dato c'è una scadenza decisa dal titolare; passata quella, se il dato non c'è è un punto cieco." perche="I numeri che dipendono da quei dati sono parziali o stimati." />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="In quale area ci sono più problemi?" risposta="Ogni barra sono i controlli di un'area: rossi, da guardare, in ordine."
          guida={<Guida cosa="I controlli del sito divisi per area, con il loro stato." da="Controlli" come="Si contano i controlli per livello: rosso = casi gravi aperti, giallo = casi da guardare, verde = nessun caso, grigio = il dato per fare il controllo non c'è." perche="Dice da dove cominciare." />}
          approfondisci={[{ href: "/controlli", testo: "Tutti i controlli" }, { href: "/personale-buste/controlli", testo: "Controlli sulle buste" }]}>
          <BarrePezzi descrizione="Controlli per area e stato" serie={[{ nome: "Rossi", colore: STATO.rosso }, { nome: "Da guardare", colore: STATO.giallo }, { nome: "In ordine", colore: STATO.verde }, { nome: "Senza dato", colore: STATO.grigio }]}
            righe={gruppi.map((g) => ({ nome: g.gruppo, parti: [g.rosso, g.guarda, g.ok, g.nd], href: "/controlli", dopo: g.rosso ? `${g.rosso} ${g.rosso === 1 ? "rosso" : "rossi"}` : g.guarda ? `${g.guarda} da guardare` : "in ordine" }))} largoNome={88} />
          <VediNumeri colonne={["Area", "Rossi", "Da guardare", "In ordine", "Senza dato"]} righe={gruppi.map((g) => [g.gruppo, g.rosso, g.guarda, g.ok, g.nd])} />
        </Riquadro>

        <Riquadro domanda="Dove ci sono più soldi in gioco?" risposta={conSoldi.length ? "I controlli aperti che hanno un importo, dal più grande." : "Nessun controllo aperto ha un importo calcolabile."}
          guida={<Guida cosa="I controlli aperti con i soldi in gioco: pagati in più, da recuperare o da contestare." da="Controlli" come="L'importo lo calcola ogni controllo sui suoi casi aperti. I controlli senza importo non compaiono qui." perche="Un'ora spesa sul primo vale più di un'ora sull'ultimo." />}
          approfondisci={[{ href: "/home", testo: "Decisioni di oggi" }, { href: "/controlli/anomalie", testo: "Anomalie per rotta" }]}>
          <BarreClassifica nomeSopra formato="euro" descrizione="Soldi in gioco per controllo" colore={STATO.rosso} righe={conSoldi.slice(0, 6).map((s) => ({ nome: s.titolo, valore: s.euro, href: s.href, nota: s.dettaglio, dopo: s.casi !== null ? `${num(s.casi)} ${s.casi === 1 ? "caso" : "casi"}` : undefined }))} />
          {conSoldi.length > 0 && <VediNumeri colonne={["Controllo", "Casi", "In gioco"]} righe={conSoldi.map((s) => [s.titolo, num(s.casi), eur(s.euro)])} />}
        </Riquadro>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Riquadro className="xl:col-span-3" domanda="Quali dati ho, mese per mese?" risposta="Una riga per dato, una colonna per mese. Il numero rosso dice quante station non hanno il dato, con la scadenza passata."
          guida={<Guida cosa="Il Registro di completezza in piccolo: per ogni dato che il sito riceve e per gli ultimi mesi, se c'è, se è atteso o se manca." da={DA.registro} come="✓ = c'è per tutte le station; ✓· = c'è per alcune e le altre non sono ancora dovute; … = atteso, non ancora dovuto; numero rosso = station senza il dato dopo la scadenza." perche="Un numero rosso qui spiega perché altrove un numero è parziale o stimato." />}
          approfondisci={[{ href: "/caricamenti?sezione=registro", testo: "Registro di completezza" }, { href: "/caricamenti", testo: "Carica un file" }]}>
          {/* griglia fatta di riquadri e non una tabella: sul telefono le tabelle diventano schede, e questa deve restare una griglia */}
          <div role="table" aria-label="Dati per mese" className="grid items-center gap-x-1 gap-y-1 text-sm" style={{ gridTemplateColumns: `minmax(7.25rem, 1fr) repeat(${c.mesiRegistro.length}, minmax(1.4rem, 2.75rem))` }}>
            <div role="row" className="contents">
              <span role="columnheader" className="text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">Dato</span>
              {c.mesiRegistro.map((m) => <span role="columnheader" key={m} className="text-center text-xs font-semibold text-ink-muted">{meseCorto(m)}</span>)}
            </div>
            {c.matrice.map((r) => (
              <div role="row" key={r.id} className="contents">
                <span role="rowheader" className="line-clamp-2 pr-1 text-[12px] font-medium leading-tight text-ink sm:text-[13px]" title={r.nome}>{r.nome}</span>
                {r.celle.map((x, i) => { const k = cella(x); return <span role="cell" key={i}><Link href="/caricamenti?sezione=registro" title={`${r.nome}, ${meseCorto(c.mesiRegistro[i])}: ${k.titolo}`} className={`flex h-7 items-center justify-center rounded-[5px] text-[13px] tabular-nums ${k.classe}`}>{k.testo}<span className="sr-only">{k.titolo}</span></Link></span>; })}
              </div>
            ))}
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span><span className="mr-1 inline-flex h-4 w-5 items-center justify-center rounded-[4px] bg-ok-soft text-ok">✓</span>c&apos;è</span>
            <span><span className="mr-1 inline-flex h-4 w-5 items-center justify-center rounded-[4px] bg-surface-sunken">…</span>atteso, non ancora dovuto</span>
            <span><span className="mr-1 inline-flex h-4 w-5 items-center justify-center rounded-[4px] bg-danger-soft font-semibold text-danger">3</span>station senza il dato, scadenza passata</span>
          </p>
        </Riquadro>

        <Riquadro className="xl:col-span-2" domanda="Cosa devo decidere per primo?" risposta={[c.coda.length ? "Le prime voci della coda di oggi, in ordine di gravità e di soldi in gioco." : null, fraseDecisioni(c.decisioni)].filter(Boolean).join(" ")}
          guida={<Guida cosa="Le prime decisioni della coda di Da fare." da="Da fare" come="Ordine: gravità, scadenza passata, soldi in gioco, scadenza. Il sito propone, tu decidi." perche="È il punto da cui partire la mattina." />}
          approfondisci={[{ href: "/home", testo: "Tutte le decisioni" }]}>
          <ol className="flex flex-col">
            {c.coda.map((v, i) => (
              <li key={i} className="border-t border-line first:border-t-0">
                <Link href="/home" className="group block py-2.5">
                  <span className="flex items-start justify-between gap-3"><span className="text-sm font-semibold text-ink group-hover:text-brand">{v.titolo}</span><span className={`${GRAVITA[v.gravita]?.classe ?? "badge-neutral"} shrink-0`}>{GRAVITA[v.gravita]?.nome ?? v.gravita}</span></span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">{v.contesto}</span>
                  {(v.euro || v.scadenza) && <span className="mt-0.5 block text-xs text-ink-muted">{v.euro ? <>In gioco: <b className="font-semibold text-ink">{eur(v.euro)}</b></> : null}{v.euro && v.scadenza ? " · " : ""}{v.scadenza ? <>entro il {ggmm(v.scadenza)}</> : null}</span>}
                </Link>
              </li>
            ))}
          </ol>
        </Riquadro>
      </div>

      <Porte gruppi={[
        { domanda: "Cosa non va?", porte: [
          { href: "/controlli", titolo: "Tutti i controlli", descr: "una riga per controllo, con i casi aperti" },
          { href: "/home", titolo: "Da fare", descr: "le decisioni di oggi, con le scelte e le conseguenze" },
          { href: "/controlli/anomalie", titolo: "Anomalie dei numeri per rotta", descr: "costi e ricavi per rotta fuori dal solito" },
        ] },
        { domanda: "Le buste e i documenti sono a posto?", porte: [
          { href: "/personale-buste/controlli", titolo: "Controlli sulle buste", descr: "forfait, assenze non retribuite, trattenute, carenza" },
          { href: "/compliance", titolo: "Documenti da mandare", descr: "cosa caricare sul portale di Amazon: chi, entro quando" },
          { href: "/fatture-amazon/contestare", titolo: "Rotte da contestare", descr: "pagate meno della tariffa" },
        ] },
        { domanda: "I numeri tornano tra le pagine?", porte: [
          { href: "/controlli/totali", titolo: "Totali a confronto", descr: "persone, mezzi e rotte contati nelle varie pagine" },
          { href: "/uso", titolo: "Uso del sito", descr: "quali pagine si usano davvero" },
          { href: "/audit", titolo: "Chi ha fatto cosa", descr: "il registro delle attività del sito" },
        ] },
        { domanda: "Che dati ho, e cosa manca?", porte: [
          { href: "/caricamenti", titolo: "Carica un file", descr: "ogni file: caricato fino a quando, e dove si carica" },
          { href: "/caricamenti?sezione=registro", titolo: "Registro di completezza", descr: "dato per dato, station per station, mese per mese" },
          { href: "/portale-amazon", titolo: "Rotte fatte", descr: "il giro del portale e cosa c'è nel sito" },
        ] },
        { domanda: "Dove sono i file?", porte: [
          { href: "/personale-buste/archivio", titolo: "Cedolini", descr: "tutti i cedolini, voce per voce" },
          { href: "/archivio", titolo: "File già caricati", descr: "i file trascinati, chi li ha caricati" },
        ] },
      ]} />
    </div>
  );
}
