import Link from "next/link";
import { Guida } from "@/components/Guida";
import { notFound } from "next/navigation";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Aiuto } from "@/components/Aiuto";
import { GIORNI_CONDIVISI } from "@/domain/archivio/condivisi";
import { possibiliDoppioni } from "@/domain/fatture/doppioni";
import { codiciDs } from "@/domain/fatture/fatturato";
import { stationUtente, utenteCon } from "../../dati";
import { nomeClasse } from "../../classi";
import { EliminaRiga } from "../EliminaRiga";
import { quante, sommaDi } from "@/domain/righeTotale";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fattura Amazon — FleetDSP" };

const eur = (x: unknown) => Number(x).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const gg = (d: Date | null) => (d ? d.toLocaleDateString("it-IT", { timeZone: "UTC" }) : "—");

export default async function FatturaPage({ params }: { params: Promise<{ numero: string }> }) {
  const user = await utenteCon("fatture.registro");
  const numero = decodeURIComponent((await params).numero);
  const f = await db.amazonInvoice.findUnique({ where: { numero }, include: { righe: { orderBy: [{ data: "asc" }, { descrizione: "asc" }] } } });
  const solo = await stationUtente(user);
  if (!f || (solo && !codiciDs(solo).includes(f.ds))) notFound();
  const doppie = possibiliDoppioni(f.righe.map((r) => ({ id: r.id, data: r.data.toISOString(), quantita: r.quantita, avere: Number(r.avere), descrizione: r.descrizione })));
  const inDoppia = new Map(doppie.flatMap((g, i) => g.map((r) => [r.id, i + 1] as const)));
  const puo = can(user, "fatture.annulla");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/fatture-amazon/registro" title={f.numero} backHref="/fatture-amazon/registro" backLabel="Registro delle fatture"
        subtitle={`${f.tipo} ${f.ds} del ${gg(f.dataFattura)}, dal ${gg(f.periodoDa)} al ${gg(f.periodoA)}. Imponibile ${eur(f.sommaAvere)} €.`} />
      {doppie.length > 0 && (
        <div className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">
          <b>{doppie.length === 1 ? "Un gruppo" : `${doppie.length} gruppi`} di righe forse doppie</b>, segnate con ⚠: stesso giorno, quantità e importo.
          {puo ? " Se una è davvero un doppione, eliminala: i totali si rifanno da soli." : " Chiedi all'ufficio di guardarle."} <Aiuto k="fatture.elimina-riga" />
          {f.fonte === "AGGREGATO" && <span className="block pt-1">Questa fattura viene dal tuo file fatt_2026: togli la riga doppia anche lì.</span>}
        </div>
      )}
      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Righe della fattura<Guida cosa={"Tutte le righe della fattura: una per servizio e giorno."} da={f.fonte === "PDF" ? `il PDF${f.pdfNome ? ` ${f.pdfNome}` : ""}. Il file resta nell'archivio per ${GIORNI_CONDIVISI} giorni, le righe sempre.` : "il tuo file fatt_2026 (storico)"} come={"Data = giorno del servizio, non della fattura. Settimana = quella di Amazon, da domenica a sabato. Imponibile = senza IVA: è quello che entra nel fatturato."} perche={"Per controllare una fattura riga per riga."} fonte={{ href: "/fatture-amazon/registro", nome: "Registro delle fatture" }} /></h2>
        <table className="table-base text-sm">
          <thead><tr><th></th><th>Data</th><th>Settimana</th><th>Descrizione</th><th className="text-right">Quantità</th><th className="text-right">Imponibile €</th><th className="text-right">Totale €</th><th>Tipo</th>{puo && <th></th>}</tr></thead>
          <tbody>
            {f.righe.map((r) => {
              const g = inDoppia.get(r.id);
              return (
                <tr key={r.id} className={g ? "bg-warn-soft" : ""}>
                  <td className="whitespace-nowrap text-warn">{g ? `⚠ ${g}` : ""}</td>
                  <td>{gg(r.data)}</td><td>{r.week}</td><td>{r.descrizione}</td><td className="text-right">{r.quantita}</td>
                  <td className="text-right font-mono">{eur(r.avere)}</td><td className="text-right font-mono">{eur(r.totale)}</td><td className="text-xs">{nomeClasse(r.classe)}</td>
                  {puo && <td>{<EliminaRiga id={r.id} descrizione={r.descrizione} importo={eur(r.avere)} />}</td>}
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td></td><td>{quante(f.righe.length, "riga", "righe")}</td><td></td><td className="text-right font-mono">{eur(sommaDi(f.righe, (r) => Number(r.avere)))}</td><td className="text-right font-mono">{eur(sommaDi(f.righe, (r) => Number(r.totale)))}</td><td></td>{puo && <td></td>}</tr></tfoot>
        </table>
      </section>
    </div>
  );
}
