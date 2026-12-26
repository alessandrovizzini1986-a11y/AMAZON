import Link from "next/link";
import { Guida } from "@/components/Guida";
import { requireSuperAdmin } from "@/lib/auth";
import { datiPanoramica } from "@/lib/panoramica";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { METRICHE } from "@/domain/qualitaAmazon";
import { VOCE_PAGELLA } from "@/domain/panoramica";
import { BarreClassifica, VediNumeri } from "@/components/panoramica/Grafici";
import { GrigliaPunteggi } from "@/components/panoramica/GrigliaPunteggi";
import { NumeroGrande, Porte, Riquadro, Testa } from "@/components/panoramica/Pezzi";
import { DA, eur, ggmm, num, ora, pct, rotteFatteContro, sopra } from "../comune";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti di Cruscotto, Controlli e Da fare insieme: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Panoramica di rotte e qualità — FleetDSP" };

const BASSI = ["Fair", "Poor"];
const sett = (w: string) => w.replace(/^\d{4}-W?/, "");

/**
 * Amazon in una schermata: faccio le rotte che Amazon si aspetta, e come mi giudica? Rotte contro forecast della settimana
 * (stessa funzione di Dati Amazon e del Cruscotto) e scorecard di Amazon per station e settimana (stessi dati di Qualità e
 * sicurezza: punteggi e giudizi di Amazon, mai ricalcolati).
 */
export default async function PanoramicaAmazonPage() {
  // il controllo sta qui e non solo nel layout: passando da una scheda all'altra Next non riesegue il layout
  await requireSuperAdmin();
  const d = await datiPanoramica();
  const r = d.rotte, q = d.qualita;
  const ultima = q ? q.settimane.at(-1)! : null;
  const ordine = (ds: string) => { const i = DS_FATTURATO.indexOf(ds); return i < 0 ? 99 : i; };
  const stazioni = q ? [...new Set(q.righe.map((x) => x.ds))].sort((a, b) => ordine(a) - ordine(b) || a.localeCompare(b)) : [];
  const di = (ds: string, w: string) => q?.righe.find((x) => x.ds === ds && x.settimana === w) ?? null;
  // la settimana dei numeri di sintesi è l'ultima con la QUALITÀ e almeno un giudizio scritto (la sicurezza arriva una
  // settimana prima, e da sola darebbe un giudizio che non è quello complessivo)
  const ultimaConPunteggio = q?.settimanaGiudizi ?? null;
  const oggiQ = ultimaConPunteggio ? stazioni.map((ds) => di(ds, ultimaConPunteggio)).filter((x): x is NonNullable<typeof x> => !!x && x.giudizio !== null) : [];
  const alti = oggiQ.filter((x) => !BASSI.includes(x.giudizio!)), bassi = oggiQ.filter((x) => BASSI.includes(x.giudizio!));
  // solo le metriche che in quella settimana hanno un giudizio: una metrica senza dato non è «in ordine»
  const metrichePresenti = ultimaConPunteggio ? METRICHE.filter((m) => stazioni.some((ds) => di(ds, ultimaConPunteggio)?.metriche[m.id])) : [];
  const perMetrica = metrichePresenti.map((m) => ({ m, ds: stazioni.filter((ds) => BASSI.includes(di(ds, ultimaConPunteggio!)?.metriche[m.id] ?? "")) })).filter((x) => x.ds.length).sort((a, b) => b.ds.length - a.ds.length);
  const sottoFc = r ? [...r.perDs].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)) : [];
  const amazonAperti = d.controlli.semafori.filter((s) => s.gruppo === "Amazon" && s.livello !== "ok" && s.livello !== "nd"), amazonIgnoti = d.controlli.semafori.some((s) => s.gruppo === "Amazon" && s.livello === "nd");
  const rotte = rotteFatteContro(r, DS_FATTURATO.length);
  const fraseRotte = !r ? "Le rotte della settimana non ci sono ancora: arrivano con il giro del portale."
    : !rotte.tutte ? `Per ora ho le rotte di ${r.perDs.length} station su ${DS_FATTURATO.length}: ${num(r.rotte)} fatte${r.pct === null ? "" : `, ${num(r.forecast)} previste negli stessi giorni`}. È presto per dire come va la settimana.`
      : r.pct === null ? `Questa settimana ${num(r.rotte)} rotte fatte. Mancano le previste di quei giorni: il confronto non si può fare.`
        : `Questa settimana ${r.pct === 0 ? "le rotte sono quelle previste" : `${pct(Math.abs(r.pct))} in ${r.pct > 0 ? "più" : "meno"} del previsto`}: ${num(r.rotte)} rotte fatte, ${num(r.forecast)} previste, negli stessi giorni.${sottoFc.length && (sottoFc[0].pct ?? 0) < 0 ? ` La station più indietro è ${sottoFc[0].ds} (${pct(sottoFc[0].pct)}).` : ""}`;
  const frase = `${fraseRotte} ${ultimaConPunteggio ? `Il voto di Amazon, sett. ${sett(ultimaConPunteggio)}: ${alti.length} station su ${oggiQ.length} Great o meglio${[["Fair", "così così"], ["Poor", "scarso"]].map(([g, detto]) => { const xs = bassi.filter((x) => x.giudizio === g); return xs.length ? `; ${g} (${detto}) ${xs.map((x) => x.ds).join(", ")}` : ""; }).join("")}.` : "Il giudizio di Amazon non c'è ancora: arriva con il giro del portale."}`;

  return (
    <div className="flex flex-col gap-6">
      <Testa area={sopra("/panoramica/amazon", "Rotte e qualità")} domanda="Faccio le rotte previste? E come mi giudica Amazon?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta="Rotte fatte contro previste" valore={rotte.valore}
          info={r ? { stato: "parziale", periodo: `${ggmm(r.giorni[0])}–${ggmm(r.giorni.at(-1))}`, fonte: "giro del portale, Harmony e rotte previste" } : { stato: "mancante", nota: "Nessun giorno chiuso con le rotte." }}
          sotto={rotte.sotto} href="/portale-amazon#forecast" vai="Vedi le rotte fatte"
          guida={<Guida cosa="Le rotte fatte nella settimana Amazon in corso contro quelle previste, negli stessi giorni. Finché manca una station la percentuale non si mostra." da={DA.rotte} come="Solo i giorni chiusi con le rotte scaricate, contate come le paga Amazon; dove c'è Harmony valgono le rotte pagate." perche="È il primo segnale di una settimana sopra o sotto il previsto." />} />
        <NumeroGrande etichetta="Station con un buon voto (Great o meglio)" valore={ultimaConPunteggio ? num(alti.length) : null} unita={ultimaConPunteggio ? `su ${oggiQ.length}` : undefined}
          info={ultimaConPunteggio ? { stato: "definitivo", periodo: `settimana ${sett(ultimaConPunteggio)}`, fonte: "scorecard di Amazon" } : { stato: "mancante", nota: "Arriva con il giro del portale." }}
          sotto={bassi.length ? <>Voto basso (Fair o Poor): {bassi.map((x) => x.ds).join(", ")}</> : ultimaConPunteggio ? "Nessuna station è Fair o Poor." : undefined} href="/qualita-amazon" vai="Vedi come ci giudica Amazon"
          guida={<Guida cosa="Quante station hanno dalla scorecard di Amazon il giudizio Great, Fantastic o Fantastic+ nell'ultima settimana scaricata." da={DA.giudizio} come="Il giudizio è quello che scrive Amazon: il sito non lo ricalcola e non mette soglie sue." perche="Il giudizio pesa sui rapporti con Amazon e sugli incentivi." />} />
        <NumeroGrande etichetta="Voci della pagella con qualche voto basso" valore={ultimaConPunteggio ? num(perMetrica.length) : null} unita={ultimaConPunteggio ? `su ${metrichePresenti.length}` : undefined}
          info={ultimaConPunteggio ? { stato: "definitivo", periodo: `settimana ${sett(ultimaConPunteggio)}`, fonte: "scorecard di Amazon" } : { stato: "mancante" }}
          sotto={perMetrica.length ? <>La più diffusa: {(VOCE_PAGELLA[perMetrica[0].m.id] ?? perMetrica[0].m.nome).toLowerCase()} ({perMetrica[0].m.sigla}), in {perMetrica[0].ds.length} station</> : ultimaConPunteggio ? `Nessuna è Fair o Poor.` : undefined} href="/qualita-amazon#metriche" vai="Vedi voce per voce"
          guida={<Guida cosa="In quante metriche della scorecard almeno una station ha il giudizio Fair o Poor." da={DA.giudizio} come="Per ogni metrica si guarda il giudizio che Amazon dà a ogni station nell'ultima settimana." perche="Dice su cosa lavorare: una metrica bassa in molte station è un problema di metodo, non di una station." />} />
        <NumeroGrande etichetta="Cosa non torna nelle fatture e nei dati di Amazon" valore={d.controlli.livelli ? num(amazonAperti.length) : null} unita={!d.controlli.livelli ? undefined : amazonAperti.length === 1 ? "controllo" : "controlli"} info={d.controlli.livelli ? { stato: "definitivo", periodo: "adesso", fonte: "Controlli" } : { stato: "mancante" }}
          sotto={amazonAperti.length ? <>{amazonAperti[0].titolo}{amazonAperti[0].euro ? <> · {eur(amazonAperti[0].euro)} in gioco</> : null}</> : !d.controlli.livelli ? undefined : amazonIgnoti ? "Niente da guardare, ma per qualche controllo manca il dato." : "Tariffe, premi e dati del portale a posto."} href="/controlli" vai="Vedi cosa non torna"
          guida={<Guida cosa="I controlli sui dati di Amazon che hanno casi aperti: rotte pagate meno della tariffa, incentivi da contestare, tariffe cambiate, dati del portale." da="Controlli" come="Ogni controllo ricalcola i suoi casi; quelli segnati «gestito» non contano." perche="Sono soldi da recuperare da Amazon, con una scadenza per contestare." />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="In quale station faccio meno rotte del previsto?" risposta={r ? `${rotte.tutte ? "" : `Per ora ho solo ${r.perDs.length} station su ${DS_FATTURATO.length}: è presto per giudicare. `}Rotte fatte contro previste, negli stessi giorni. A sinistra dello zero sono di meno.` : "Le rotte arrivano con il giro del portale."}
          guida={<Guida cosa="Per ogni station, di quanto le rotte della settimana sono sopra o sotto il previsto." da={DA.rotte} come="Rotte dei giorni chiusi ÷ rotte previste degli stessi giorni, meno 1. Un giorno senza rotte scaricate resta fuori: non conta come zero." perche="Una station molto sotto ha rotte tagliate o non coperte: va capito subito, non a fine mese." />}
          approfondisci={[{ href: "/portale-amazon#forecast", testo: "Rotte fatte" }, { href: "/fatture-amazon/forecast", testo: "Rotte previste" }]}>
          <BarreClassifica formato="pct" descrizione="Rotte fatte contro previste, per station" largoValore={120} riferimento={r && r.pct !== null && rotte.tutte ? { valore: r.pct, nome: "Tutte le station" } : undefined}
            righe={sottoFc.map((x) => ({ nome: x.ds, valore: x.pct, dopo: `${num(x.rotte)} su ${num(x.forecast)}`, href: "/portale-amazon#forecast", nota: `${x.ds}: ${x.giorni} giorni confrontati${x.mancanti ? `, ${x.mancanti} senza rotte scaricate` : ""}${x.harmony ? `; ${x.harmony} con le rotte pagate di Harmony` : ""}` }))} />
          {r && <VediNumeri colonne={["Station", "Rotte fatte", "Previste", "Differenza", "Giorni"]} righe={sottoFc.map((x) => [x.ds, num(x.rotte), num(x.forecast), pct(x.pct), x.giorni])} nota="Giorni = giorni chiusi con le rotte, gli unici confrontati." />}
        </Riquadro>

        <Riquadro domanda="Su cosa perdo punti?" risposta={ultimaConPunteggio ? (perMetrica.length ? `Quante station hanno un voto basso (Fair o Poor), voce per voce. Sett. ${sett(ultimaConPunteggio)}.` : `Sett. ${sett(ultimaConPunteggio)}: nessuna voce giudicata è Fair o Poor.`) : "Il giudizio di Amazon arriva con il giro del portale."}
          guida={<Guida cosa="Le metriche della scorecard in cui almeno una station ha il giudizio Fair o Poor, dalla più diffusa." da={DA.giudizio} come="Si contano le station con giudizio Fair o Poor per ogni metrica, nell'ultima settimana scaricata. I giudizi sono di Amazon." perche="Separa un problema di una station da un problema di tutta l'azienda." />}
          approfondisci={[{ href: "/qualita-amazon#metriche", testo: "Tutte le voci, per station" }, { href: "/costo-pacco/driver", testo: "Pacchi non ricevuti (DNR), autista per autista" }]}>
          <BarreClassifica nomeSopra formato="numero" descrizione="Station Fair o Poor per metrica" colore="#d99400" righe={perMetrica.map((x) => ({ nome: `${VOCE_PAGELLA[x.m.id] ?? x.m.nome} (${x.m.sigla})`, valore: x.ds.length, dopo: x.ds.join(", "), href: "/qualita-amazon#metriche", nota: x.m.cosa || undefined }))} />
        </Riquadro>
      </div>

      <Riquadro domanda="Come giudica Amazon ogni station, settimana per settimana?" risposta={q ? "Il numero è il punteggio di Amazon, da 0 a 100. Il colore è il suo giudizio." : "Il giudizio di Amazon arriva con il giro del portale."}
        guida={<Guida cosa="Il punteggio complessivo della scorecard di Amazon per ogni station, nelle ultime settimane." da={DA.giudizio} come="Punteggio e giudizio sono quelli di Amazon, letti dal giro del portale: il sito non li ricalcola. Quello che manca resta vuoto, mai zero." perche="In una riga si vede se una station migliora o peggiora, e in una colonna se una settimana è andata male per tutti." />}
        approfondisci={[{ href: "/qualita-amazon", testo: "Come ci giudica Amazon" }, { href: "/incentivi-peak", testo: "Premi di Natale da Amazon" }]}>
        {q && <GrigliaPunteggi settimane={q.settimane} stazioni={stazioni} di={di} vai={(_, w) => `/qualita-amazon?settimana=${w}`} qualitaFinoA={q.qualitaFinoA} sicurezzaFinoA={q.sicurezzaFinoA} />}
      </Riquadro>

      <Porte gruppi={[
        { domanda: "Quante rotte faccio, e quante ne farò?", porte: [
          { href: "/portale-amazon", titolo: "Rotte fatte", descr: "giorno per giorno, contro quelle previste" },
          { href: "/fatture-amazon/forecast", titolo: "Rotte previste", descr: "settimana per settimana, e la stima del mese" },
          { href: "/fatture-amazon/fatturato", titolo: "Fatturato", descr: "rotte fatturate e € per rotta, per mese e station" },
          { href: "/controlli/totali#rotte-harmony", titolo: "Rotte: Harmony contro fattura", descr: "rotte mostrate e rotte pagate, settimana per settimana" },
        ] },
        { domanda: "Come lavoro, per Amazon?", porte: [
          { href: "/qualita-amazon", titolo: "Come ci giudica Amazon", descr: "punteggio e giudizio, station per station" },
          { href: "/costo-pacco", titolo: "Costo di un pacco Amazon", descr: "pacchi e costo, per station e per autista" },
          { href: "/telematica/giornata", titolo: "Giornata di consegna", descr: "cosa ha fatto ogni furgone in un giorno" },
        ] },
        { domanda: "Amazon mi paga il giusto?", porte: [
          { href: "/incentivi-peak", titolo: "Premi di Natale da Amazon", descr: "quanto spetta, quanto è pagato, cosa contestare" },
          { href: "/fatture-amazon/contestare", titolo: "Rotte da contestare", descr: "pagate meno della tariffa, con il testo pronto" },
          { href: "/fatture-amazon/tariffe", titolo: "Tariffe delle rotte", descr: "prezzo in vigore per ogni voce, e gli aumenti" },
          { href: "/fatture-amazon/registro", titolo: "Registro delle fatture", descr: "tutte le fatture, con i controlli" },
        ] },
      ]} />
    </div>
  );
}
