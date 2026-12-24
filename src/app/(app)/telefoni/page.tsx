import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { TelefoniClient } from "./TelefoniClient";
import { leggiCensimento } from "./dati";
import { riepiloga } from "./riepilogo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Telefoni e SIM — FleetDSP" };

export default async function TelefoniPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const user = await requireUser();
  if (!can(user, "telefoni.view")) redirect("/");
  // dalla ricerca del sito (/telefoni?q=numero): l'elenco, che di solito è chiuso, si apre già filtrato
  const q = (await searchParams).q;
  const cerca = (typeof q === "string" ? q : "").trim().slice(0, 80);
  // i conti si fanno qui su tutto il censimento; alla pagina vanno i numeri e le prime righe (il resto a richiesta)
  const { sim, telefoni, ultimo } = await leggiCensimento();
  const { riepilogo, subito } = riepiloga(sim, telefoni);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/telefoni" title="Telefoni e SIM" action={<Link className="btn-secondary" href="/telefoni/censimento">Censimento SIM con le station</Link>}
        subtitle="Il file Wind ufficiale dice cosa paghiamo (SIM e telefoni a canone); i file delle station dicono dove sono, a chi sono assegnati, in che stato, e PIN/PUK. Qui li vedi abbinati: in giallo quello che paghiamo ma non risulta da nessuna parte." />
      <TelefoniClient subito={subito} riepilogo={riepilogo} aggiornatoIl={ultimo?.toISOString() ?? null} puoCaricare={can(user, "telefoni.manage")} puoCodici={can(user, "telefoni.codici")} cercato={cerca} />
    </div>
  );
}
