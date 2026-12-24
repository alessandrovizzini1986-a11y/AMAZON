import Link from "next/link";
import { can } from "@/lib/rbac";
import { meseScelto } from "@/lib/meseServer";
import { PageHeader } from "@/components/ui";
import { puoAprire } from "@/components/navModel";
import { apreFileGls } from "@/lib/gls/file";
import { festivi, oggiIso, tariffe, utenteCosti } from "../dati";
import { MetaMeseClient } from "./MetaMeseClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stima di metà mese — FleetDSP" };

export default async function MetaMesePage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await utenteCosti("costi.view");
  const oggi = oggiIso();
  const mese = await meseScelto((await searchParams).mese, oggi.slice(0, 7));
  const [tar, fest] = await Promise.all([tariffe(), festivi(Number(mese.slice(0, 4)))]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi/meta-mese" title="Stima di metà mese"
        subtitle="Il terzo lunedì del mese, dopo la verifica dei tracking: le ore per categoria fino al giorno della stima, per station e per GLS, proiettate sul mese intero. Scarichi il foglio già compilato da copiare nel file Stima Costi che alleghi alla mail." />
      <p className="text-sm text-ink-muted">Prima volta? <Link className="underline" href="/corsi">Fai il corso «La stima di metà mese»</Link>: spiega il file e tutti i passi della giornata.</p>
      <MetaMeseClient mese={mese} oggi={oggi} canRun={can(user, "costi.run")} tariffe={tar} festivi={fest}
        puoArchivio={can(user, "presenze.run") && puoAprire(user, "/presenze/archivio")} puoFile={await apreFileGls(user)} />
    </div>
  );
}
