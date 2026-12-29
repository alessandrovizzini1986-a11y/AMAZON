import Link from "next/link";
import { Guida } from "@/components/Guida";
import { PageHeader } from "@/components/ui";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { Quota } from "@/components/Quota";
import { ThSpiegato } from "@/components/ThSpiegato";
import { SegnaCaso } from "@/components/SegnaCaso";
import { db } from "@/lib/db";
import { statiCasi } from "@/lib/casi";
import { rottePagateMenoCaricate } from "@/lib/fatture/tariffeSotto";
import { contestazioniSegnate } from "@/lib/fatture/contestazioni";
import { fraseBlocchi, sommaAperte } from "@/domain/fatture/contestazioni";
import { Esplodi } from "@/components/Esplodi";
import { NuovaContestazione } from "./Nuova";
import { statoPerChiave } from "@/domain/casi";
import { chiaveTariffa, SOGLIA_TARIFFA } from "@/domain/fatture/tariffeSotto";
import { dsAmazon, DS_FATTURATO } from "@/domain/fatture/fatturato";
import { stationUtente, utenteCon } from "../dati";
import { quante, sommaDi } from "@/domain/righeTotale";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rotte da contestare — FleetDSP" };

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const gg = (d: string) => d.split("-").reverse().join("/");
const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7))]} ${m.slice(0, 4)}`;
const VISTE = { aperti: "Da contestare", gestiti: "Già gestite", tutti: "Tutte" } as const;

export default async function ContestarePage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const p = await searchParams;
  const vista = (p.vista && p.vista in VISTE ? p.vista : "aperti") as keyof typeof VISTE;
  const solo = await stationUtente(user); // RESP_MEZZI: solo la propria station
  const [tutti, salvati, segnate] = await Promise.all([rottePagateMenoCaricate(), statiCasi(), contestazioniSegnate(solo)]);
  // le contestazioni segnate a mano (errori che il controllo delle tariffe non vede da solo): stesso stato delle altre
  const statoMano = statoPerChiave(salvati, "CONTESTA");
  const manoGestita = (x: (typeof segnate)[number]) => statoMano[x.id]?.stato === "GESTITO";
  const manoAperte = segnate.filter((x) => !manoGestita(x));
  const manoElenco = vista === "aperti" ? manoAperte : vista === "gestiti" ? segnate.filter(manoGestita) : segnate;
  const manoSoldi = sommaAperte(manoAperte);
  const stato = statoPerChiave(salvati, "TARIFFE");
  const casi = tutti.filter((x) => x.daRecuperare > 0 && (!solo || x.ds === solo));
  const gestito = (x: (typeof casi)[number]) => stato[chiaveTariffa(x)]?.stato === "GESTITO";
  const aperti = casi.filter((x) => !gestito(x)), gestiti = casi.filter(gestito);
  const elenco = vista === "aperti" ? aperti : vista === "gestiti" ? gestiti : casi;
  const somma = (l: typeof casi) => l.reduce((a, x) => a + x.daRecuperare, 0);
  // fatturato delle stesse station negli stessi mesi dei casi aperti: per il peso della somma da recuperare
  const mesi = [...new Set(aperti.map((x) => `${x.ds}|${x.mese}`))];
  const fatt = mesi.length
    ? await db.amazonInvoiceLine.groupBy({ by: ["ds", "anno", "mese"], where: { anno: { in: [...new Set(aperti.map((x) => Number(x.mese.slice(0, 4))))] } }, _sum: { avere: true } })
    : [];
  const baseAperti = fatt.filter((r) => mesi.includes(`${dsAmazon(r.ds)}|${r.anno}-${String(r.mese).padStart(2, "0")}`)).reduce((a, r) => a + Number(r._sum.avere ?? 0), 0);
  const link = (v: keyof typeof VISTE) => `/fatture-amazon/contestare?vista=${v}#elenco`;
  const anteprima = (l: typeof casi): [string, string][] => l.slice(0, 5).map((x) => [`${x.ds} · ${x.numero}`, `${eur(x.daRecuperare)} €`]);
  const pct = Math.round(SOGLIA_TARIFFA * 100);

  return (
    <div className="space-y-6">
      <PageHeader pagina="/fatture-amazon/contestare" title="Rotte da contestare" subtitle="Le rotte che Amazon ha pagato meno del giusto: dove, quando e quanto manca." />

      <section className="space-y-3">
        <h2 className="text-[19px] font-semibold">In breve<Guida cosa="Le rotte pagate meno del giusto e quanti soldi mancano." da="le fatture Amazon, dall'anno scorso a oggi" come={`Prezzo giusto = quello pagato più spesso per la stessa rotta nelle altre station, lo stesso giorno (se sono meno di due, entro 3, 15 o 45 giorni). Da contestare se il nostro è più basso di oltre l'${pct}%. Le correzioni già arrivate in fattura si tolgono.`} perche="Amazon paga la stessa rotta allo stesso prezzo a tutti: una riga più bassa è un errore, e va contestato subito." /></h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumeroDettaglio etichetta="Da recuperare" valore={`${eur(somma(aperti))} €`} href={link("aperti")} attivo={vista === "aperti"} tono={aperti.length ? "danger" : "ok"} anteprima={anteprima(aperti)} totaleRighe={aperti.length}
            sotto={<Quota valore={somma(aperti)} base={baseAperti} su="del fatturato delle station e dei mesi in elenco" />}
            guida={{ cosa: "I soldi che mancano nelle rotte ancora da contestare.", da: "le fatture Amazon", come: "(prezzo giusto − prezzo pagato) × rotte, meno le correzioni già arrivate.", perche: "È quanto chiedere ad Amazon." }} />
          <NumeroDettaglio etichetta="Contestazioni da fare" valore={aperti.length} href={link("aperti")} attivo={vista === "aperti"} tono={aperti.length ? "danger" : "ok"} anteprima={aperti.slice(0, 5).map((x) => [`${x.ds} · ${x.numero}`, `${x.rotte} rotte`])} totaleRighe={aperti.length}
            sotto={`${aperti.reduce((a, x) => a + x.rotte, 0)} rotte pagate meno`}
            guida={{ cosa: "Quante contestazioni mandare.", da: "le fatture Amazon", come: "Le rotte della stessa fattura, con la stessa voce e lo stesso prezzo sbagliato, fanno una contestazione sola.", perche: "Per sapere quanto lavoro c'è." }} />
          <NumeroDettaglio etichetta="Già gestite" valore={gestiti.length} href={link("gestiti")} attivo={vista === "gestiti"} anteprima={anteprima(gestiti)} totaleRighe={gestiti.length}
            sotto={gestiti.length ? <>{eur(somma(gestiti))} €</> : "nessuna"}
            guida={{ cosa: "Quelle già segnate come gestite, per esempio mandate ad Amazon.", da: "il pulsante «Segna gestito» di questa pagina", come: "Restano qui finché in fattura non arriva la correzione.", perche: "Per sapere cosa è già partito." }} />
          <NumeroDettaglio etichetta="Segnate a mano, aperte" valore={manoAperte.length} href="/fatture-amazon/contestare?vista=aperti#segnate" tono={manoAperte.length ? "danger" : "ok"} anteprima={manoAperte.slice(0, 5).map((x) => [`${x.ds} · ${gg(x.giorno)}`, x.importo === null ? "importo da calcolare" : `${eur(x.importo)} €`])} totaleRighe={manoAperte.length}
            sotto={manoAperte.length ? <>{eur(manoSoldi.euro)} €{manoSoldi.senzaImporto ? ` · ${manoSoldi.senzaImporto} senza importo` : ""}</> : "nessuna"}
            guida={{ cosa: "Errori che il sito non trova da solo e che ha segnato una persona: per esempio una rotta fatturata più corta di quella fatta.", da: "il modulo in fondo a questa pagina", come: "Gli euro sono la somma degli importi scritti.", perche: "Se non si segnano, si dimenticano." }} />
        </div>
      </section>

      <section className="card space-y-2 p-4 text-sm">
        <h2 className="text-[17px] font-semibold">Come contestare</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Apri «Testo da copiare» e mandalo ad Amazon, come fai per le fatture.</li>
          <li>Premi «Segna gestito» e scrivi dove e quando l&apos;hai mandato.</li>
          <li>Quando Amazon corregge, nelle fatture dopo arriva la differenza e la riga sparisce da sola.</li>
        </ol>
      </section>

      <p className="text-sm">L&apos;aumento di Amazon dal 1° gennaio 2027, arretrato compreso, si controlla in <Link className="text-brand underline" href="/fatture-amazon/tariffe#aumento">Tariffe delle rotte</Link>.</p>

      <section id="segnate" className="scroll-mt-28 space-y-3">
        <h2 className="text-[19px] font-semibold">Segnate a mano · {manoElenco.length}<Guida cosa="Le contestazioni segnate da una persona, con quello che il sito sa di quel giorno." da="il modulo in fondo alla pagina, i dati di Amazon del giorno dopo (Harmony) e, quando arriva, la fattura" perche="Se una rotta lunga viene pagata come una corta il prezzo sembra giusto: l'errore lo vede solo chi sa che rotta era." /></h2>
        {manoElenco.length === 0 ? (
          <p className="card p-4 text-sm text-ink-muted">{vista === "gestiti" ? "Nessuna di quelle segnate a mano è già gestita." : "Nessuna contestazione segnata a mano."}</p>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {manoElenco.map((x) => (
              <article key={x.id} className="card space-y-2 p-4 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="text-[16px] font-semibold">{x.ds} · {gg(x.giorno)}</h3>
                  {x.importo !== null ? <span className="font-mono font-semibold text-danger">{eur(x.importo)} € <span className="font-sans text-xs font-normal text-ink-muted">più IVA</span></span> : <span className="text-xs text-ink-muted">importo da calcolare</span>}
                </div>
                <p className="font-semibold">{x.titolo}</p>
                <p className="whitespace-pre-line">{x.cosa}</p>
                <dl className="space-y-1 rounded-control bg-surface-sunken p-3">
                  <div><dt className="inline font-semibold">Amazon, il giorno dopo: </dt><dd className="inline">{x.harmony ? fraseBlocchi(x.harmony) : "mancano le rotte di quel giorno."}</dd></div>
                  <div><dt className="inline font-semibold">In fattura: </dt><dd className="inline">{x.fattura ? <>{fraseBlocchi(x.fattura.blocchi)} ({x.fattura.numeri.map((n, i) => <span key={n}>{i ? ", " : ""}<Link className="font-mono text-brand hover:underline" href={`/fatture-amazon/registro?q=${encodeURIComponent(n)}`}>{n}</Link></span>)})</> : "la fattura di quel giorno non è ancora arrivata."}</dd></div>
                </dl>
                <details><summary className="cursor-pointer font-semibold text-brand">Testo da copiare</summary><p className="mt-1 select-all whitespace-pre-line rounded-control bg-surface-sunken p-2 text-xs">{x.testo}</p></details>
                <p className="text-xs text-ink-muted">Segnata il {x.creataIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}{x.creataDa ? ` da ${x.creataDa}` : ""}{x.chiestaDa ? `, su segnalazione di ${x.chiestaDa}` : ""}.</p>
                {user.superAdmin && <SegnaCaso controllo="CONTESTA" chiave={x.id} titolo={`${x.ds}, ${gg(x.giorno)}: ${x.titolo}`.slice(0, 200)} stato={statoMano[x.id]} />}
              </article>
            ))}
          </div>
        )}
        {manoElenco.length > 1 && <p className="text-sm text-ink-muted">In tutto: {manoElenco.length} contestazioni, {eur(sommaAperte(manoElenco).euro)} € con l&apos;importo scritto.</p>}
      </section>

      <section id="elenco" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-[19px] font-semibold">{VISTE[vista]} · {elenco.length}<Guida cosa="Dove, quando e quanto manca, una riga per ogni contestazione." da="le fatture Amazon" come="Da recuperare = differenza − correzioni già arrivate." perche="È l'elenco da mandare ad Amazon." /></h2>
          {(Object.keys(VISTE) as (keyof typeof VISTE)[]).map((v) => (
            <Link key={v} href={link(v)} className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${v === vista ? "border-brand bg-brand-light text-brand" : "border-line hover:border-brand"}`}>{VISTE[v]}</Link>
          ))}
        </div>
        {elenco.length === 0 ? (
          <p className="card p-4 text-sm text-ink-muted">{vista === "aperti" ? "✓ Nessuna rotta pagata meno della tariffa, nelle fatture arrivate finora." : "Niente con questo filtro."}</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <ThSpiegato cosa="La station della riga (DVN5 e DVN6 stanno in DVN1, DLZ3 in DLZ2)." da="la fattura">Station</ThSpiegato>
                  <ThSpiegato cosa="Numero della fattura Amazon con la riga pagata meno." da="la fattura">Fattura</ThSpiegato>
                  <ThSpiegato cosa="La voce della rotta come è scritta in fattura." da="la fattura">Voce</ThSpiegato>
                  <ThSpiegato cosa="I giorni del servizio pagati meno." da="la fattura (data del servizio, non della fattura)">Giorni</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Quante rotte sono state pagate meno." da="la fattura">Rotte</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Prezzo pagato per una rotta." come="Imponibile della riga ÷ rotte." da="la fattura">Pagato</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Prezzo di una rotta con la stessa voce nelle altre station." come="Il prezzo più pagato (pesato sulle rotte) nelle altre station lo stesso giorno; se sono meno di due, entro 3, 15 o 45 giorni." da="le altre fatture Amazon">Giusto</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Quanto manca in tutto." come="(Giusto − Pagato) × Rotte." da="calcolo">Differenza</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Correzioni già pagate da Amazon per questa voce e station." come="Righe «Modifiche - voce - stessa voce» arrivate dopo, assegnate prima ai casi più vecchi." da="le fatture successive">Corretto</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Quanto chiedere ad Amazon." come="Differenza − Corretto." da="calcolo">Da recuperare</ThSpiegato>
                  <ThSpiegato cosa="Testo pronto da mandare ad Amazon e stato della contestazione." da="questa pagina">Contestazione</ThSpiegato>
                </tr>
              </thead>
              <tbody>
                {elenco.map((x) => {
                  const k = chiaveTariffa(x);
                  const testo = `Fattura ${x.numero}, station ${x.ds}: nei giorni ${x.giorni.map(gg).join(", ")} la voce «${x.descrizione}» è stata pagata ${eur(x.pagato)} € a rotta invece di ${eur(x.giusto)} € (tariffa pagata alle altre station negli stessi giorni). Rotte: ${x.rotte}. Differenza da riconoscere: ${eur(x.daRecuperare)} € più IVA.`;
                  return (
                    <tr key={k}>
                      <td className="font-semibold">{x.ds}</td>
                      <td className="whitespace-nowrap"><Link className="font-mono text-brand hover:underline" href={`/fatture-amazon/registro?q=${encodeURIComponent(x.numero)}`}>{x.numero}</Link></td>
                      <td className="min-w-[200px]">{x.descrizione}</td>
                      <td className="whitespace-nowrap">{x.dal === x.al ? gg(x.dal) : `dal ${gg(x.dal)} al ${gg(x.al)}`}<span className="block text-xs text-ink-muted">{nomeMese(x.mese)} · {x.giorni.length} {x.giorni.length === 1 ? "giorno" : "giorni"}</span></td>
                      <td className="text-right font-mono">{x.rotte}</td>
                      <td className="text-right font-mono text-danger">{eur(x.pagato)}</td>
                      <td className="text-right font-mono">{eur(x.giusto)}</td>
                      <td className="text-right font-mono">{eur(x.differenza)}</td>
                      <td className="text-right font-mono">{x.corretto ? eur(x.corretto) : "—"}</td>
                      <td className="text-right font-mono font-semibold text-danger">{eur(x.daRecuperare)}<Quota className="block" valore={x.daRecuperare} base={x.pagato * x.rotte} su="del pagato" /></td>
                      <td className="min-w-[220px]">
                        <details><summary className="cursor-pointer text-sm font-semibold text-brand">Testo da copiare</summary><p className="mt-1 select-all whitespace-normal rounded-control bg-surface-sunken p-2 text-xs">{testo}</p></details>
                        {user.superAdmin && <div className="mt-2"><SegnaCaso controllo="TARIFFE" chiave={k} titolo={`${x.ds}, ${x.numero}: ${x.descrizione}`.slice(0, 200)} stato={stato[k]} /></div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="font-semibold">
                <td>Totale</td><td>{quante(elenco.length, "riga", "righe")}</td><td></td><td></td>
                <td className="text-right font-mono">{sommaDi(elenco, (x) => x.rotte).toLocaleString("it-IT", { useGrouping: "always" })}</td><td></td><td></td>
                <td className="text-right font-mono">{eur(sommaDi(elenco, (x) => x.differenza))}</td>
                <td className="text-right font-mono">{elenco.some((x) => x.corretto) ? eur(sommaDi(elenco, (x) => x.corretto)) : "—"}</td>
                <td className="text-right font-mono text-danger">{eur(sommaDi(elenco, (x) => x.daRecuperare))}<Quota className="block" valore={sommaDi(elenco, (x) => x.daRecuperare)} base={sommaDi(elenco, (x) => x.pagato * x.rotte)} su="del pagato" /></td>
                <td></td>
              </tr></tfoot>
            </table>
          </div>
        )}
      </section>

      {user.superAdmin && (
        <Esplodi id="segna" titolo="Segna una contestazione" riassunto="Un errore che il sito non trova da solo, per esempio una rotta fatturata più corta">
          <div className="space-y-3">
            <p className="text-sm text-ink-muted">Il sito ci mette accanto le rotte di quel giorno secondo Amazon e, quando arriva, la fattura. Non si cancella: se era sbagliata, segnala gestita e scrivi che non serviva.</p>
            <NuovaContestazione station={DS_FATTURATO} />
          </div>
        </Esplodi>
      )}
    </div>
  );
}
