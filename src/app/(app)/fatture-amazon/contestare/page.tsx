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
import { statoPerChiave } from "@/domain/casi";
import { chiaveTariffa, SOGLIA_TARIFFA } from "@/domain/fatture/tariffeSotto";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { stationUtente, utenteCon } from "../dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rotte da contestare — FleetDSP" };

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const gg = (d: string) => d.split("-").reverse().join("/");
const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7))]} ${m.slice(0, 4)}`;
const VISTE = { aperti: "Da contestare", gestiti: "Già gestiti", tutti: "Tutti" } as const;

export default async function ContestarePage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const p = await searchParams;
  const vista = (p.vista && p.vista in VISTE ? p.vista : "aperti") as keyof typeof VISTE;
  const solo = await stationUtente(user); // RESP_MEZZI: solo la propria station
  const [tutti, salvati] = await Promise.all([rottePagateMenoCaricate(), statiCasi()]);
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
      <PageHeader eyebrow="Soldi · Amazon · fatture" title="Rotte da contestare" subtitle="Rotte pagate da Amazon meno della tariffa: dove, quando, in quale fattura e quanto manca." />

      <section className="space-y-3">
        <h2 className="text-[19px] font-semibold">In sintesi<Guida cosa="Quante righe di fattura hanno una rotta pagata meno del giusto e quanti soldi mancano." da="le fatture Amazon caricate (Importa PDF e storico), dall'anno scorso a oggi" come={`Per ogni riga di rotta: prezzo pagato = imponibile ÷ rotte. Prezzo giusto = il prezzo più pagato per la stessa voce (es. «Standard Parcel - Block of 9 Hours») nelle altre station entro 3 giorni; se nessun'altra station la fa in quei giorni si guarda a 15 e poi a 45 giorni. Da contestare se è più basso di oltre l'${pct}% (i cambi di tariffa normali sono sotto l'${pct}%). Le correzioni già arrivate in fattura («Modifiche - rotta - stessa rotta») si tolgono dalla differenza.`} perche="Amazon paga la stessa rotta allo stesso prezzo a tutte le station: una riga più bassa è un errore che costa soldi e va contestato subito." /></h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <NumeroDettaglio etichetta="Da recuperare" valore={`${eur(somma(aperti))} €`} href={link("aperti")} attivo={vista === "aperti"} tono={aperti.length ? "danger" : "ok"} anteprima={anteprima(aperti)} totaleRighe={aperti.length}
            sotto={<Quota valore={somma(aperti)} base={baseAperti} su="del fatturato di quelle station in quei mesi" />}
            guida={{ cosa: "Soldi che mancano nelle righe ancora da contestare.", da: "le fatture Amazon caricate", come: "Somma di (prezzo giusto − prezzo pagato) × rotte, meno le correzioni già arrivate. Percentuale: sul fatturato delle stesse station negli stessi mesi.", perche: "È quanto chiedere ad Amazon." }} />
          <NumeroDettaglio etichetta="Righe da contestare" valore={aperti.length} href={link("aperti")} attivo={vista === "aperti"} tono={aperti.length ? "danger" : "ok"} anteprima={aperti.slice(0, 5).map((x) => [`${x.ds} · ${x.numero}`, `${x.rotte} rotte`])} totaleRighe={aperti.length}
            sotto={`${aperti.reduce((a, x) => a + x.rotte, 0)} rotte pagate meno`}
            guida={{ cosa: "Gruppi di rotte pagate meno: una riga per station, fattura, voce e prezzo.", da: "le fatture Amazon caricate", come: "Righe della stessa fattura con la stessa voce e lo stesso prezzo sbagliato messe insieme.", perche: "Ogni riga è una contestazione da fare." }} />
          <NumeroDettaglio etichetta="Già gestite" valore={gestiti.length} href={link("gestiti")} attivo={vista === "gestiti"} anteprima={anteprima(gestiti)} totaleRighe={gestiti.length}
            sotto={gestiti.length ? <>{eur(somma(gestiti))} €</> : "nessuna"}
            guida={{ cosa: "Righe che hai già segnato come gestite (per esempio: contestate, in attesa della correzione).", da: "il pulsante «Segna gestito» di questa pagina", come: "Restano qui finché nella fattura non arriva la correzione; non contano più nei Controlli.", perche: "Per sapere cosa è già partito." }} />
        </div>
      </section>

      <section className="card space-y-2 p-4 text-sm">
        <h2 className="text-[17px] font-semibold">Come contestare<Guida cosa="I dati da mandare ad Amazon per ogni riga." da="questa pagina" come="Ogni riga dell'elenco ha il testo pronto da copiare." perche="Con fattura, giorni, voce e prezzi la contestazione è precisa e non si perde tempo." /></h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Per ogni riga apri «Testo da copiare»: c&apos;è la station, il numero della fattura, i giorni, la voce, le rotte, il prezzo pagato, quello giusto e la differenza.</li>
          <li>Mandalo ad Amazon dal canale che usi per le fatture e premi «Segna gestito» scrivendo dove e quando l&apos;hai mandato.</li>
          <li>Quando Amazon corregge, nella fattura arriva una riga «Modifiche - voce - stessa voce»: al caricamento la differenza si toglie da sola.</li>
        </ol>
        <p className="text-ink-muted">Il controllo gira a ogni caricamento delle fatture (avviso subito in Importa PDF) e ogni notte (avviso in campanella e sul telefono per ogni riga nuova).</p>
      </section>

      <section id="elenco" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-[19px] font-semibold">{VISTE[vista]} · {elenco.length}<Guida cosa="Una riga per station, fattura, voce e prezzo pagato: dove, quando e quanto manca." da="le fatture Amazon caricate" come="Prezzo giusto = prezzo più pagato per la stessa voce nelle altre station negli stessi giorni. Da recuperare = differenza − correzioni già arrivate." perche="È l'elenco da contestare." /></h2>
          {(Object.keys(VISTE) as (keyof typeof VISTE)[]).map((v) => (
            <Link key={v} href={link(v)} className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${v === vista ? "border-brand bg-brand text-white" : "border-line hover:border-brand"}`}>{VISTE[v]}</Link>
          ))}
        </div>
        {elenco.length === 0 ? (
          <p className="card p-4 text-sm text-ink-muted">{vista === "aperti" ? "Nessuna rotta pagata meno della tariffa nelle fatture caricate." : "Nessuna riga."}</p>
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
                  <ThSpiegato className="text-right" cosa="Prezzo di una rotta con la stessa voce nelle altre station." come="Il prezzo più pagato (pesato sulle rotte) nelle altre station entro 3 giorni; se manca, 15 o 45." da="le altre fatture Amazon">Giusto</ThSpiegato>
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
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
