import { Guida } from "@/components/Guida";
import { MESI_NOMI, meseScritto, periodoMesi } from "@/lib/mesi";
import { requireSuperAdmin } from "@/lib/auth";
import { datiPanoramica } from "@/lib/panoramica";
import { LETTURE, percheManca } from "@/domain/cruscotto";
import { BarreClassifica, BarrePezzi, ColonnePezzi, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { NumeroGrande, Porte, Riquadro, Testa } from "@/components/panoramica/Pezzi";
import { DA, eur, ggmm, meseCorto, meseNome, num, ora, pct, sopra } from "../comune";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti di Cruscotto, Controlli e Da fare insieme: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Panoramica delle persone — FleetDSP" };

const SERIE_POP = [{ nome: "Dipendenti", colore: COLORI.blu }, { nome: "Somministrati", colore: COLORI.arancio }];

/**
 * Persone in una schermata: ho le persone che servono? quante ne pago? quanto costano per rotta? I numeri sono quelli di
 * Cruscotto (in forza, costo per rotta), Persone per le rotte (chi manca), Archivio buste (persone per mese) e del carico
 * delle scadenze; sotto, le porte verso le pagine di sempre.
 */
export default async function PanoramicaPersonePage() {
  // il controllo sta qui e non solo nel layout: passando da una scheda all'altra Next non riesegue il layout
  await requireSuperAdmin();
  const d = await datiPanoramica();
  const p = d.persone, inForza = p.inForza;
  const conDato = p.mancano.filter((m) => m.mancano !== null), senzaPrevisione = p.mancano.filter((m) => m.mancano === null).map((m) => m.ds);
  const conMancano = conDato.filter((m) => (m.mancano ?? 0) > 0), mancanoTot = conMancano.reduce((a, m) => a + (m.mancano ?? 0), 0);
  const peggio = [...conMancano].sort((a, b) => (b.mancano ?? 0) - (a.mancano ?? 0))[0];
  const necessariDi = (ds: string) => { const m = p.mancano.find((x) => x.ds === ds); return m && m.mancano !== null ? m.necessari : null; };
  const ultimaBusta = p.inBusta.at(-1);
  const quotaPers = p.persTotRotta !== null && p.fattRottaPers ? (p.persTotRotta / p.fattRottaPers) * 100 : null;
  const periodoPers = periodoMesi(p.mesiPersonale, true) || undefined;
  const rinnovi = p.mancano.reduce((a, m) => a + m.rinnovi, 0);
  const soloRinnovi = conDato.length > 0 && mancanoTot === 0 && rinnovi > 0;
  const quantiRinnovi = rinnovi === 1 ? "un contratto" : `${num(rinnovi)} contratti`;
  // la risposta vale per le station di cui si sa quante ne servono: le altre si nominano, mai un «sì» per tutte
  const bastano = !conDato.length ? "Non lo so dire: mi manca quante ne servono."
    : mancanoTot > 0 ? `No: per le rotte previste ${mancanoTot === 1 ? "manca una persona" : `mancano ${num(mancanoTot)} persone`}${conMancano.length === 1 ? ` a ${peggio.ds}` : ""}, anche rinnovando tutti i contratti in scadenza.${conMancano.length > 1 ? ` Il buco più grande è a ${peggio.ds}.` : ""}`
      : `${senzaPrevisione.length ? "Nelle station che posso guardare sì" : "Sì"}, per le rotte previste finora${rinnovi > 0 ? `, ma solo se rinnovi almeno ${quantiRinnovi} di somministrati` : ""}.`;
  const frase = `${bastano}${conDato.length && senzaPrevisione.length ? ` Di ${senzaPrevisione.join(", ")} non lo so.` : ""} ${inForza === null ? "Non riesco a contare tutte le persone adesso." : `Oggi su Amazon sono ${num(inForza)}: ${num(p.sic)} dipendenti e ${num(p.std)} somministrati.`}`;

  return (
    <div className="flex flex-col gap-6">
      <Testa area={sopra("/panoramica/persone", "Persone")} domanda="Ho le persone che servono?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta="Persone su Amazon, oggi" valore={num(inForza)} info={inForza === null ? { stato: "mancante", nota: "Non riesco a leggere il file dei dipendenti o quello dell'agenzia." } : { stato: "definitivo", periodo: "oggi", fonte: `file HR ${p.versioneOrganico ? meseScritto(p.versioneOrganico) : "—"}, file dell'agenzia ${p.versioneStd ?? "—"}` }}
          sotto={<>{num(p.sic) ?? "—"} dipendenti · {num(p.std) ?? "—"} somministrati{p.gls ? <> · GLS a parte: {num(p.gls)} somministrati</> : null}</>} href="/personale-buste?scheda=organico" vai="Vedi chi c'è"
          guida={<Guida cosa="Le persone in forza oggi nelle 7 station Amazon: dipendenti (SIC) e somministrati (STD)." da="Buste paga" come="SIC dal file HR dell'organico (chi non ha una data di cessazione passata); STD dal file dell'agenzia «Query STD-SL» (contratti attivi oggi)." perche="È il punto di partenza di ogni conto sulle persone. Le altre pagine contano in modo diverso: il perché è in Totali a confronto." />} />
        {/* «mancano 0 persone» in grande tranquillizzava anche quando bastano solo rinnovando i contratti: allora il numero sono i rinnovi */}
        <NumeroGrande etichetta={soloRinnovi ? "Contratti da rinnovare, almeno" : "Mancano per le rotte previste"} valore={soloRinnovi ? num(rinnovi) : conDato.length ? num(mancanoTot) : null} unita={soloRinnovi || !conDato.length ? undefined : mancanoTot === 1 ? "persona" : "persone"}
          info={conDato.length ? { stato: "stima", periodo: "prossime 6 settimane", fonte: "rotte previste e persone di oggi", nota: senzaPrevisione.length ? `Mancano le rotte previste o quelle fatte di ${senzaPrevisione.join(", ")}` : undefined } : { stato: "mancante", nota: ["persone che servono per le rotte", LETTURE.std].some((x) => d.falliti.includes(x)) ? "Non riesco a leggerlo adesso." : "Mancano le rotte previste, o quelle fatte nelle ultime settimane." }}
          sotto={peggio ? <>Il buco più grande: {peggio.ds}, {num(peggio.mancano)} dalla settimana del {ggmm(peggio.settimana)}</> : conDato.length ? (rinnovi > 0 ? <>Rinnovandoli, per le rotte previste le persone bastano{senzaPrevisione.length ? " nelle station che posso guardare" : ""}.</> : senzaPrevisione.length ? "Bastano nelle station che posso guardare." : "Bastano in ogni station.") : undefined}
          href="/personale-fabbisogno" vai="Vedi autisti e contratti"
          guida={<Guida cosa="Quante persone mancano, sommando le station, nella settimana peggiore delle prossime sei: anche rinnovando tutti i somministrati in scadenza. Se non ne manca nessuna ma qualche rinnovo serve, il numero sono i contratti da rinnovare." da={DA.persone} come="Necessari = rotte previste × persone per rotta di oggi. Disponibili = in forza meno chi esce. Conta solo dove il buco supera la soglia d'allarme della pagina (il doppio dell'errore medio, almeno 3): sotto, la station è coperta. Una station senza rotte previste non entra nel conto." perche="Dice se bisogna assumere, e dove." />} />
        <NumeroGrande etichetta="Contratti che finiscono in 8 settimane" valore={d.carico.length ? num(p.stdInScadenza + p.sicInScadenza) : null} info={d.carico.length ? { stato: "definitivo", periodo: "prossime 8 settimane", fonte: "file dell'agenzia e file HR" } : { stato: "mancante" }}
          sotto={d.carico.length ? <>{num(p.stdInScadenza)} somministrati · {num(p.sicInScadenza)} dipendenti a termine</> : undefined} href="/home#carico" vai="Vedi le scadenze"
          guida={<Guida cosa="I contratti che scadono nelle prossime 8 settimane: somministrati a fine contratto e dipendenti a tempo determinato." da="Da fare" come="Date di fine del file dell'agenzia e scadenze dei contratti a termine dell'organico HR." perche="Sono decisioni da prendere prima della data: rinnovare o no." />} />
        <NumeroGrande etichetta="Costo del personale per rotta" valore={eur(p.persTotRotta, 2)} info={p.persTotRotta !== null ? { stato: p.fontiPersonale.some((f) => /stima/i.test(f)) ? "stima" : "definitivo", periodo: periodoPers, fonte: p.fontiPersonale.join(", ") } : { stato: "mancante", nota: percheManca(d.falliti, "personaleRotta", "Serve almeno un mese con tutte le fatture e tutte le voci di costo.") }}
          sotto={<>{quotaPers !== null ? <>{pct(quotaPers)} del fatturato per rotta · </> : null}dipendenti {eur(p.persSicRotta, 2) ?? "—"} · somministrati {eur(p.persStdRotta, 2) ?? "—"}</>} href="/cruscotto#cos" vai="Vedi i costi per rotta"
          guida={<Guida cosa="Quanto costa il personale per ogni rotta fatturata, nei mesi pieni dell'anno." da={`${DA.conto} e le fatture Amazon`} come="Costo di SIC e STD ÷ rotte fatturate degli stessi mesi. I mesi sono quelli di «Quanto costa una rotta»: fatture complete e nessuna voce di costo che manca. La percentuale è sul fatturato per rotta degli stessi mesi." perche="Il personale è la voce più grande: qui si vede se pesa di più o di meno." />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="In ogni station, bastano le persone?" risposta="Barra = persone di oggi. Segno scuro = quelle che servono nella settimana più piena delle prossime sei."
          guida={<Guida cosa="Per ogni station le persone in forza oggi (SIC e STD) e quante ne servono per le rotte previste." da={DA.persone} come="Necessari = rotte previste × persone per rotta di oggi, nella settimana con il buco più grande. Se la barra supera il segno, le persone bastano." perche="Mostra dove spostare o assumere." />}
          approfondisci={[{ href: "/personale-fabbisogno", testo: "Autisti e contratti in scadenza" }, { href: "/controlli/totali", testo: "Perché i totali sono diversi" }]}>
          <BarrePezzi descrizione="Persone che ci sono e persone che servono, per station" serie={SERIE_POP} segnoNome={conDato.length ? "ne servono" : undefined}
            righe={p.perDs.map((r) => { const m = p.mancano.find((x) => x.ds === r.ds); return { nome: r.ds, parti: [r.sic, r.std], manca: r.inForza === null, segno: necessariDi(r.ds), href: "/personale-fabbisogno", dopo: !m ? "manca il dato" : m.mancano === null ? "non lo so" : m.mancano ? `${m.mancano === 1 ? "manca" : "mancano"} ${num(m.mancano)}` : m.rinnovi ? `se rinnovi ${num(m.rinnovi)}` : undefined, nota: m && m.mancano !== null ? `${r.ds}: in forza ${num(r.inForza) ?? "—"}, ne servono ${num(m.necessari) ?? "—"} nella settimana del ${ggmm(m.settimana)}; rinnovi che servono come minimo: ${num(m.rinnovi)}` : `${r.ds}: in forza ${num(r.inForza) ?? "—"}; non so quante ne servono` }; })} />
          <VediNumeri colonne={["Station", "Dipendenti", "Somministrati", "In tutto", "Ne servono", "Mancano", "Da rinnovare almeno"]} righe={p.perDs.map((r) => { const m = p.mancano.find((x) => x.ds === r.ds); return [r.ds, num(r.sic), num(r.std), num(r.inForza), m && m.mancano !== null ? num(m.necessari) : null, num(m?.mancano), m && m.mancano !== null ? num(m.rinnovi) : null]; })} nota="«Mancano» conta anche chi esce nelle prossime settimane e chi si può rinnovare: per questo non è la differenza tra le due colonne prima." />
        </Riquadro>

        <Riquadro domanda="Quante persone ho pagato, mese per mese?" risposta={ultimaBusta ? `Persone con una busta nel mese. L'ultimo mese è ${meseNome(ultimaBusta.mese)}: le buste di dipendenti e somministrati arrivano in mesi diversi.` : undefined}
          guida={<Guida cosa="Quante persone hanno avuto una busta in ogni mese dell'anno, dipendenti e somministrati." da="I cedolini in archivio" come="Si contano le persone con almeno un cedolino nel mese, nelle 7 station Amazon (GLS escluso: nella pagina dei cedolini il totale lo comprende)." perche="È il numero vero di chi è stato pagato: si confronta con le rotte fatte." />}
          approfondisci={[{ href: "/personale-buste/archivio", testo: "Cedolini" }, { href: "/personale-buste", testo: "Buste paga" }]}>
          <ColonnePezzi descrizione="Persone in busta per mese, dipendenti e somministrati" serie={SERIE_POP}
            periodi={p.inBusta.map((m) => ({ chiave: m.mese, etichetta: meseCorto(m.mese), nome: `${MESI_NOMI[Number(m.mese.slice(5, 7)) - 1]} ${m.mese.slice(0, 4)}`, parti: [m.sic, m.std], pieno: m.sic !== null && m.std !== null }))} />
          <VediNumeri colonne={["Mese", "Dipendenti", "Somministrati", "Totale"]} righe={p.inBusta.map((m) => [`${MESI_NOMI[Number(m.mese.slice(5, 7)) - 1]} ${m.mese.slice(0, 4)}`, num(m.sic), num(m.std), m.sic !== null && m.std !== null ? num(m.sic + m.std) : null])} nota="Colonna più chiara = mancano le buste di uno dei due gruppi." />
        </Riquadro>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="Dove il personale pesa di più su una rotta?" risposta="Linea tratteggiata = tutte le station insieme."
          guida={<Guida cosa="Il costo del personale per rotta fatturata in ogni station, nei mesi completi dell'anno." da={`${DA.conto} e le fatture Amazon`} come="Costo di dipendenti e somministrati della station ÷ rotte fatturate della station, negli stessi mesi." perche="Una station molto sopra la media ha troppe persone per le rotte che fa, o persone che costano di più." />}
          approfondisci={[{ href: "/personale-rotta", testo: "Quanto costa un autista per rotta" }, { href: "/personale-assenze", testo: "Malattie e infortuni" }]}>
          <BarreClassifica formato="euro2" descrizione="Costo del personale per rotta, per station" largoValore={132} riferimento={p.persTotRotta !== null ? { valore: p.persTotRotta, nome: "Tutte le station" } : undefined}
            righe={[...p.perDs].sort((a, b) => (b.persTotRotta ?? -1) - (a.persTotRotta ?? -1)).map((r) => ({ nome: r.ds, valore: r.persTotRotta, dopo: r.persTotRotta !== null && r.fattRottaPers ? `${pct((r.persTotRotta / r.fattRottaPers) * 100)} del fatturato` : undefined, href: "/cruscotto#cos" }))} />
          <VediNumeri colonne={["Station", "Personale per rotta", "Sul fatturato per rotta"]} righe={p.perDs.map((r) => [r.ds, eur(r.persTotRotta, 2), r.persTotRotta !== null && r.fattRottaPers ? pct((r.persTotRotta / r.fattRottaPers) * 100) : null])} />
        </Riquadro>

        <Riquadro domanda="Quanti contratti finiscono, settimana per settimana?" risposta="Nelle prossime 8 settimane."
          guida={<Guida cosa="Per ogni settimana, quanti contratti finiscono: somministrati a fine contratto e dipendenti a termine." da="Da fare" come="Date di fine del file dell'agenzia e scadenze dei contratti a termine dell'organico HR." perche="Una settimana con molte scadenze va preparata in anticipo." />}
          approfondisci={[{ href: "/home#carico", testo: "Tutte le scadenze" }, { href: "/personale-buste?scheda=organico#std", testo: "Contratti dei somministrati" }]}>
          <ColonnePezzi descrizione="Contratti in scadenza per settimana" serie={[{ nome: "Somministrati", colore: COLORI.arancio }, { nome: "Dipendenti a termine", colore: COLORI.blu }]}
            periodi={d.carico.map((w) => ({ chiave: w.settimana, etichetta: ggmm(w.settimana), nome: `Settimana dal ${ggmm(w.settimana)}`, parti: [w.std, w.sic] }))} />
          <VediNumeri colonne={["Settimana dal", "Somministrati", "Dipendenti a termine"]} righe={d.carico.map((w) => [ggmm(w.settimana), num(w.std), num(w.sic)])} />
          {p.rol && <p className="mt-3 text-sm text-ink-muted">Entro il {ggmm(p.rol.scadenza)}: <b className="font-semibold text-ink">{num(p.rol.ore)} ore</b> di ROL ed ex festività da far godere a {num(p.rol.persone)} persone, per {eur(p.rol.valore)}.</p>}
        </Riquadro>
      </div>

      <Porte gruppi={[
        { domanda: "Chi ha lavorato, e quanto?", porte: [
          { href: "/presenze", titolo: "Presenze Amazon", descr: "file del tracking, verifica e fine mese" },
          { href: "/personale-assenze", titolo: "Malattie e infortuni", descr: "quanti giorni, e in quali station" },
          { href: "/personale-buste?scheda=organico", titolo: "Organico", descr: "chi è in forza, station per station" },
        ] },
        { domanda: "Ho le persone che servono?", porte: [
          { href: "/personale-fabbisogno", titolo: "Autisti e contratti in scadenza", descr: "quante ne serviranno, e i contratti da rinnovare" },
          { href: "/home", titolo: "Da fare", descr: "le decisioni di oggi e le scadenze" },
          { href: "/compliance", titolo: "Documenti da mandare", descr: "cosa caricare sul portale di Amazon: chi, entro quando" },
        ] },
        { domanda: "Quanto costano?", porte: [
          { href: "/personale-buste", titolo: "Buste paga", descr: "costo, straordinari, ferie e permessi, multe e danni" },
          { href: "/costi", titolo: "Costo del personale Amazon", descr: "la stima e poi il costo vero" },
          { href: "/personale-rotta", titolo: "Quanto costa un autista per rotta", descr: "solo la persona, senza il furgone" },
          { href: "/personale-malattia", titolo: "Costo della malattia", descr: "quanto la paga l'azienda, persona per persona" },
          { href: "/costi/ferie", titolo: "Ferie e permessi", descr: "quanto valgono i saldi e cosa scade a marzo" },
        ] },
        { domanda: "Le buste sono giuste?", porte: [
          { href: "/personale-buste/controlli", titolo: "Controlli sulle buste", descr: "forfait, assenze, trattenute e malattia" },
          { href: "/personale-buste/archivio", titolo: "Cedolini", descr: "tutti i cedolini, voce per voce" },
        ] },
        { domanda: "Anagrafica e dotazioni", porte: [
          { href: "/personale-buste/anagrafica", titolo: "Scheda dei dipendenti", descr: "i dati di ogni persona dal file HR" },
          { href: "/divise-dpi", titolo: "Divise e DPI", descr: "giacenze e ordini" },
          { href: "/telefoni", titolo: "Telefoni e SIM", descr: "a chi sono assegnati" },
        ] },
      ]} />
    </div>
  );
}
