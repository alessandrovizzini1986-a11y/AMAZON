import { Guida } from "@/components/Guida";
import Link from "next/link";
import { Aggiornato } from "@/components/Aggiornato";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { MESI, STATION_TELEPASS } from "@/domain/telepass/comune";
import { cartaNonAttribuita } from "@/domain/telepass/anagrafiche";
import { fraseMese, statoElaborazione, type Elaborazione } from "./sintesi";
import { leggiRunQ8, leggiRunTelepass, ultimiImport, type RunRiga } from "./dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Telepass e carburante — FleetDSP" };

/** la casella di un mese in tabella: stessa regola della frase in testa */
function Casella({ e, anno, mese, href }: { e: Elaborazione; anno: number; mese: number; href: string }) {
  const s = statoElaborazione(e, anno, mese);
  if (s.stato === "NON_LETTO") return <span className="text-ink-muted">—</span>;
  if (s.stato === "DA_FARE") return <Link href={href} className="badge-neutral hover:underline">da fare</Link>;
  if (s.stato === "PRIMA") return <><Link href={href} className="badge-warn hover:underline">elaborato il {s.il}</Link><span className="block text-xs text-ink-muted">prima della fine del mese: va rifatto</span></>;
  return <Link href={href} className="badge-ok hover:underline">fatto il {s.il}</Link>;
}

export default async function CarburanteTelepassPage() {
  const [tp, q8, imports, disp, carte] = await Promise.all([
    leggiRunTelepass(), leggiRunQ8(), ultimiImport(),
    db.telepassDispositivo.findMany({ select: { station: true, nonPiuInFile: true } }).catch(() => []),
    db.cartaCarburante.findMany({ select: { ds: true, nonPiuInFile: true } }).catch(() => []),
  ]);
  // ultimi 12 mesi, dal mese scorso all'indietro (il mese in corso si elabora a inizio mese successivo)
  const oggi = new Date();
  const mesi = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() - 1 - i, 1));
    return { anno: d.getUTCFullYear(), mese: d.getUTCMonth() + 1 };
  });
  const ultimo = (runs: RunRiga[] | null, a: number, m: number) => runs?.find((r) => r.anno === a && r.mese === m); // runs già in ordine decrescente
  // lettura non riuscita: non si sa, e non si può dire «da fare»
  const elaborazione = (runs: RunRiga[] | null, r: RunRiga | undefined): Elaborazione => (!runs ? "NON_LETTA" : r ? { il: r.eseguitoIl } : "DA_FARE");
  const imp = (t: string) => imports.find((i) => i.tipo === t);
  const nonStd = disp.filter((d) => !d.nonPiuInFile && !STATION_TELEPASS.includes(d.station)).length;
  const nonAttr = carte.filter((c) => !c.nonPiuInFile && cartaNonAttribuita(c.ds)).length;

  const scorso = mesi[0], tScorso = ultimo(tp, scorso.anno, scorso.mese), qScorso = ultimo(q8, scorso.anno, scorso.mese);
  const frase = fraseMese({ ...scorso, telepass: elaborazione(tp, tScorso), q8: elaborazione(q8, qScorso), anomalie: (tScorso?.anomalie ?? 0) + (qScorso?.anomalie ?? 0) });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Soldi · Telepass, fuel card e Area C"
        title="Stato del mese: Telepass e carburante"
      />
      <p className="-mt-4 text-[19px] font-semibold leading-snug">{frase}</p>

      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Stato per mese<Guida cosa={"Per gli ultimi 12 mesi se Telepass e Q8 sono già stati elaborati e quante anomalie restano aperte."} da={"le elaborazioni salvate nelle pagine Telepass e Carburante Q8"} come={"Vale l'ultima elaborazione salvata del mese; se è stata fatta prima della fine del mese il file non era intero, e va rifatta. Anomalie aperte = dispositivi non mappati o ricondotti a GLS + carte non censite o abbinate per identificativo."} perche={"Per sapere a colpo d'occhio quali mesi sono ancora da fare."} /></h2>
        <table className="table-base text-sm">
          <thead><tr><th>Mese</th><th>Telepass</th><th>Q8</th><th>Anomalie aperte</th></tr></thead>
          <tbody>
            {mesi.map(({ anno, mese }) => {
              const t = ultimo(tp, anno, mese);
              const q = ultimo(q8, anno, mese);
              const an = (t?.anomalie ?? 0) + (q?.anomalie ?? 0);
              return (
                <tr key={`${anno}-${mese}`}>
                  <td className="font-semibold">{MESI[mese]} {anno}</td>
                  <td><Casella e={elaborazione(tp, t)} anno={anno} mese={mese} href="/carburante-telepass/telepass" /></td>
                  <td><Casella e={elaborazione(q8, q)} anno={anno} mese={mese} href="/carburante-telepass/q8" /></td>
                  <td className={an ? "font-semibold text-warn" : "text-ink-muted"}>{!tp || !q8 || (!t && !q) ? "—" : an ? <><Link href="/carburante-telepass/anagrafiche" className="underline">{an}</Link><span className="block text-xs font-normal text-ink-muted">aggiorna le anagrafiche, poi rielabora il mese</span></> : an}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-ink-faint">Anomalie aperte = dispositivi non mappati o ricondotti a GLS - CASTEL MAGGIORE + carte non censite o abbinate per Identificativo, nell&apos;ultima elaborazione salvata del mese. Si chiudono aggiornando le anagrafiche e rielaborando. Ogni mese: aggiorna le anagrafiche se è cambiato qualcosa, elabora il CSV Telepass e l&apos;export Q8, controlla le anomalie e salva.</p>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Link href="/carburante-telepass/anagrafiche" className="card p-4 hover:border-brand">
          <div className="text-sm font-medium text-ink-muted">Mappa dispositivi Telepass<Guida cosa={"Quanti dispositivi Telepass ci sono nella mappa che dice a quale station appartiene ognuno."} da={"il file della mappa Telepass caricato in Anagrafiche"} come={"Si contano i dispositivi ancora presenti nell'ultimo file caricato."} perche={"Con la mappa vecchia i pedaggi finiscono sulla station sbagliata o restano non mappati."} /></div>
          <div className="text-2xl font-bold">{disp.filter((d) => !d.nonPiuInFile).length} dispositivi</div>
          <div className="text-xs text-ink-muted">Ultimo import: {imp("TELEPASS") ? <><Aggiornato il={imp("TELEPASS")!.eseguitoIl} prefisso="" vecchioDopo={45} /> ({imp("TELEPASS")!.eseguitoDa})</> : "mai"}{nonStd ? ` · ${nonStd} con STATION non standard` : ""}</div>
        </Link>
        <Link href="/carburante-telepass/anagrafiche" className={`card p-4 hover:border-brand ${nonAttr ? "border-warn bg-warn-soft" : ""}`}>
          <div className="text-sm font-medium text-ink-muted">Censimento fuel card<Guida cosa={"Quante carte carburante ci sono nel censimento che dice a quale station appartiene ognuna."} da={"il file del censimento fuel card caricato in Anagrafiche"} come={"Si contano le carte ancora presenti nell'ultimo file caricato. In giallo se ci sono carte senza station."} perche={"Una carta senza station fa finire i suoi rifornimenti tra le anomalie."} /></div>
          <div className="text-2xl font-bold">{carte.filter((c) => !c.nonPiuInFile).length} carte</div>
          <div className={`text-xs ${nonAttr ? "font-semibold text-warn" : "text-ink-muted"}`}>Ultimo import: {imp("FUELCARD") ? <><Aggiornato il={imp("FUELCARD")!.eseguitoIl} prefisso="" vecchioDopo={45} /> ({imp("FUELCARD")!.eseguitoDa})</> : "mai"}{nonAttr ? ` · ${nonAttr} carte senza DS` : ""}</div>
        </Link>
      </section>
    </div>
  );
}
