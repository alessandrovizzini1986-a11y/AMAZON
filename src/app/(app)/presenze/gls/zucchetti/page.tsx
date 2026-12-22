import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { festiviAnno } from "@/domain/costi/festivi";
import { CompilaZucchettiClient } from "./CompilaZucchettiClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compila lo Zucchetti GLS — FleetDSP" };

export default async function CompilaZucchettiPage() {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  const anno = Number(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }).slice(0, 4));
  // festivi nazionali e patrono di GLS (i semifestivi del 24 e del 31 dicembre non sono festivi), dell'anno prima, di questo e del prossimo
  const festivi = [...new Set([anno - 1, anno, anno + 1].flatMap(festiviAnno).filter((f) => (f.station === "TUTTE" || f.station === "GLS") && !/semifestiv/i.test(f.descrizione)).map((f) => f.data))].sort();
  return (
    <div>
      <PageHeader
        eyebrow="Persone · Presenze · GLS Castel Maggiore"
        title="Compila lo Zucchetti di GLS"
        subtitle="Lo Zucchetti del mese nuovo arriva vuoto. Il sito legge gli orari del mese prima e li riporta sulle date nuove, giorno della settimana per giorno della settimana. Se una persona è nuova o il suo orario non è chiaro, si ferma e te lo chiede."
      />
      <p className="mb-4 text-sm"><Link href="/presenze/gls" className="font-semibold text-brand underline">← Torna alla Verifica GLS</Link></p>
      <CompilaZucchettiClient festivi={festivi} />
    </div>
  );
}
