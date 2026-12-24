import Link from "next/link";
import { Guida } from "@/components/Guida";
import { requireSuperAdmin } from "@/lib/auth";
import { datiPanoramica } from "@/lib/panoramica";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { METRICHE } from "@/domain/qualitaAmazon";
import { BarreClassifica, VediNumeri } from "@/components/panoramica/Grafici";
import { GrigliaPunteggi } from "@/components/panoramica/GrigliaPunteggi";
import { NumeroGrande, Porte, Riquadro, Testa } from "@/components/panoramica/Pezzi";
import { DA, eur, ggmm, num, ora, pct, sopra } from "../comune";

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
  const amazonAperti = d.controlli.semafori.filter((s) => s.gruppo === "Amazon" && s.livello !== "ok" && s.livello !== "nd");
  const frase = [
    r ? (r.pct === null ? `Questa settimana sono state fatte ${num(r.rotte)} rotte, ma manca il forecast di quei giorni: il confronto non si può fare` : `Questa settimana le rotte, tutti i tipi insieme, sono ${r.pct === 0 ? "in linea con il forecast" : `${r.pct > 0 ? "sopra" : "sotto"} il forecast del ${pct(Math.abs(r.pct))}`} (${num(r.rotte)} contro ${num(r.forecast)}, negli stessi giorni)`) + `${sottoFc.length && (sottoFc[0].pct ?? 0) < 0 ? `; la station più indietro è ${sottoFc[0].ds} (${pct(sottoFc[0].pct)})` : ""}.` : "Per le rotte della settimana serve il giro del portale.",
    ultimaConPunteggio ? `Nella settimana ${sett(ultimaConPunteggio)} Amazon giudica ${alti.length} station su ${oggiQ.length} Great o meglio${bassi.length ? `; ${bassi.map((x) => `${x.ds} è ${x.giudizio}`).join(", ")}` : ""}.` : "La scorecard di Amazon non è ancora stata scaricata.",
  ].join(" ");

  return (
    <div className="flex flex-col gap-6">
      <Testa area={sopra("/panoramica/amazon", "Rotte e qualità")} domanda="Faccio le rotte attese, e come mi giudica Amazon?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta="Rotte della settimana contro il forecast" valore={r ? `${(r.pct ?? 0) > 0 ? "+" : ""}${pct(r.pct) ?? "—"}` : null}
          info={r ? { stato: "parziale", periodo: `${ggmm(r.giorni[0])}–${ggmm(r.giorni.at(-1))}`, fonte: "giro del portale, Harmony e forecast" } : { stato: "mancante", nota: "Nessun giorno chiuso con le rotte scaricate." }}
          sotto={r ? <>{num(r.rotte)} rotte contro {num(r.forecast)} previste, negli stessi giorni, tutti i tipi insieme</> : "Si riempie dopo il giro del portale."} href="/portale-amazon#forecast" vai="Apri Rotte contro forecast"
          guida={<Guida cosa="Le rotte fatte nella settimana Amazon in corso contro quelle del forecast, negli stessi giorni." da={DA.rotte} come="Solo i giorni chiusi con le rotte scaricate, contate come le paga Amazon; dove c'è Harmony valgono le rotte pagate." perche="È il primo segnale di una settimana sotto o sopra le attese." />} />
        <NumeroGrande etichetta="Station giudicate Great o meglio" valore={ultimaConPunteggio ? num(alti.length) : null} unita={ultimaConPunteggio ? `su ${oggiQ.length}` : undefined}
          info={ultimaConPunteggio ? { stato: "definitivo", periodo: `settimana ${sett(ultimaConPunteggio)}`, fonte: "scorecard di Amazon" } : { stato: "mancante", nota: "Il giro del portale non ha ancora scaricato la scorecard." }}
          sotto={bassi.length ? <>Fair o Poor: {bassi.map((x) => x.ds).join(", ")}</> : ultimaConPunteggio ? "Nessuna station è Fair o Poor." : undefined} href="/qualita-amazon" vai="Vedi come ci giudica Amazon"
          guida={<Guida cosa="Quante station hanno dalla scorecard di Amazon il giudizio Great, Fantastic o Fantastic+ nell'ultima settimana scaricata." da={DA.giudizio} come="Il giudizio è quello che scrive Amazon: il sito non lo ricalcola e non mette soglie sue." perche="Il giudizio pesa sui rapporti con Amazon e sugli incentivi." />} />
        <NumeroGrande etichetta="Metriche con station Fair o Poor" valore={ultimaConPunteggio ? num(perMetrica.length) : null} unita={ultimaConPunteggio ? `su ${metrichePresenti.length}` : undefined}
          info={ultimaConPunteggio ? { stato: "definitivo", periodo: `settimana ${sett(ultimaConPunteggio)}`, fonte: "scorecard di Amazon" } : { stato: "mancante" }}
          sotto={perMetrica.length ? <>La più diffusa: {perMetrica[0].m.sigla}, in {perMetrica[0].ds.length} station</> : ultimaConPunteggio ? `Nessuna delle ${metrichePresenti.length} metriche con un giudizio è Fair o Poor.` : undefined} href="/qualita-amazon#metriche" vai="Apri le metriche"
          guida={<Guida cosa="In quante metriche della scorecard almeno una station ha il giudizio Fair o Poor." da={DA.giudizio} come="Per ogni metrica si guarda il giudizio che Amazon dà a ogni station nell'ultima settimana." perche="Dice su cosa lavorare: una metrica bassa in molte station è un problema di metodo, non di una station." />} />
        <NumeroGrande etichetta="Controlli Amazon aperti" valore={d.controlli.livelli ? num(amazonAperti.length) : null} info={d.controlli.livelli ? { stato: "definitivo", periodo: "adesso", fonte: "Controlli" } : { stato: "mancante" }}
          sotto={amazonAperti.length ? <>{amazonAperti[0].titolo}{amazonAperti[0].euro ? <> · {eur(amazonAperti[0].euro)} in gioco</> : null}</> : d.controlli.livelli ? "Tariffe, incentivi e dati del portale in ordine." : undefined} href="/controlli" vai="Apri i controlli"
          guida={<Guida cosa="I controlli sui dati di Amazon che hanno casi aperti: rotte pagate meno della tariffa, incentivi da contestare, tariffe cambiate, dati del portale." da="Controlli" come="Ogni controllo ricalcola i suoi casi; quelli segnati «gestito» non contano." perche="Sono soldi da recuperare da Amazon, con una scadenza per contestare." />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda="In quale station sono sotto il forecast?" risposta={r ? "Differenza tra rotte fatte e rotte previste, negli stessi giorni. A sinistra dello zero si è sotto." : "Serve il giro del portale: per ora non ci sono giorni chiusi con le rotte scaricate."}
          guida={<Guida cosa="Per ogni DS, di quanto le rotte della settimana sono sopra o sotto il forecast." da={DA.rotte} come="Rotte dei giorni chiusi ÷ forecast degli stessi giorni, meno 1. Un giorno senza rotte scaricate resta fuori: non conta come zero." perche="Una station molto sotto ha rotte tagliate o non coperte: va capito subito, non a fine mese." />}
          approfondisci={[{ href: "/portale-amazon#forecast", testo: "Rotte contro forecast" }, { href: "/fatture-amazon/forecast", testo: "Rotte previste e stima del mese" }]}>
          <BarreClassifica formato="pct" descrizione="Rotte contro forecast per DS" largoValore={120} riferimento={r && r.pct !== null ? { valore: r.pct, nome: "Tutte le station" } : undefined}
            righe={sottoFc.map((x) => ({ nome: x.ds, valore: x.pct, dopo: `${num(x.rotte)} su ${num(x.forecast)}`, href: "/portale-amazon#forecast", nota: `${x.ds}: ${x.giorni} giorni confrontati${x.mancanti ? `, ${x.mancanti} senza rotte scaricate` : ""}${x.harmony ? `; ${x.harmony} con le rotte pagate di Harmony` : ""}` }))} />
          {r && <VediNumeri colonne={["DS", "Rotte", "Forecast", "Differenza", "Giorni"]} righe={sottoFc.map((x) => [x.ds, num(x.rotte), num(x.forecast), pct(x.pct), x.giorni])} nota="Giorni = giorni chiusi della settimana con le rotte scaricate, gli unici confrontati." />}
        </Riquadro>

        <Riquadro domanda="Su cosa perdo punti?" risposta={ultimaConPunteggio ? (perMetrica.length ? `Settimana ${sett(ultimaConPunteggio)}: per ogni metrica, quante station hanno da Amazon il giudizio Fair o Poor.` : `Settimana ${sett(ultimaConPunteggio)}: nessuna metrica è Fair o Poor in nessuna station.`) : "La scorecard non è ancora stata scaricata."}
          guida={<Guida cosa="Le metriche della scorecard in cui almeno una station ha il giudizio Fair o Poor, dalla più diffusa." da={DA.giudizio} come="Si contano le station con giudizio Fair o Poor per ogni metrica, nell'ultima settimana scaricata. I giudizi sono di Amazon." perche="Separa un problema di una station da un problema di tutta l'azienda." />}
          approfondisci={[{ href: "/qualita-amazon#metriche", testo: "Tutte le metriche, per station" }, { href: "/costo-pacco/driver", testo: "DNR per driver" }]}>
          <BarreClassifica nomeSopra formato="numero" descrizione="Station Fair o Poor per metrica" colore="#d99400" righe={perMetrica.map((x) => ({ nome: `${x.m.sigla}${x.m.nome !== x.m.sigla ? ` · ${x.m.nome}` : ""}`, valore: x.ds.length, dopo: x.ds.join(", "), href: "/qualita-amazon#metriche", nota: x.m.cosa || undefined }))} />
        </Riquadro>
      </div>

      <Riquadro domanda="Come giudica Amazon ogni station, settimana per settimana?" risposta={q ? "Il numero è il punteggio di Amazon (da 0 a 100); il colore è il suo giudizio. Una casella vuota vuol dire che Amazon non ha ancora dato il punteggio." : "La scorecard non è ancora stata scaricata dal giro del portale."}
        guida={<Guida cosa="Il punteggio complessivo della scorecard di Amazon per ogni station, nelle ultime settimane." da={DA.giudizio} come="Punteggio e giudizio sono quelli di Amazon, letti dal giro del portale: il sito non li ricalcola. Quello che manca resta vuoto, mai zero." perche="In una riga si vede se una station migliora o peggiora, e in una colonna se una settimana è andata male per tutti." />}
        approfondisci={[{ href: "/qualita-amazon", testo: "Come ci giudica Amazon" }, { href: "/incentivi-peak", testo: "Premi di Natale da Amazon" }]}>
        {q && <GrigliaPunteggi settimane={q.settimane} stazioni={stazioni} di={di} vai={(_, w) => `/qualita-amazon?settimana=${w}`} qualitaFinoA={q.qualitaFinoA} sicurezzaFinoA={q.sicurezzaFinoA} />}
      </Riquadro>

      <Porte gruppi={[
        { domanda: "Quante rotte faccio, e quante ne farò?", porte: [
          { href: "/portale-amazon", titolo: "Rotte fatte", descr: "il giro del portale, rotte contro forecast, Harmony" },
          { href: "/fatture-amazon/forecast", titolo: "Rotte previste", descr: "settimana per settimana, stima del mese e affidabilità" },
          { href: "/fatture-amazon/fatturato", titolo: "Fatturato", descr: "rotte fatturate e € per rotta, per mese e DS" },
          { href: "/controlli/totali#rotte-harmony", titolo: "Rotte: Harmony contro fattura", descr: "rotte mostrate e rotte pagate, settimana per settimana" },
        ] },
        { domanda: "Come lavoro, per Amazon?", porte: [
          { href: "/qualita-amazon", titolo: "Come ci giudica Amazon", descr: "la scorecard: punteggio, DCR, DNR, POD, DVIC" },
          { href: "/costo-pacco", titolo: "Costo di un pacco Amazon", descr: "pacchi, DNR e costo per DS e per driver" },
          { href: "/telematica/giornata", titolo: "Giornata di consegna", descr: "cosa ha fatto ogni furgone in un giorno" },
        ] },
        { domanda: "Amazon mi paga il giusto?", porte: [
          { href: "/incentivi-peak", titolo: "Premi di Natale da Amazon", descr: "calcolati, pagati, da contestare, stima" },
          { href: "/fatture-amazon/contestare", titolo: "Rotte da contestare", descr: "pagate meno della tariffa, con il testo pronto" },
          { href: "/fatture-amazon/tariffe", titolo: "Tariffe delle rotte", descr: "prezzo in vigore per ogni voce, e gli aumenti" },
          { href: "/fatture-amazon/registro", titolo: "Registro delle fatture", descr: "tutte le fatture, con i controlli" },
        ] },
      ]} />
    </div>
  );
}
