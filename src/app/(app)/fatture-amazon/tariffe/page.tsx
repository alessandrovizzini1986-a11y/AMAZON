import Link from "next/link";
import { Guida } from "@/components/Guida";
import { PageHeader } from "@/components/ui";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { ThSpiegato } from "@/components/ThSpiegato";
import { tariffeCaricate } from "@/lib/fatture/tariffeSotto";
import { minutiBlocco, MINUTI_ROTTA_STANDARD } from "@/domain/fatture/fatturato";
import { SOGLIA_TARIFFA, type TariffaRotta } from "@/domain/fatture/tariffeSotto";
import { stationUtente, utenteCon } from "../dati";
import { statiCasi } from "@/lib/casi";
import { statoPerChiave } from "@/domain/casi";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { aumentoCaricato } from "@/lib/fatture/aumento";
import { Aumento } from "./Aumento";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tariffe delle rotte — FleetDSP" };

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const gg = (d: string) => d.split("-").reverse().join("/");
const TIPI: Record<string, string> = { ND_STANDARD: "Next day", ND_ORDT: "ORDT", ND_SWA: "SWA", ND_CARGOBIKE: "Cargo bike (a blocco)", ND_MICRO: "Micro Oversize", SD_A: "Same day A", SD_B: "Same day B", SD_C: "Same day C", SD_ALTRO: "Same day" };
const durata = (v: string) => { const m = minutiBlocco(v); return m === null ? "—" : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`; };
const VISTE = { vigore: "In uso", cambiate: "Cambiate", tutte: "Tutte" } as const;
/** una voce è "in uso" se compare nelle fatture degli ultimi 60 giorni caricati */
const GIORNI_IN_USO = 60;
const GIORNI_RECENTE = 90;

export default async function TariffePage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const p = await searchParams;
  const vista = (p.vista && p.vista in VISTE ? p.vista : "vigore") as keyof typeof VISTE;
  const [tutte, aumento, salvati] = await Promise.all([tariffeCaricate(), aumentoCaricato().catch(() => null), statiCasi()]);
  const mia = await stationUtente(user);
  const ultimo = tutte.reduce((a, x) => (x.ultima > a ? x.ultima : a), "");
  const meno = (giorni: number) => (ultimo ? new Date(Date.parse(ultimo + "T00:00:00Z") - giorni * 864e5).toISOString().slice(0, 10) : "");
  const inUso = tutte.filter((x) => x.ultima >= meno(GIORNI_IN_USO));
  const cambiate = tutte.filter((x) => x.prima !== null).sort((a, b) => b.dal.localeCompare(a.dal));
  const recenti = cambiate.filter((x) => x.dal >= meno(GIORNI_RECENTE));
  const elenco: TariffaRotta[] = vista === "vigore" ? inUso : vista === "cambiate" ? cambiate : tutte;
  const standard = inUso.find((x) => x.descrizione === "Standard Parcel - Block of 7 Hours 48 Minutes");
  const link = (v: keyof typeof VISTE) => `/fatture-amazon/tariffe?vista=${v}#elenco`;
  const pct = (x: TariffaRotta) => (x.prima ? ((x.prezzo - x.prima) / x.prima) * 100 : null);
  const DA = "le fatture Amazon";

  return (
    <div className="space-y-6">
      <PageHeader pagina="/fatture-amazon/tariffe" title="Tariffe delle rotte" subtitle="Quanto paga Amazon ogni tipo di rotta, da quando, e cosa è cambiato." />

      <section className="space-y-3">
        <h2 className="text-[19px] font-semibold">In breve<Guida cosa="Quanto paga Amazon una rotta oggi, e le tariffe cambiate di recente." da={DA} come={`Tariffa = il prezzo di una rotta che più station hanno ricevuto nelle ultime 4 settimane. È cambiata quando il prezzo di prima, pagato ad almeno 2 station, è diverso di oltre l'${Math.round(SOGLIA_TARIFFA * 100)}%.`} perche="Viene dalle fatture vere: un aumento si vede subito, senza aggiornare niente a mano." /></h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <NumeroDettaglio etichetta="Rotta standard 7h48" valore={standard ? `${eur(standard.prezzo)} €` : "—"} href={link("vigore")}
            sotto={standard ? `dal ${gg(standard.dal)}${standard.prima ? `, prima ${eur(standard.prima)} €` : ""}` : "non è nelle fatture recenti"}
            guida={{ cosa: "La tariffa della rotta standard da 7 ore e 48 minuti.", da: DA, perche: "È quella di quasi tutte le rotte." }} />
          <NumeroDettaglio etichetta="Cambiate negli ultimi 90 giorni" valore={recenti.length} href={link("cambiate")} attivo={vista === "cambiate"} tono={recenti.length ? "warn" : undefined}
            anteprima={recenti.slice(0, 5).map((x) => [x.descrizione, `${eur(x.prezzo)} €`])} totaleRighe={recenti.length}
            sotto={recenti.length ? `l'ultima dal ${gg(recenti[0].dal)}` : "nessuna"}
            guida={{ cosa: `Tariffe nuove cominciate negli ultimi ${GIORNI_RECENTE} giorni.`, da: DA, come: "Diverse da quelle di prima di oltre l'1%.", perche: "Per accorgersi subito di aumenti e riduzioni." }} />
          <NumeroDettaglio etichetta="Tariffe in uso" valore={inUso.length} href={link("vigore")} attivo={vista === "vigore"}
            anteprima={inUso.slice(0, 5).map((x) => [x.descrizione, `${eur(x.prezzo)} €`])} totaleRighe={inUso.length}
            sotto={ultimo ? `fatture fino al ${gg(ultimo)}` : "nessuna fattura"}
            guida={{ cosa: `Tipi di rotta in fattura negli ultimi ${GIORNI_IN_USO} giorni.`, da: DA, perche: "Quelle vecchie si vedono con «Tutte»." }} />
        </div>
        <p className="text-sm text-ink-muted">Le rotte pagate meno di così sono in <Link className="text-brand underline" href="/fatture-amazon/contestare">Rotte da contestare</Link>.</p>
      </section>

      {aumento ? <Aumento e={aumento} solo={mia ? dsAmazon(mia) : null} casi={statoPerChiave(salvati, "AUMENTO")} segna={!!user.superAdmin} />
        : <p id="aumento" className="card scroll-mt-28 p-4 text-sm">Non riesco a controllare adesso l&apos;aumento di gennaio 2027. Ricarica la pagina.</p>}

      <section id="elenco" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-[19px] font-semibold">{VISTE[vista]} · {elenco.length}<Guida cosa="Per ogni tipo di rotta: tariffa, da quando, tariffa di prima e chi la riceve." da={DA} perche="È il listino di Amazon, aggiornato dalle fatture." /></h2>
          {(Object.keys(VISTE) as (keyof typeof VISTE)[]).map((v) => (
            <Link key={v} href={link(v)} className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${v === vista ? "border-brand bg-brand-light text-brand" : "border-line hover:border-brand"}`}>{VISTE[v]}</Link>
          ))}
        </div>
        {elenco.length === 0 ? <p className="card p-4 text-sm text-ink-muted">Nessuna tariffa con questo filtro.</p> : (
          <div className="card overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <ThSpiegato cosa="La voce della rotta come è scritta in fattura." da="la fattura">Voce</ThSpiegato>
                  <ThSpiegato cosa="Tipo di rotta." come={`Le rotte più corte della standard (${MINUTI_ROTTA_STANDARD / 60 | 0}h48) sono blocchi corti.`} da="la voce della fattura">Tipo</ThSpiegato>
                  <ThSpiegato cosa="Durata del blocco scritta nella voce." da="la voce">Durata</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Quanto paga Amazon per una rotta oggi." come="Il prezzo ricevuto da più station nelle ultime 4 settimane." da="le fatture">Tariffa €</ThSpiegato>
                  <ThSpiegato cosa="Da quando vale la tariffa." da="le fatture">Dal</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="La tariffa di prima, se è cambiata." come="Ultimo prezzo diverso di oltre l'1% pagato ad almeno 2 station." da="le fatture">Prima</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="Di quanto è cambiata." come="(Tariffa − prima) ÷ prima.">Differenza</ThSpiegato>
                  <ThSpiegato cosa="Station che ricevono questa tariffa (DVN5 e DVN6 in DVN1, DLZ3 in DLZ2)." da="le fatture">Station</ThSpiegato>
                  <ThSpiegato cosa="Ultimo giorno di servizio fatturato con questa voce." da="le fatture">Ultima</ThSpiegato>
                </tr>
              </thead>
              <tbody>
                {elenco.map((x) => {
                  const v = pct(x), nuova = x.prima !== null && x.dal >= meno(GIORNI_RECENTE);
                  return (
                    <tr key={x.descrizione}>
                      <td className="min-w-[220px]">{x.descrizione}{nuova && <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn">nuova</span>}</td>
                      <td className="whitespace-nowrap">{TIPI[x.classe] ?? x.classe}</td>
                      <td className="whitespace-nowrap">{durata(x.descrizione)}</td>
                      <td className="text-right font-mono font-semibold">{eur(x.prezzo)}</td>
                      <td className="whitespace-nowrap">{gg(x.dal)}</td>
                      <td className="text-right font-mono">{x.prima !== null ? eur(x.prima) : "—"}</td>
                      <td className={`text-right font-mono ${v !== null && v > 0 ? "text-ok" : v !== null && v < 0 ? "text-danger" : ""}`}>{v === null ? "—" : `${v > 0 ? "+" : ""}${v.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%`}{x.prima !== null && <span className="block text-xs text-ink-muted">{x.prezzo - x.prima > 0 ? "+" : ""}{eur(x.prezzo - x.prima)} €</span>}</td>
                      <td className="min-w-[140px] text-sm">{x.station.join(", ")}{x.altriPrezzi > 0 && <span className="block text-xs text-danger">{x.altriPrezzi} rotte pagate in modo diverso</span>}</td>
                      <td className="whitespace-nowrap">{gg(x.ultima)}</td>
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
