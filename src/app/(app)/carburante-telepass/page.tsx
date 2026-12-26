import { Guida } from "@/components/Guida";
import Link from "next/link";
import { Aggiornato } from "@/components/Aggiornato";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { MESI, STATION_TELEPASS } from "@/domain/telepass/comune";
import { cartaNonAttribuita } from "@/domain/telepass/anagrafiche";
import { fraseMese, statoElaborazione, type Elaborazione } from "./sintesi";
import { leggiRunQ8, leggiRunTelepass, ultimiImport, type RunRiga } from "./dati";

const ELENCO = "Fuel card e Telepass"; // il titolo della pagina: `nomeVoce` dà quello della sezione

export const dynamic = "force-dynamic";
export const metadata = { title: "Telepass e carburante — FleetDSP" };

/** la casella di un mese in tabella: stessa regola della frase in testa */
function Casella({ e, anno, mese, href }: { e: Elaborazione; anno: number; mese: number; href: string }) {
  const s = statoElaborazione(e, anno, mese);
  if (s.stato === "NON_LETTO") return <span className="text-ink-muted">—</span>;
  if (s.stato === "DA_FARE") return <Link href={href} className="badge-neutral hover:underline">da fare</Link>;
  if (s.stato === "PRIMA") return <><Link href={href} className="badge-warn hover:underline">fatto il {s.il}</Link><span className="block text-xs text-ink-muted">prima della fine del mese: va rifatto</span></>;
  return <Link href={href} className="badge-ok hover:underline">fatto il {s.il}</Link>;
}

export default async function CarburanteTelepassPage() {
  assertCan(await requireUser(), "telepass.view"); // il layout non basta: Next non lo riesegue passando tra le sue pagine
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
        pagina="/carburante-telepass"
        title="Stato del mese: Telepass e carburante"
        subtitle="Quali mesi di Telepass e gasolio sono fatti e quali mancano."
      />
      <p className="text-[19px] font-semibold leading-snug">{frase}</p>

      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Gli ultimi 12 mesi<Guida cosa={"Se Telepass e Q8 del mese sono già stati salvati e quante cose restano da sistemare."} da={"i file del mese salvati nelle pagine Telepass e Carburante Q8"} come={"Vale l'ultimo salvataggio del mese; se è stato fatto prima della fine del mese il file non era intero, e va rifatto. Da sistemare = Telepass senza station o contati su GLS + carte senza station o riconosciute solo dall'identificativo."} perche={"Per sapere quali mesi sono ancora da fare."} /></h2>
        <table className="table-base text-sm">
          <thead><tr><th>Mese</th><th>Telepass</th><th>Gasolio (Q8)</th><th>Da sistemare</th></tr></thead>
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
                  <td className={an ? "font-semibold text-warn" : "text-ink-muted"}>{!tp || !q8 || (!t && !q) ? "—" : an ? <><Link href="/carburante-telepass/anagrafiche" className="underline">{an}</Link><span className="block text-xs font-normal text-ink-muted">correggi l&apos;elenco in «{ELENCO}», poi ricarica il file del mese</span></> : an}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Link href="/carburante-telepass/anagrafiche" className="card p-4 hover:border-brand">
          <div className="text-sm font-medium text-ink-muted">Elenco dei Telepass<Guida cosa={"Quanti Telepass ci sono nell'elenco che dice di quale station è ognuno."} da={`il file dei Telepass caricato in ${ELENCO}`} come={"Si contano quelli ancora presenti nell'ultimo file caricato."} perche={"Con l'elenco vecchio i pedaggi finiscono sulla station sbagliata o restano senza station."} /></div>
          <div className="text-2xl font-bold">{disp.filter((d) => !d.nonPiuInFile).length} Telepass</div>
          <div className="text-xs text-ink-muted">Ultimo file: {imp("TELEPASS") ? <><Aggiornato il={imp("TELEPASS")!.eseguitoIl} prefisso="" vecchioDopo={45} /> ({imp("TELEPASS")!.eseguitoDa})</> : "mai"}{nonStd ? ` · ${nonStd} con una station che non riconosco` : ""}</div>
        </Link>
        <Link href="/carburante-telepass/anagrafiche" className={`card p-4 hover:border-brand ${nonAttr ? "border-warn bg-warn-soft" : ""}`}>
          <div className="text-sm font-medium text-ink-muted">Elenco delle fuel card<Guida cosa={"Quante carte carburante ci sono nell'elenco che dice di quale station è ognuna."} da={`il file delle fuel card caricato in ${ELENCO}`} come={"Si contano le carte ancora presenti nell'ultimo file caricato. In giallo se ce ne sono senza station."} perche={"Senza station i suoi rifornimenti non finiscono su nessuna station."} /></div>
          <div className="text-2xl font-bold">{carte.filter((c) => !c.nonPiuInFile).length} carte</div>
          <div className={`text-xs ${nonAttr ? "font-semibold text-warn" : "text-ink-muted"}`}>Ultimo file: {imp("FUELCARD") ? <><Aggiornato il={imp("FUELCARD")!.eseguitoIl} prefisso="" vecchioDopo={45} /> ({imp("FUELCARD")!.eseguitoDa})</> : "mai"}{nonAttr ? ` · ${nonAttr} senza station` : ""}</div>
        </Link>
      </section>
    </div>
  );
}
