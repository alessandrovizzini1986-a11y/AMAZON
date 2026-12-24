import { Guida } from "@/components/Guida";
import { MESI_NOMI, periodoMesi } from "@/lib/mesi";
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

const SERIE_POP = [{ nome: "SIC (dipendenti)", colore: COLORI.blu }, { nome: "STD (somministrati)", colore: COLORI.arancio }];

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
  const frase = `${inForza === null ? "In questo momento non riesco a contare tutte le persone in forza." : `Oggi sono in forza ${num(inForza)} persone su Amazon: ${num(p.sic)} dipendenti e ${num(p.std)} somministrati.`}${conDato.length ? (mancanoTot > 0 ? ` Per le rotte previste ne mancano ${num(mancanoTot)}, anche rinnovando tutti i contratti in scadenza${peggio ? `: il buco più grande è a ${peggio.ds}` : ""}.` : ` Bastano per le rotte previste nelle prossime settimane${rinnovi > 0 ? `, ma solo rinnovando almeno ${num(rinnovi)} contratti STD in scadenza` : ""}.`) : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <Testa area={sopra("/panoramica/persone", "Persone")} domanda="Ho le persone che servono?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta="In forza oggi su Amazon" valore={num(inForza)} info={inForza === null ? { stato: "mancante", nota: "Non si è letto l'organico dei dipendenti o il file dell'agenzia." } : { stato: "definitivo", periodo: "oggi", fonte: `organico HR ${p.versioneOrganico ?? "—"}, file dell'agenzia ${p.versioneStd ?? "—"}` }}
          sotto={<>{num(p.sic) ?? "—"} SIC · {num(p.std) ?? "—"} STD{p.gls ? <> · GLS a parte: {num(p.gls)} STD</> : null}</>} href="/personale-buste?scheda=organico" vai="Apri l'organico"
          guida={<Guida cosa="Le persone in forza oggi nelle 7 station Amazon: dipendenti (SIC) e somministrati (STD)." da="Buste paga" come="SIC dal file HR dell'organico (chi non ha una data di cessazione passata); STD dal file dell'agenzia «Query STD-SL» (contratti attivi oggi)." perche="È il punto di partenza di ogni conto sulle persone. Le altre pagine contano in modo diverso: il perché è in Totali a confronto." />} />
        <NumeroGrande etichetta="Mancano per le rotte previste" valore={conDato.length ? num(mancanoTot) : null} unita={conDato.length ? (mancanoTot === 1 ? "persona" : "persone") : undefined}
          info={conDato.length ? { stato: "stima", periodo: "prossime 6 settimane", fonte: "rotte previste e persone in forza", nota: senzaPrevisione.length ? `Senza previsione (manca il forecast o le rotte fatturate): ${senzaPrevisione.join(", ")}` : undefined } : { stato: "mancante", nota: ["persone che servono per le rotte", LETTURE.std].some((x) => d.falliti.includes(x)) ? "In questo momento non si legge." : "Servono forecast e rotte fatturate delle ultime settimane." }}
          sotto={peggio ? <>Il buco più grande: {peggio.ds}, {num(peggio.mancano)} dalla settimana del {ggmm(peggio.settimana)}</> : conDato.length ? (rinnovi > 0 ? <>Bastano in ogni station, ma servono almeno {num(rinnovi)} rinnovi di contratti STD</> : "In ogni station le persone bastano.") : undefined}
          href="/personale-fabbisogno" vai="Vedi gli autisti che servono"
          guida={<Guida cosa="Quante persone mancano, sommando le station, nella settimana peggiore delle prossime sei: anche rinnovando tutti gli STD in scadenza." da={DA.persone} come="Necessari = rotte previste × persone per rotta di oggi. Disponibili = in forza meno chi esce. Conta solo dove il buco supera la soglia d'allarme della pagina (il doppio dell'errore medio, almeno 3): sotto, la station è coperta. Una station senza forecast non entra nel conto." perche="Dice se bisogna assumere, e dove." />} />
        <NumeroGrande etichetta="Contratti che finiscono in 8 settimane" valore={d.carico.length ? num(p.stdInScadenza + p.sicInScadenza) : null} info={d.carico.length ? { stato: "definitivo", periodo: "prossime 8 settimane", fonte: "file dell'agenzia e organico HR" } : { stato: "mancante" }}
          sotto={d.carico.length ? <>{num(p.stdInScadenza)} STD a fine contratto · {num(p.sicInScadenza)} SIC a termine</> : undefined} href="/home#carico" vai="Apri il carico delle scadenze"
          guida={<Guida cosa="I contratti che scadono nelle prossime 8 settimane: somministrati a fine contratto e dipendenti a tempo determinato." da="Da fare" come="Date di fine del file dell'agenzia e scadenze dei contratti a termine dell'organico HR." perche="Sono decisioni da prendere prima della data: rinnovare o no." />} />
        <NumeroGrande etichetta="Costo del personale per rotta" valore={eur(p.persTotRotta, 2)} info={p.persTotRotta !== null ? { stato: p.fontiPersonale.some((f) => /stima/i.test(f)) ? "stima" : "definitivo", periodo: periodoPers, fonte: p.fontiPersonale.join(", ") } : { stato: "mancante", nota: percheManca(d.falliti, "personaleRotta", "Serve almeno un mese con tutte le fatture e tutte le voci di costo.") }}
          sotto={<>{quotaPers !== null ? <>{pct(quotaPers)} del fatturato per rotta · </> : null}SIC {eur(p.persSicRotta, 2) ?? "—"} · STD {eur(p.persStdRotta, 2) ?? "—"}</>} href="/cruscotto#cos" vai="Apri i costi per rotta"
          guida={<Guida cosa="Quanto costa il personale per ogni rotta fatturata, nei mesi pieni dell'anno." da={`${DA.conto} e le fatture Amazon`} come="Costo di SIC e STD ÷ rotte fatturate degli stessi mesi. I mesi sono quelli di «Quanto costa una rotta»: fatture complete e nessuna voce di costo che manca. La percentuale è sul fatturato per rotta degli stessi mesi." perche="Il personale è la voce più grande: qui si vede se pesa di più o di meno." />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="In ogni station, bastano le persone?" risposta="La barra sono le persone in forza oggi; il segno scuro sono quelle che servono nella settimana più carica delle prossime sei."
          guida={<Guida cosa="Per ogni DS le persone in forza oggi (SIC e STD) e quante ne servono per le rotte previste." da={DA.persone} come="Necessari = rotte previste × persone per rotta di oggi, nella settimana con il buco più grande. Se la barra supera il segno, le persone bastano." perche="Mostra dove spostare o assumere." />}
          approfondisci={[{ href: "/personale-fabbisogno", testo: "Autisti e contratti in scadenza" }, { href: "/controlli/totali", testo: "Perché i totali sono diversi" }]}>
          <BarrePezzi descrizione="Persone in forza e necessarie per DS" serie={SERIE_POP} segnoNome={conDato.length ? "ne servono" : undefined}
            righe={p.perDs.map((r) => { const m = p.mancano.find((x) => x.ds === r.ds); return { nome: r.ds, parti: [r.sic, r.std], manca: r.inForza === null, segno: necessariDi(r.ds), href: "/personale-fabbisogno", dopo: !m ? "dato non disponibile" : m.mancano === null ? "senza previsione" : m.mancano ? `mancano ${num(m.mancano)}` : m.rinnovi ? `${num(m.rinnovi)} rinnovi` : undefined, nota: m && m.mancano !== null ? `${r.ds}: in forza ${num(r.inForza) ?? "—"}, ne servono ${num(m.necessari) ?? "—"} nella settimana del ${ggmm(m.settimana)}; rinnovi che servono come minimo: ${num(m.rinnovi)}` : `${r.ds}: in forza ${num(r.inForza) ?? "—"}; la previsione di quante ne servono non è disponibile` }; })} />
          <VediNumeri colonne={["DS", "SIC", "STD", "In forza", "Ne servono", "Mancano", "Rinnovi minimi"]} righe={p.perDs.map((r) => { const m = p.mancano.find((x) => x.ds === r.ds); return [r.ds, num(r.sic), num(r.std), num(r.inForza), m && m.mancano !== null ? num(m.necessari) : null, num(m?.mancano), m && m.mancano !== null ? num(m.rinnovi) : null]; })} nota="«Mancano» conta chi esce nelle prossime settimane, suppone il rinnovo di tutti gli STD in scadenza e scatta solo oltre la soglia d'allarme della pagina: per questo non è la differenza tra le due colonne prima. «Rinnovi minimi» = quanti di quei contratti servono davvero." />
        </Riquadro>

        <Riquadro domanda="Quante persone ho pagato, mese per mese?" risposta={ultimaBusta ? `Persone con una busta nel mese, dall'archivio. L'ultimo mese in archivio è ${meseNome(ultimaBusta.mese)}; SIC e STD arrivano in mesi diversi.` : undefined}
          guida={<Guida cosa="Quante persone hanno avuto una busta in ogni mese dell'anno, dipendenti e somministrati." da="I cedolini in archivio" come="Si contano le persone con almeno un cedolino nel mese, nelle 7 station Amazon (GLS escluso: nella pagina dei cedolini il totale lo comprende)." perche="È il numero vero di chi è stato pagato: si confronta con le rotte fatte." />}
          approfondisci={[{ href: "/personale-buste/archivio", testo: "Cedolini" }, { href: "/personale-buste", testo: "Buste paga" }]}>
          <ColonnePezzi descrizione="Persone in busta per mese, SIC e STD" serie={SERIE_POP}
            periodi={p.inBusta.map((m) => ({ chiave: m.mese, etichetta: meseCorto(m.mese), nome: `${MESI_NOMI[Number(m.mese.slice(5, 7)) - 1]} ${m.mese.slice(0, 4)}`, parti: [m.sic, m.std], pieno: m.sic !== null && m.std !== null }))} />
          <VediNumeri colonne={["Mese", "SIC", "STD", "Totale"]} righe={p.inBusta.map((m) => [`${MESI_NOMI[Number(m.mese.slice(5, 7)) - 1]} ${m.mese.slice(0, 4)}`, num(m.sic), num(m.std), m.sic !== null && m.std !== null ? num(m.sic + m.std) : null])} nota="Una colonna più chiara è un mese in cui manca la busta di uno dei due gruppi: il totale non si legge." />
        </Riquadro>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="Dove il personale pesa di più su una rotta?" risposta="Costo di SIC e STD per ogni rotta fatturata, per DS. La linea tratteggiata è la media di tutte le station."
          guida={<Guida cosa="Il costo del personale per rotta in ogni DS, nei mesi pieni dell'anno." da={`${DA.conto} e le fatture Amazon`} come="Costo di SIC e STD della DS ÷ rotte fatturate della DS, negli stessi mesi." perche="Una DS molto sopra la media ha troppe persone per le rotte che fa, o persone che costano di più." />}
          approfondisci={[{ href: "/personale-rotta", testo: "Costo per rotta, persona per persona" }, { href: "/personale-assenze", testo: "Malattie e infortuni" }]}>
          <BarreClassifica formato="euro2" descrizione="Costo del personale per rotta, per DS" largoValore={132} riferimento={p.persTotRotta !== null ? { valore: p.persTotRotta, nome: "Tutte le station" } : undefined}
            righe={[...p.perDs].sort((a, b) => (b.persTotRotta ?? -1) - (a.persTotRotta ?? -1)).map((r) => ({ nome: r.ds, valore: r.persTotRotta, dopo: r.persTotRotta !== null && r.fattRottaPers ? `${pct((r.persTotRotta / r.fattRottaPers) * 100)} del fatturato` : undefined, href: "/cruscotto#cos" }))} />
          <VediNumeri colonne={["DS", "Personale per rotta", "Sul fatturato per rotta"]} righe={p.perDs.map((r) => [r.ds, eur(r.persTotRotta, 2), r.persTotRotta !== null && r.fattRottaPers ? pct((r.persTotRotta / r.fattRottaPers) * 100) : null])} />
        </Riquadro>

        <Riquadro domanda="Quante scadenze arrivano, settimana per settimana?" risposta="Contratti che finiscono nelle prossime 8 settimane: sono decisioni da prendere prima."
          guida={<Guida cosa="Per ogni settimana, quanti contratti finiscono: somministrati a fine contratto e dipendenti a termine." da="Da fare" come="Date di fine del file dell'agenzia e scadenze dei contratti a termine dell'organico HR." perche="Una settimana con molte scadenze va preparata in anticipo." />}
          approfondisci={[{ href: "/home#carico", testo: "Carico delle scadenze" }, { href: "/personale-buste?scheda=organico#std", testo: "Contratti STD" }]}>
          <ColonnePezzi descrizione="Contratti in scadenza per settimana" serie={[{ nome: "STD a fine contratto", colore: COLORI.arancio }, { nome: "SIC a termine", colore: COLORI.blu }]}
            periodi={d.carico.map((w) => ({ chiave: w.settimana, etichetta: ggmm(w.settimana), nome: `Settimana dal ${ggmm(w.settimana)}`, parti: [w.std, w.sic] }))} />
          <VediNumeri colonne={["Settimana dal", "STD", "SIC a termine"]} righe={d.carico.map((w) => [ggmm(w.settimana), num(w.std), num(w.sic)])} />
          {p.rol && <p className="mt-3 text-sm text-ink-muted">Entro il {ggmm(p.rol.scadenza)}: <b className="font-semibold text-ink">{num(p.rol.ore)} ore</b> di ROL ed ex festività da far godere a {num(p.rol.persone)} persone, per {eur(p.rol.valore)}.</p>}
        </Riquadro>
      </div>

      <Porte gruppi={[
        { domanda: "Chi ha lavorato, e quanto?", porte: [
          { href: "/presenze", titolo: "Presenze Amazon", descr: "file del tracking, verifica e fine mese" },
          { href: "/personale-assenze", titolo: "Malattie e infortuni", descr: "malattia e infortuni di SIC e STD: dove intervenire" },
          { href: "/personale-buste?scheda=organico", titolo: "Organico", descr: "chi è in forza, station per station" },
        ] },
        { domanda: "Ho le persone che servono?", porte: [
          { href: "/personale-fabbisogno", titolo: "Autisti e contratti in scadenza", descr: "quante ne serviranno, e i contratti da rinnovare" },
          { href: "/home", titolo: "Da fare", descr: "le decisioni di oggi e il carico delle scadenze" },
          { href: "/compliance", titolo: "Documenti da mandare", descr: "cosa caricare sul portale di Amazon: chi, entro quando" },
        ] },
        { domanda: "Quanto costano?", porte: [
          { href: "/personale-buste", titolo: "Buste paga", descr: "costo, straordinari, ferie e permessi, multe e danni" },
          { href: "/costi", titolo: "Costo del personale Amazon", descr: "stima a metà e fine mese, consuntivo" },
          { href: "/personale-rotta", titolo: "Costo per rotta", descr: "quanto costa ogni driver per rotta fatta" },
          { href: "/personale-malattia", titolo: "Costo della malattia", descr: "carenza e integrazione, persona per persona" },
          { href: "/costi/ferie", titolo: "Ferie e permessi", descr: "quanto valgono i saldi e cosa scade a marzo" },
        ] },
        { domanda: "Le buste sono giuste?", porte: [
          { href: "/personale-buste/controlli", titolo: "Controlli sulle buste", descr: "forfait, assenze non retribuite, trattenute, carenza" },
          { href: "/personale-buste/archivio", titolo: "Cedolini", descr: "tutti i cedolini, voce per voce" },
        ] },
        { domanda: "Anagrafica e dotazioni", porte: [
          { href: "/personale-buste/anagrafica", titolo: "Scheda dei dipendenti", descr: "la scheda di ogni persona dal file HR" },
          { href: "/divise-dpi", titolo: "Divise e DPI", descr: "giacenze e ordini" },
          { href: "/telefoni", titolo: "Telefoni e SIM", descr: "a chi sono assegnati" },
        ] },
      ]} />
    </div>
  );
}
