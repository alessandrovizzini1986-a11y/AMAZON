import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { SchedeStrumenti } from "../SchedeStrumenti";
import { eSegnalibro, type Pulsante } from "@/domain/segnalibri/leggi";
import { SegnalibriClient } from "./SegnalibriClient";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { puoGiro } from "@/lib/portale-sync/server";
import { Segnalibro as GiroPortale } from "../portale-amazon/Segnalibro";

export const dynamic = "force-dynamic";
export const metadata = { title: "Segnalibri — FleetDSP" };

/** I segnalibri per i portali esterni: pulsanti da trascinare nella barra dei preferiti, con le istruzioni per usarli. */
export default async function SegnalibriPage() {
  const user = await requireUser();
  if (!can(user, "home.view")) redirect("/");
  const tutti = await db.segnalibro.findMany({ orderBy: [{ ordine: "asc" }, { titolo: "asc" }], select: { id: true, titolo: true, descrizione: true, istruzioni: true, pulsanti: true, nomeFile: true, aggiornatoIl: true, aggiornatoDa: true } });
  return (
    <div className="flex flex-col gap-5">
      <SchedeStrumenti />
      <PageHeader eyebrow="Strumenti e portali" title="Segnalibri" subtitle="Pulsanti da tenere nella barra dei preferiti del browser: si lanciano quando sei su un portale esterno e fanno da soli un lavoro ripetitivo. Qui li trovi tutti, con le istruzioni." />
      {(await puoGiro(user)) && (
        <section className="card p-4 text-sm md:p-5">
          <h2 className="mb-1 text-base font-semibold">Portale Amazon: un solo preferito<Guida cosa="Il preferito che scarica tutto dal portale logistics.amazon.it: pacchi, DNR, rotte, qualità e fatture nuove." da="Il sito: lo stesso pulsante di Soldi → Amazon → Dati Amazon." come="Premuto sul portale apre una finestra del sito, che chiede al portale solo quello che manca e lo salva." perche="Un preferito solo al posto di estrattore, esploratore e preferito delle fatture." /></h2>
          <p className="mb-2 text-ink-muted">Trascinalo nella barra dei preferiti e premilo sulla pagina del portale Amazon. Istruzioni, stato dei dati e recap in <Link className="underline" href="/portale-amazon">Dati Amazon</Link>.</p>
          <GiroPortale />
        </section>
      )}
      <SegnalibriClient admin={can(user, "config.manage")} segnalibri={tutti.map((s) => ({
        id: s.id, titolo: s.titolo, descrizione: s.descrizione, istruzioni: s.istruzioni, nomeFile: s.nomeFile,
        pulsanti: (Array.isArray(s.pulsanti) ? (s.pulsanti as unknown as Pulsante[]) : []).filter((p) => p && typeof p.nome === "string" && typeof p.codice === "string" && eSegnalibro(p.codice)),
        aggiornato: `${s.aggiornatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}${s.aggiornatoDa ? ` da ${s.aggiornatoDa}` : ""}`,
      }))} />
    </div>
  );
}
