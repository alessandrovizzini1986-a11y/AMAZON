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
  // la panoramica dei mezzi la vede chi vede la Situazione per stazione, non i driver (titolare 17/12/2026): i costi restano al solo super admin, la rotta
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
  const alPosto = m.totale.alPosto ?? 0, altriSostitutivi = (m.totale.sostitutivi ?? 0) - alPosto;
  const frase = perRotte === null ? "In questo momento non riesco a contare i furgoni." : `Oggi possono uscire ${num(perRotte)} furgoni: ${num(m.totale.attivi)} in servizio${alPosto > 0 ? ` e ${num(alPosto)} sostitutivi al posto di mezzi in officina` : ""}.${altriSostitutivi > 0 ? ` Gli altri ${num(altriSostitutivi)} sostitutivi coprono mezzi guasti già contati e non si sommano.` : ""}${conForecast && m.totale.liberi !== null ? (sotto.length ? ` Nel giorno più pieno, da oggi in avanti, non bastano a ${sotto.map((f) => f.ds).join(", ")}.` : ` Nel giorno più pieno di ogni station, da oggi in avanti, ne restano liberi ${num(m.totale.liberi)}${stretta ? `; la station più stretta è ${stretta.ds} (${num(stretta.liberi)})` : ""}.`) : ""}`;
  const scadute = m.scadenze.filter((x) => x.passata), inArrivo = m.scadenze.filter((x) => !x.passata);

  return (
    <div className="flex flex-col gap-6">
      <Testa area="Mezzi" domanda="Bastano i furgoni?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />
      {can(user, "vehicle.manage") && <RiconsegneInEvidenza riquadro />}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta="Furgoni per le rotte, oggi" valore={num(perRotte)} info={perRotte === null ? { stato: "mancante", nota: "L'elenco dei mezzi non si è letto." } : { stato: "definitivo", periodo: "oggi", fonte: "elenco dei furgoni" }}
          sotto={perRotte === null ? undefined : <>{num(m.totale.attivi)} in servizio{alPosto > 0 ? <> + {num(alPosto)} sostitutivi al posto di mezzi in officina</> : null} · {num(m.totale.officina)} in officina · {num(m.totale.sostitutivi)} sostitutivi in tutto{m.gls.disponibili ? <> · GLS a parte: {num(m.gls.disponibili)}</> : null}</>} href="/vehicles" vai="Apri l'elenco dei furgoni"
          guida={<Guida cosa="I furgoni che oggi possono fare una rotta nelle 7 station Amazon." da="L'elenco dei furgoni del sito" come={`${SPIEGA_DISPONIBILI} È lo stesso numero di Cruscotto → Capacità. GLS è contato a parte.`} perche="È la capacità di oggi: si confronta con la rotta massima prevista." />} />
        {conForecast && <NumeroGrande etichetta="Liberi nel giorno più pieno" valore={num(m.totale.liberi)} info={m.totale.liberi !== null ? { stato: "stima", periodo: m.settimaneRottaMax.length ? `da oggi, settimane ${m.settimaneRottaMax.map((w) => w.week).join(", ")}` : undefined, fonte: "forecast ed elenco dei furgoni" } : { stato: "mancante", nota: perRotte === null ? "L'elenco dei mezzi non si è letto." : percheManca(d.falliti, "furgoniLiberi", "Serve il forecast delle prossime settimane.") }}
          sotto={stretta ? <>La più stretta: {stretta.ds}, {num(stretta.liberi)} {(stretta.liberi ?? 0) < 0 ? "(non bastano)" : stretta.liberi === 1 ? "libero" : "liberi"}</> : undefined} href={titolare ? "/cruscotto#cap" : "/fatture-amazon/forecast/storico#furgoni"} vai="Apri la capacità"
          guida={<Guida cosa="Quanti furgoni restano liberi, sommando le station, nel giorno più pieno di ognuna, da oggi e per le prossime settimane." da="Il forecast di Amazon e l'elenco dei furgoni del sito" come="Furgoni che possono uscire meno la rotta massima del forecast, station per station, poi sommati (come nel Cruscotto). I giorni già passati di questa settimana non contano. Negativo = i furgoni non bastano." perche="Dice se servono altri furgoni, o se se ne possono restituire." />} />}
        {titolare && <><NumeroGrande etichetta="Costo dei furgoni per rotta" valore={eur(m.mezziRotta, 2)} info={m.mezziRotta !== null ? { stato: m.mesiMezziStimati.length ? "stima" : "definitivo", periodo: periodoMezzi, fonte: m.mesiMezziStimati.length ? (m.mesiMezziStimati.length < m.mesiMezzi.length ? `contabilità, e canoni in ${periodoMesi(m.mesiMezziStimati)}` : "canoni dell'anagrafica") : "contabilità" } : { stato: "mancante", nota: percheManca(d.falliti, "furgoniRotta", "Serve almeno un mese con tutte le fatture e tutte le voci di costo.") }}
          sotto={quotaMezzi !== null ? <>{pct(quotaMezzi)} del fatturato per rotta degli stessi mesi</> : undefined} href="/cruscotto#cos" vai="Apri i costi per rotta"
          guida={<Guida cosa="Quanto costano i furgoni per ogni rotta fatturata." da={`${DA.conto} e le fatture Amazon`} come="Noleggi, lavaggi e servizi, danni e multe ÷ rotte fatturate degli stessi mesi. I mesi sono quelli di «Quanto costa una rotta» (fatture complete e nessuna voce di costo che manca). Dove c'è la contabilità vale quella, altrimenti i canoni dell'anagrafica." perche="Furgoni fermi o in più alzano questo numero." />} />
        <NumeroGrande etichetta="Carburante per rotta, dopo il rimborso" valore={eur(m.carbNetto, 2)} info={m.carbNetto !== null ? { stato: "parziale", periodo: m.carbFinoAl ? `fino al ${ggmm(m.carbFinoAl)}` : undefined, fonte: "Q8 e fatture Amazon" } : { stato: "mancante", nota: percheManca(d.falliti, "carburanteRotta", "Servono rifornimenti Q8 e fatture degli stessi giorni.") }}
          sotto={<>Speso {eur(m.carbLordo, 2) ?? "—"} per rotta, prima del rimborso di Amazon</>} href="/fatture-amazon/carburante" vai="Vedi gasolio e rimborso"
          guida={<Guida cosa="Quanto carburante resta a nostro carico per ogni rotta, dopo il rimborso al km di Amazon." da={DA.carburante} come="(Spesa Q8 − rimborso carburante in fattura) ÷ rotte, solo sui giorni che hanno sia la fattura sia i rifornimenti. Negativo = il rimborso copre più della spesa." perche="Dice se il rimborso di Amazon basta." />} /></>}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="In ogni station, bastano i furgoni?" risposta={`La barra sono i furgoni che possono uscire oggi (i sostitutivi coprono i guasti, non si sommano)${conForecast ? "; il segno scuro è la rotta massima prevista da oggi in avanti" : ""}.`}
          guida={<Guida cosa="Per ogni DS i furgoni che possono uscire e la rotta massima del forecast." da="Il forecast di Amazon e l'elenco dei furgoni del sito" come={`Se la barra supera il segno, i furgoni bastano anche nel giorno più carico. ${SPIEGA_DISPONIBILI}`} perche="Mostra dove spostare un furgone o chiederne uno in più." />}
          approfondisci={[{ href: "/cruscotto#cap", testo: "Capacità e rotta massima" }, { href: "/dashboard", testo: "Situazione per stazione" }, { href: "/orders", testo: "Furgoni in arrivo" }].filter((a) => apre(a.href))}>
          <BarrePezzi descrizione="Furgoni per le rotte e rotta massima per DS" serie={[{ nome: "In servizio", colore: COLORI.blu }, { nome: "Sostitutivi al posto di un mezzo in officina", colore: COLORI.arancio }]} segnoNome={conForecast && m.flotta.some((f) => f.rottaMax !== null) ? "rotta massima prevista" : undefined}
            righe={m.flotta.map((f) => ({ nome: f.ds, parti: [f.attivi, f.alPosto], manca: f.disponibili === null, segno: conForecast ? f.rottaMax : null, href: titolare ? "/cruscotto#cap" : "/vehicles", dopo: !conForecast || f.liberi === null ? (f.officina ? `${num(f.officina)} in officina` : undefined) : f.liberi < 0 ? `mancano ${num(-f.liberi)}` : `${num(f.liberi)} ${f.liberi === 1 ? "libero" : "liberi"}` }))} />
          <VediNumeri colonne={["DS", "In servizio", "Sostitutivi", "In officina", "Possono uscire", ...(conForecast ? ["Rotta massima", "Liberi"] : [])]} righe={m.flotta.map((f) => [f.ds, num(f.attivi), num(f.sostitutivi), num(f.officina), num(f.disponibili), ...(conForecast ? [num(f.rottaMax), num(f.liberi)] : [])])} nota={`Possono uscire = in servizio, più i sostitutivi solo se coprono un mezzo segnato in officina.${conForecast ? " Rotta massima = il giorno più pieno da oggi in avanti." : ""}`} />
        </Riquadro>

        <Riquadro domanda="Da chi noleggio i furgoni?" risposta={m.perNoleggiatore.length ? `${m.perNoleggiatore[0].nome} ne ha ${num(m.perNoleggiatore[0].mezzi)} su ${num(totNol)}${totNol ? ` (${pct((m.perNoleggiatore[0].mezzi / totNol) * 100)})` : ""}. Amazon e GLS insieme.` : undefined}
          guida={<Guida cosa="Quanti mezzi in servizio, sostitutivi o in officina ha ogni noleggiatore, Amazon e GLS insieme: qui i sostitutivi si contano, perché sono targhe noleggiate." da="L'elenco dei furgoni del sito" come="Si contano le targhe per società di noleggio dalla scheda di ogni mezzo." perche="Dice da chi dipende la flotta, e con chi conviene trattare." />}
          approfondisci={[{ href: "/vehicles", testo: "Elenco dei furgoni" }, { href: "/vehicles/listini", testo: "Listini dei noleggiatori" }].filter((a) => apre(a.href))}>
          <BarreClassifica formato="numero" descrizione="Furgoni per noleggiatore" largoNome={104} righe={m.perNoleggiatore.slice(0, 8).map((n) => ({ nome: n.nome, valore: n.mezzi, nota: `${n.nome}: ${num(n.mezzi)} furgoni`, dopo: totNol ? pct((n.mezzi / totNol) * 100) ?? undefined : undefined }))} />
          <VediNumeri colonne={["Noleggiatore", "Furgoni", "Quota"]} righe={m.perNoleggiatore.map((n) => [n.nome, num(n.mezzi), totNol ? pct((n.mezzi / totNol) * 100) : null])} />
        </Riquadro>
      </div>

      {(titolare || conForecast) && (
        <div className="grid gap-4 xl:grid-cols-2">
          {titolare && (
        <Riquadro domanda="Dove un furgone costa di più per ogni rotta?" risposta="Costo dei furgoni per rotta fatturata, per DS. La linea tratteggiata è la media di tutte le station."
          guida={<Guida cosa="Il costo dei furgoni per rotta in ogni DS." da={`${DA.conto} e le fatture Amazon`} come="Costo dei furgoni della DS nei mesi pieni ÷ rotte fatturate della DS negli stessi mesi." perche="Una DS sopra la media ha più furgoni di quanti ne usa, o furgoni più cari." />}
          approfondisci={[{ href: "/cruscotto#cos", testo: "Costi per rotta" }, { href: "/telematica/mese", testo: "Quanto lavora ogni furgone" }]}>
          <BarreClassifica formato="euro2" descrizione="Costo dei furgoni per rotta, per DS" largoValore={132} riferimento={m.mezziRotta !== null ? { valore: m.mezziRotta, nome: "Tutte le station" } : undefined}
            righe={[...m.flotta].sort((a, b) => (b.mezziRotta ?? -1) - (a.mezziRotta ?? -1)).map((f) => ({ nome: f.ds, valore: f.mezziRotta, dopo: f.mezziRotta !== null && f.fattRottaMezzi ? `${pct((f.mezziRotta / f.fattRottaMezzi) * 100)} del fatturato` : undefined, href: "/cruscotto#cos" }))} />
          <VediNumeri colonne={["DS", "Furgoni per rotta", "Sul fatturato per rotta"]} righe={m.flotta.map((f) => [f.ds, eur(f.mezziRotta, 2), f.mezziRotta !== null && f.fattRottaMezzi ? pct((f.mezziRotta / f.fattRottaMezzi) * 100) : null])} />
        </Riquadro>
          )}
          {conForecast && (
        <Riquadro domanda="Quante rotte dovrò coprire nelle prossime settimane?" risposta="La rotta massima di ogni settimana, sommando le station, contro i furgoni che possono uscire oggi. Di questa settimana contano i giorni da oggi in avanti."
          guida={<Guida cosa="Per ogni settimana del forecast, il giorno con più rotte: quante rotte sono, sommando le station." da="Il forecast di Amazon" come="Per ogni station si prende il giorno della settimana con più rotte; qui la somma. Se il giorno più pieno di una station cade in una settimana e quello di un'altra in quella dopo, i furgoni che servono in tutto sono più di ogni barra. Una settimana parziale non ha ancora le rotte next." perche="Dice in quale settimana servono più furgoni." />}
          approfondisci={[{ href: "/fatture-amazon/forecast", testo: "Rotte previste" }, { href: "/fatture-amazon/forecast/storico#furgoni", testo: "Furgoni necessari nelle prossime settimane" }]}>
          <BarreClassifica formato="numero" descrizione="Rotta massima per settimana" largoValore={120} largoNome={64} riferimento={perRotte === null ? undefined : { valore: perRotte, nome: "Furgoni che possono uscire, oggi" }}
            righe={m.settimaneRottaMax.map((w) => ({ nome: `Sett. ${w.week}`, valore: w.totale, dopo: w.parziale ? "forecast parziale" : `dal ${ggmm(w.settimana)}`, spento: w.parziale }))} />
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
          { href: "/dashboard", titolo: "Situazione per stazione", descr: "furgoni e canoni per stazione" },
          { href: "/orders", titolo: "Furgoni in arrivo", descr: "gli ordini ai noleggiatori" },
          { href: "/vehicles/riconsegne", titolo: "Furgoni da restituire", descr: "cosa torna ai noleggiatori, giorno per giorno, con il messaggio pronto" },
          { href: "/vehicles/aggiorna", titolo: "Aggiorna da Lista Targhe", descr: "attivi, cessati e canoni dal file; fattura Europcar" },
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
          { href: "/fatture-amazon/carburante", titolo: "Gasolio: spesa e rimborso", descr: "rimborso al km contro la spesa Q8" },
          { href: "/telematica/carburante", titolo: "Carburante: Q8 e telematica", descr: "pagamenti contro rifornimenti visti dai furgoni" },
          { href: "/carburante-telepass/area-c", titolo: "Area C", descr: "accessi e targhe da sistemare" },
        ] },
        { domanda: "Officine, telefoni e carte", porte: [
          { href: "/officine", titolo: "Officine", descr: "officine e carrozzerie autorizzate" },
          { href: "/telefoni", titolo: "Telefoni e SIM", descr: "a chi sono assegnati; censimento SIM" },
          { href: "/carburante-telepass/anagrafiche", titolo: "Fuel card e Telepass", descr: "station e targa di ogni carta" },
        ] },
      ].map((g) => ({ ...g, porte: g.porte.filter((x) => apre(x.href)) }))} />
    </div>
  );
}
