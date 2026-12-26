import { Guida } from "@/components/Guida";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { puoAprire } from "@/components/navModel";
import { datiPanoramica } from "@/lib/panoramica";
import { percheManca } from "@/domain/cruscotto";
import { SPIEGA_DISPONIBILI } from "@/domain/flotta/stati";
import { BarreClassifica, BarrePezzi, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { NumeroGrande, Porte, Riquadro, Testa } from "@/components/panoramica/Pezzi";
import { RiconsegneInEvidenza } from "@/components/RiconsegneInEvidenza";
import { DA, eur, ggmm, num, ora, pct } from "../comune";
import { periodoMesi } from "@/lib/mesi";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti di Cruscotto, Controlli e Da fare insieme: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Bastano i furgoni? — FleetDSP" };

const NOME_SCADENZA: Record<string, string> = { BOLLO: "bollo", REVISIONE: "revisione", ASSICURAZIONE: "assicurazione" };

/**
 * Mezzi in una schermata: ho i furgoni che servono? da chi li noleggio? quanto costano per rotta? I numeri sono quelli del
 * Cruscotto (flotta, rotta massima, costi per rotta) e dell'elenco dei mezzi; sotto, le porte verso le pagine di sempre.
 * La vede chi vede i Mezzi: senza i costi (solo super admin) e, per chi non apre il Forecast, senza la rotta massima.
 */
export default async function PanoramicaMezziPage() {
  // la panoramica dei mezzi la vede chi vede la Situazione per station, non i driver (titolare 17/12/2026): i costi restano al solo super admin, la rotta
  // massima (che viene dal forecast di Amazon) a chi può aprire il Forecast. Il controllo sta qui e non solo nel layout.
  const user = await requireUser();
  if (!can(user, "dashboard.station")) redirect("/");
  const titolare = !!user.superAdmin, conForecast = titolare || can(user, "forecast.view");
  const apre = (h: string) => puoAprire(user, h.split("#")[0].split("?")[0]);
  const d = await datiPanoramica();
  // furgoni che possono uscire: la regola del Cruscotto (un sostitutivo copre un guasto, non si somma)
  const m = d.mezzi, perRotte = m.totale.disponibili;
  const stretta = [...m.flotta].filter((f) => f.liberi !== null).sort((a, b) => (a.liberi ?? 0) - (b.liberi ?? 0))[0];
  const sotto = m.flotta.filter((f) => (f.liberi ?? 0) < 0);
  const quotaMezzi = m.mezziRotta !== null && m.fattRottaMezzi ? (m.mezziRotta / m.fattRottaMezzi) * 100 : null;
  const periodoMezzi = periodoMesi(m.mesiMezzi, true) || undefined;
  const totNol = m.perNoleggiatore.reduce((a, n) => a + n.mezzi, 0);
  // sostitutivi che prendono il posto di un mezzo segnato in officina: solo questi entrano nel numero
  const alPosto = m.totale.alPosto ?? 0;
  // «Sì» solo se di ogni station si sa quanti ne servono, e bastano in tutte: con una che manca non si risponde per tutte
  const ignote = m.flotta.filter((f) => f.liberi === null).map((f) => f.ds);
  const oggi = `Oggi possono uscire ${num(perRotte)} furgoni.`;
  const frase = perRotte === null ? "Non riesco a contare i furgoni adesso. Ricarica la pagina."
    : !conForecast ? oggi
      : sotto.length ? `No, non bastano a ${sotto.map((f) => f.ds).join(", ")}: nel giorno più pieno ${sotto.map((f) => `${num(-f.liberi!)} in meno a ${f.ds}`).join(", ")}.${ignote.length ? ` Di ${ignote.join(", ")} non lo so.` : ""} ${oggi}`
        : ignote.length === m.flotta.length || m.totale.liberi === null && !ignote.length ? `Non lo so dire: mi manca quanti ne servono. ${oggi}`
          : ignote.length ? `Non lo so dire per tutte: manca ${ignote.join(", ")}. Nelle altre bastano. ${oggi}`
            : `Sì, per le rotte previste finora: oggi possono uscire ${num(perRotte)} furgoni e nel giorno più pieno ne avanzano ${num(m.totale.liberi)}.${stretta ? ` Dove ne avanzano meno: ${stretta.ds} (${num(stretta.liberi)}).` : ""}`;
  const scadute = m.scadenze.filter((x) => x.passata), inArrivo = m.scadenze.filter((x) => !x.passata);

  return (
    <div className="flex flex-col gap-6">
      <Testa area="Mezzi" domanda="Bastano i furgoni?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />
      {can(user, "vehicle.manage") && <RiconsegneInEvidenza riquadro />}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta="Furgoni che possono uscire, oggi" valore={num(perRotte)} info={perRotte === null ? { stato: "mancante", nota: "Non riesco a leggere l'elenco dei furgoni." } : { stato: "definitivo", periodo: "oggi", fonte: "elenco dei furgoni" }}
          sotto={perRotte === null ? undefined : <>{num(m.totale.attivi)} in servizio{alPosto > 0 ? <> + {num(alPosto)} sostitutivi al posto di mezzi in officina</> : null} · {num(m.totale.officina)} in officina{m.gls.disponibili ? <> · GLS a parte: {num(m.gls.disponibili)}</> : null}</>} href="/vehicles" vai="Vedi l'elenco dei furgoni"
          guida={<Guida cosa="I furgoni che oggi possono fare una rotta nelle 7 station Amazon." da="L'elenco dei furgoni del sito" come={`${SPIEGA_DISPONIBILI} È lo stesso numero del Cruscotto. GLS è contato a parte.`} perche="Si confronta con i furgoni che servono nel giorno più pieno." />} />
        {conForecast && <NumeroGrande etichetta="Ne avanzano nel giorno più pieno" valore={num(m.totale.liberi)} info={m.totale.liberi !== null ? { stato: "stima", periodo: m.settimaneRottaMax.length ? `da oggi, sett. ${m.settimaneRottaMax.map((w) => w.week).join(", ")}` : undefined, fonte: "rotte previste ed elenco dei furgoni" } : { stato: "mancante", nota: perRotte === null ? "Non riesco a leggere l'elenco dei furgoni." : percheManca(d.falliti, "furgoniLiberi", "Mancano le rotte previste delle prossime settimane.") }}
          sotto={stretta ? (stretta.liberi ?? 0) < 0 ? <>A {stretta.ds} {stretta.liberi === -1 ? "ne manca" : "ne mancano"} {num(-stretta.liberi!)}</> : <>Dove ne avanzano meno: {stretta.ds}, {num(stretta.liberi)}</> : undefined} href={titolare ? "/cruscotto#cap" : "/fatture-amazon/forecast/storico#furgoni"} vai="Vedi station per station"
          guida={<Guida cosa="Quanti furgoni avanzano, sommando le station, nel giorno più pieno di ognuna, da oggi e per le prossime settimane." da="Il forecast di Amazon e l'elenco dei furgoni del sito" come="Furgoni che possono uscire meno la rotta massima prevista, station per station, poi sommati (come nel Cruscotto). I giorni già passati di questa settimana non contano. Negativo = i furgoni non bastano." perche="Dice se servono altri furgoni, o se se ne possono restituire." />} />}
        {titolare && <><NumeroGrande etichetta="Costo dei furgoni per rotta" valore={eur(m.mezziRotta, 2)} info={m.mezziRotta !== null ? { stato: m.mesiMezziStimati.length ? "stima" : "definitivo", periodo: periodoMezzi, fonte: m.mesiMezziStimati.length ? (m.mesiMezziStimati.length < m.mesiMezzi.length ? `contabilità, e canoni in ${periodoMesi(m.mesiMezziStimati)}` : "canoni dei furgoni") : "contabilità" } : { stato: "mancante", nota: percheManca(d.falliti, "furgoniRotta", "Serve almeno un mese con tutte le fatture e tutte le voci di costo.") }}
          sotto={quotaMezzi !== null ? <>{pct(quotaMezzi)} del fatturato per rotta degli stessi mesi</> : undefined} href="/cruscotto#cos" vai="Vedi i costi per rotta"
          guida={<Guida cosa="Quanto costano i furgoni per ogni rotta fatturata." da={`${DA.conto} e le fatture Amazon`} come="Noleggi, lavaggi e servizi, danni e multe ÷ rotte fatturate degli stessi mesi. I mesi sono quelli di «Quanto costa una rotta» (fatture complete e nessuna voce di costo che manca). Dove c'è la contabilità vale quella, altrimenti i canoni scritti nelle schede." perche="Furgoni fermi o in più alzano questo numero." />} />
        <NumeroGrande etichetta="Gasolio per rotta, dopo il rimborso" valore={eur(m.carbNetto, 2)} info={m.carbNetto !== null ? { stato: "parziale", periodo: m.carbFinoAl ? `fino al ${ggmm(m.carbFinoAl)}` : undefined, fonte: "Q8 e fatture Amazon" } : { stato: "mancante", nota: percheManca(d.falliti, "carburanteRotta", "Servono rifornimenti Q8 e fatture degli stessi giorni.") }}
          sotto={<>Speso {eur(m.carbLordo, 2) ?? "—"} per rotta, prima del rimborso di Amazon</>} href="/fatture-amazon/carburante" vai="Vedi gasolio e rimborso"
          guida={<Guida cosa="Quanto gasolio resta a nostro carico per ogni rotta, dopo il rimborso al km di Amazon." da={DA.carburante} come="(Spesa Q8 − rimborso carburante in fattura) ÷ rotte, solo sui giorni che hanno sia la fattura sia i rifornimenti. Negativo = il rimborso copre più della spesa." perche="Dice se il rimborso di Amazon basta." />} /></>}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="In ogni station, bastano i furgoni?" risposta={`Barra = furgoni che possono uscire oggi.${conForecast ? " Segno scuro = quelli che servono nel giorno più pieno." : ""}`}
          guida={<Guida cosa="Per ogni station i furgoni che possono uscire e quelli che servono nel giorno più pieno (rotta massima), da oggi in avanti." da="Il forecast di Amazon e l'elenco dei furgoni del sito" come={`Se la barra supera il segno, i furgoni bastano anche nel giorno più pieno. ${SPIEGA_DISPONIBILI}`} perche="Mostra dove spostare un furgone o chiederne uno in più." />}
          approfondisci={[{ href: "/cruscotto#cap", testo: "Furgoni che ho e che servono" }, { href: "/dashboard", testo: "Situazione per station" }, { href: "/orders", testo: "Furgoni in arrivo" }].filter((a) => apre(a.href))}>
          <BarrePezzi descrizione="Furgoni che possono uscire e furgoni che servono, per station" serie={[{ nome: "In servizio", colore: COLORI.blu }, { nome: "Sostitutivi al posto di un mezzo in officina", colore: COLORI.arancio }]} segnoNome={conForecast && m.flotta.some((f) => f.rottaMax !== null) ? "ne servono" : undefined}
            righe={m.flotta.map((f) => ({ nome: f.ds, parti: [f.attivi, f.alPosto], manca: f.disponibili === null, segno: conForecast ? f.rottaMax : null, href: titolare ? "/cruscotto#cap" : "/vehicles", dopo: !conForecast || f.liberi === null ? (f.officina ? `${num(f.officina)} in officina` : undefined) : f.liberi < 0 ? `${f.liberi === -1 ? "manca" : "mancano"} ${num(-f.liberi)}` : `${num(f.liberi)} ${f.liberi === 1 ? "libero" : "liberi"}` }))} />
          <VediNumeri colonne={["Station", "In servizio", "Sostitutivi", "In officina", "Possono uscire", ...(conForecast ? ["Ne servono (rotta massima)", "Ne avanzano"] : [])]} righe={m.flotta.map((f) => [f.ds, num(f.attivi), num(f.sostitutivi), num(f.officina), num(f.disponibili), ...(conForecast ? [num(f.rottaMax), num(f.liberi)] : [])])} nota={`Possono uscire = in servizio, più i sostitutivi solo se coprono un mezzo segnato in officina.${conForecast ? " Ne servono = nel giorno più pieno, da oggi in avanti." : ""}`} />
        </Riquadro>

        <Riquadro domanda="Da chi noleggio i furgoni?" risposta={m.perNoleggiatore.length ? `${m.perNoleggiatore[0].nome} ne ha ${num(m.perNoleggiatore[0].mezzi)} su ${num(totNol)}${totNol ? ` (${pct((m.perNoleggiatore[0].mezzi / totNol) * 100)})` : ""}. Amazon e GLS insieme, sostitutivi compresi.` : undefined}
          guida={<Guida cosa="Quanti mezzi in servizio, sostitutivi o in officina ha ogni noleggiatore, Amazon e GLS insieme: qui i sostitutivi si contano, perché sono targhe noleggiate." da="L'elenco dei furgoni del sito" come="Si contano le targhe per società di noleggio dalla scheda di ogni mezzo." perche="Dice da chi dipende la flotta, e con chi conviene trattare." />}
          approfondisci={[{ href: "/vehicles", testo: "Elenco dei furgoni" }, { href: "/vehicles/listini", testo: "Listini dei noleggiatori" }].filter((a) => apre(a.href))}>
          <BarreClassifica formato="numero" descrizione="Furgoni di ogni noleggiatore" largoNome={104} righe={m.perNoleggiatore.slice(0, 8).map((n) => ({ nome: n.nome, valore: n.mezzi, nota: `${n.nome}: ${num(n.mezzi)} furgoni`, dopo: totNol ? pct((n.mezzi / totNol) * 100) ?? undefined : undefined }))} />
          <VediNumeri colonne={["Noleggiatore", "Furgoni", "Quota"]} righe={m.perNoleggiatore.map((n) => [n.nome, num(n.mezzi), totNol ? pct((n.mezzi / totNol) * 100) : null])} />
        </Riquadro>
      </div>

      {(titolare || conForecast) && (
        <div className="grid gap-4 xl:grid-cols-2">
          {titolare && (
        <Riquadro domanda="Dove un furgone costa di più per ogni rotta?" risposta="Linea tratteggiata = tutte le station insieme."
          guida={<Guida cosa="Il costo dei furgoni per rotta fatturata in ogni station." da={`${DA.conto} e le fatture Amazon`} come="Costo dei furgoni della station nei mesi completi ÷ rotte fatturate della station negli stessi mesi." perche="Una station sopra la media ha più furgoni di quanti ne usa, o furgoni più cari." />}
          approfondisci={[{ href: "/cruscotto#cos", testo: "Costi per rotta" }, { href: "/telematica/mese", testo: "Quanto lavora ogni furgone" }]}>
          <BarreClassifica formato="euro2" descrizione="Costo dei furgoni per rotta, per station" largoValore={132} riferimento={m.mezziRotta !== null ? { valore: m.mezziRotta, nome: "Tutte le station" } : undefined}
            righe={[...m.flotta].sort((a, b) => (b.mezziRotta ?? -1) - (a.mezziRotta ?? -1)).map((f) => ({ nome: f.ds, valore: f.mezziRotta, dopo: f.mezziRotta !== null && f.fattRottaMezzi ? `${pct((f.mezziRotta / f.fattRottaMezzi) * 100)} del fatturato` : undefined, href: "/cruscotto#cos" }))} />
          <VediNumeri colonne={["Station", "Furgoni per rotta", "Sul fatturato per rotta"]} righe={m.flotta.map((f) => [f.ds, eur(f.mezziRotta, 2), f.mezziRotta !== null && f.fattRottaMezzi ? pct((f.mezziRotta / f.fattRottaMezzi) * 100) : null])} />
        </Riquadro>
          )}
          {conForecast && (
        <Riquadro domanda="Quanti furgoni serviranno nelle prossime settimane?" risposta="Il giorno più pieno di ogni settimana (rotta massima), sommando le station. Linea tratteggiata = i furgoni che possono uscire oggi."
          guida={<Guida cosa="Per ogni settimana, il giorno con più rotte previste: quante rotte sono, sommando le station." da="Il forecast di Amazon" come="Di questa settimana contano i giorni da oggi in avanti. Per ogni station si prende il giorno della settimana con più rotte; qui la somma. Se il giorno più pieno di una station cade in una settimana e quello di un'altra in quella dopo, i furgoni che servono in tutto sono più di ogni barra. Una settimana parziale non ha ancora le rotte next." perche="Dice in quale settimana servono più furgoni." />}
          approfondisci={[{ href: "/fatture-amazon/forecast", testo: "Rotte previste" }, { href: "/fatture-amazon/forecast/storico#furgoni", testo: "Furgoni che servono, settimana per settimana" }]}>
          <BarreClassifica formato="numero" descrizione="Rotta massima per settimana" largoValore={120} largoNome={64} riferimento={perRotte === null ? undefined : { valore: perRotte, nome: "Furgoni che possono uscire, oggi" }}
            righe={m.settimaneRottaMax.map((w) => ({ nome: `Sett. ${w.week}`, valore: w.totale, dopo: w.parziale ? "mancano le Next" : `dal ${ggmm(w.settimana)}`, spento: w.parziale }))} />
        </Riquadro>
          )}
        </div>
      )}

      {(inArrivo.length > 0 || scadute.length > 0) && (
        <section className="card p-5" aria-label="Scadenze dei mezzi di proprietà">
          <h2 className="text-[17px] font-semibold text-ink">Bollo, revisione e assicurazione</h2>
          {inArrivo.length > 0 && <p className="mt-2 text-sm text-ink-muted">Nelle prossime 8 settimane scadono: {inArrivo.map((x) => `${NOME_SCADENZA[x.tipo] ?? x.tipo} il ${ggmm(x.scadenza)} (${x.station})`).join(", ")}.</p>}
          {scadute.length > 0 && <p className="mt-2 text-sm text-danger">Già scadute nella scheda del mezzo: {scadute.map((x) => `${NOME_SCADENZA[x.tipo] ?? x.tipo} dal ${ggmm(x.scadenza)} (${x.station})`).join(", ")}.</p>}
        </section>
      )}

      <Porte gruppi={[
        { domanda: "Quali furgoni ho, e dove?", porte: [
          { href: "/vehicles", titolo: "Elenco dei furgoni", descr: "ogni targa: station, stato, noleggiatore, canone" },
          { href: "/dashboard", titolo: "Situazione per station", descr: "furgoni e canoni, station per station" },
          { href: "/orders", titolo: "Furgoni in arrivo", descr: "gli ordini ai noleggiatori" },
          { href: "/vehicles/riconsegne", titolo: "Furgoni da restituire", descr: "cosa torna ai noleggiatori, giorno per giorno, con il messaggio pronto" },
          { href: "/vehicles/aggiorna", titolo: "Aggiorna da Lista Targhe", descr: "attivi, restituiti e canoni; fattura Europcar" },
        ] },
        { domanda: "Cosa fanno, giorno per giorno?", porte: [
          { href: "/telematica/mappa", titolo: "Mappa dei furgoni", descr: "dove sono adesso" },
          { href: "/telematica/giornata", titolo: "Giornata di consegna", descr: "cosa ha fatto ogni furgone in un giorno" },
          { href: "/telematica/mese", titolo: "Furgoni: il mese", descr: "km, ore, soste e rifornimenti per targa" },
          { href: "/telematica/furgoni-casa", titolo: "Furgoni la notte a casa", descr: "chi, quante volte" },
        ] },
        { domanda: "Quanto costano?", porte: [
          // la pagina è del solo ruolo ADMIN: agli altri la porta non si mostra, li rimanderebbe all'elenco dei mezzi
          ...(user.role === "ADMIN" ? [{ href: "/vehicles/costi", titolo: "Stima costi dei mezzi", descr: "la tabella da mandare via mail: Amazon e GLS, per noleggiatore" }] : []),
          { href: "/vehicles/listini", titolo: "Listini noleggiatori", descr: "tariffe e confronto per classe" },
          { href: "/fatture-amazon/carburante", titolo: "Gasolio: spesa e rimborso", descr: "il rimborso di Amazon copre la spesa?" },
          { href: "/telematica/carburante", titolo: "Gasolio pagato e gasolio messo", descr: "i pagamenti Q8 contro i pieni visti dai furgoni" },
          { href: "/carburante-telepass/area-c", titolo: "Area C", descr: "accessi e targhe da sistemare" },
        ] },
        { domanda: "Officine, telefoni e carte", porte: [
          { href: "/officine", titolo: "Officine", descr: "officine e carrozzerie autorizzate" },
          { href: "/telefoni", titolo: "Telefoni e SIM", descr: "a chi sono assegnati" },
          { href: "/carburante-telepass/anagrafiche", titolo: "Fuel card e Telepass", descr: "station e targa di ogni carta" },
        ] },
      ].map((g) => ({ ...g, porte: g.porte.filter((x) => apre(x.href)) }))} />
    </div>
  );
}
