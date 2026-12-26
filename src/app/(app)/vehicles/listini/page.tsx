import Link from "next/link";
import { SchedePagina } from "@/components/SchedePagina";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { schedeSezione } from "@/components/navModel";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { LISTINI, migliorPerClasse, type Classe } from "@/content/listiniNoleggio";

export const dynamic = "force-dynamic";

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: "always" });
const it = (s: string) => s.split("-").reverse().join("/");
const CLASSI: Classe[] = ["SMALL", "MEDIUM", "LARGE", "XL", "MOTRICE"];

export default async function ListiniPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const user = await requireUser();
  if (!can(user, "vehicle.manage")) redirect("/vehicles");
  const { f } = await searchParams;
  const oggi = new Date().toISOString().slice(0, 10);
  const best = migliorPerClasse(oggi);
  const listini = f ? LISTINI.filter((l) => l.id === f) : LISTINI;
  // canone medio attuale per società: mezzi attivi, in officina e a uso ufficio con canone (sostitutivi e dismessi esclusi)
  const medie = await db.vehicle.groupBy({ by: ["leasingCompany", "tipoContratto"], where: { stato: { in: ["ATTIVO", "IN_OFFICINA", "UFFICIO"] }, canoneMese: { gt: 0 } }, _avg: { canoneMese: true }, _count: { _all: true } });
  const chip = (on: boolean) => `inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand"}`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/vehicles/listini" title="Listini noleggiatori" subtitle="Quanto costa al mese ogni furgone, IVA esclusa: per confrontare un preventivo o una fattura." action={schedeSezione(user.role, user.nascosti ?? [], "mezzi").some((v) => v.href === "/vehicles") ? undefined : <Link href="/vehicles" className="btn-secondary">← Elenco dei furgoni</Link>} />
      <SchedePagina schede={[{ id: "confronto", label: "Prezzo più basso e canone medio" }, { id: "listini", label: "Listini per noleggiatore" }]} />
      <section data-scheda="confronto" className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Il prezzo più basso per grandezza<Guida cosa="Per ogni grandezza di furgone, il listino più economico tra quelli validi oggi." da="I listini dei noleggiatori scritti nel sito (scheda «Listini per noleggiatore»): ognuno dice il documento da cui viene." come="Si prende il prezzo al mese più basso, per 30 giorni. Fuori i listini scaduti e quelli da usare solo a Natale." perche="Per sapere se un preventivo o una fattura sono cari." fonte={{ href: "/vehicles/listini?sezione=listini", nome: "Listini per noleggiatore" }} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Solo listini validi oggi, senza quelli da usare solo a Natale (Nolo Experience).</p>
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr><th>Grandezza</th><th>Noleggiatore</th><th>Gruppo</th><th>Modello</th><th className="text-right">€/mese</th></tr></thead>
          <tbody>{CLASSI.filter((c) => best[c]).map((c) => <tr key={c}><td className="font-semibold">{c}</td><td>{best[c]!.fornitore}</td><td className="font-mono">{best[c]!.gruppo}</td><td>{best[c]!.modello}</td><td className="text-right font-mono">{eur(best[c]!.eurMese)}</td></tr>)}</tbody>
        </table></div>
      </section>
      <div data-scheda="listini" className="flex flex-wrap gap-2">
        <Link href="/vehicles/listini?sezione=listini" className={chip(!f)}>Tutti</Link>
        {LISTINI.map((l) => <Link key={l.id} href={`/vehicles/listini?f=${l.id}&sezione=listini`} className={chip(f === l.id)}>{l.fornitore}{l.id === "amicoblu-elettrico" ? " elettrico" : ""}</Link>)}
      </div>
      {listini.map((l) => {
        const scaduto = !!l.validoAl && l.validoAl < oggi;
        return (
          <details key={l.id} data-scheda="listini" open={!!f} className="card p-4 md:p-5">
            <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[19px] font-semibold"><span aria-hidden className="mr-1 text-brand">▸</span>{l.fornitore}: {l.titolo}</h2>
              <span className={scaduto ? "badge-danger" : "badge-ok"}>{scaduto ? `scaduto il ${it(l.validoAl!)}` : l.validoAl ? `valido fino al ${it(l.validoAl)}` : `del ${it(l.data)}`}</span>
            </summary>
            <p className="mt-1 text-sm">{l.uso}</p>
            {l.condizioni.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs text-ink-muted">{l.condizioni.map((c) => <li key={c}>{c}</li>)}</ul>}
            <div className="mt-3 overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Gruppo</th><th>Modello</th><th>Classe</th><th className="text-right">€/mese</th><th className="text-right">€/km extra</th><th className="text-right">Franchigia danni</th><th className="text-right">Franchigia furto</th><th>Note</th></tr></thead>
              <tbody>{l.voci.map((v) => { const top = best[v.classe]?.eurMese === v.eurMese && best[v.classe]?.fornitore === l.fornitore; return (
                <tr key={v.gruppo + v.modello} className={top ? "bg-ok-soft" : ""}><td className="font-mono">{v.gruppo}</td><td>{v.modello}</td><td>{v.classe}</td><td className="text-right font-mono">{eur(v.eurMese)}</td><td className="text-right font-mono">{v.kmExtra?.toLocaleString("it-IT", { useGrouping: "always" }) ?? ""}</td><td className="text-right font-mono">{v.franchigiaDanni ? eur(v.franchigiaDanni) : ""}</td><td className="text-right font-mono">{v.franchigiaFurto ? eur(v.franchigiaFurto) : ""}</td><td className="text-xs">{[v.kmInclusi, v.note].filter(Boolean).join(" · ")}</td></tr>); })}</tbody>
            </table></div>
            <p className="mt-2 text-xs text-ink-muted">Da: {l.fonte}</p>
          </details>
        );
      })}
      <section data-scheda="confronto" className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Quanto paghiamo in media oggi<Guida cosa="Il canone medio al mese dei nostri furgoni, per noleggiatore e tipo di contratto." da="L'elenco dei furgoni: il canone viene dalle fatture dei noleggiatori o dalla Lista Targhe." come="Media dei furgoni con un canone, senza sostitutivi e dismessi. Il numero dei furgoni apre l'elenco di quel noleggiatore, dove ci sono anche quelli senza canone." perche="Per confrontare quanto paghiamo oggi con i listini." fonte={{ href: "/vehicles", nome: "Elenco dei furgoni" }} /></h2>
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr><th>Noleggiatore</th><th>Contratto</th><th className="text-right">Furgoni</th><th className="text-right">Canone medio €/mese</th></tr></thead>
          <tbody>{medie.sort((a, b) => b._count._all - a._count._all).map((m) => <tr key={`${m.leasingCompany}|${m.tipoContratto}`}><td>{m.leasingCompany ?? "—"}</td><td>{m.tipoContratto ?? "—"}</td><td className="text-right font-mono">{m.leasingCompany ? <Link className="text-brand hover:underline" href={`/vehicles?noleggio=${encodeURIComponent(m.leasingCompany)}#elenco`}>{m._count._all}</Link> : m._count._all}</td><td className="text-right font-mono">{eur(Math.round(Number(m._avg.canoneMese ?? 0)))}</td></tr>)}</tbody>
        </table></div>
      </section>
    </div>
  );
}
