import Link from "next/link";
import { can } from "@/lib/rbac";
import { meseScelto } from "@/lib/meseServer";
import { PageHeader } from "@/components/ui";
import { tariffeDaAdit, type VoceAdit } from "@/domain/costi/adit";
import { quotaCanone } from "@/domain/costi/fo";
import { rigaNoleggioGls, type CellaNoleggioGls } from "@/lib/costi/excelFOGls";
import { aditMese, datiFO, festivi, mesePrec, oggiIso, parametri, tariffe, ultimoAdit, utenteCosti } from "../dati";
import { GlsClient } from "./GlsClient";
import { fraseCostiGls } from "./sintesi";
import { puoAprire } from "@/components/navModel";
import { db } from "@/lib/db";
import { contoEconomico } from "@/lib/conto/dati";
import type { RigaPayroll } from "@/domain/costi/payroll";
import { apreFileGls } from "@/lib/gls/file";
import { ROTTA_GLS, pulsantiGls } from "../../schedeGls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costi GLS — FleetDSP" };

export default async function CostiGlsPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await utenteCosti("costi.view");
  const q = (await searchParams).mese;
  const mese = await meseScelto(q, mesePrec(oggiIso().slice(0, 7)));
  const anno = Number(mese.slice(0, 4));
  const [tar, par, fest, festPrima, fo, meseTariffe] = await Promise.all([tariffe(), parametri(), festivi(anno), festivi(anno - 1), datiFO(mese), ultimoAdit(mesePrec(mese))]);
  // payroll GLS già conservato nel sito per questo mese: la pagina lo usa senza ricaricare il file
  const paySalvato = await db.payrollGlsRiga.findMany({ where: { mesePaga: mese }, select: { matr: true, dipe: true, cod1: true, cod2: true, descrizione: true, conto: true, importo: true, componente: true, istituto: true } });
  const adit = meseTariffe ? await aditMese(meseTariffe) : [];
  // fattura open book GLS stimata del mese, la stessa del Conto economico: base delle percentuali «della fattura»
  const conto = await contoEconomico(mese, mese).then((c) => c[0] ?? null).catch(() => null);
  const fatturaOb = conto?.glsOpenBook ?? null;
  // il mese è già salvato? vale l'ultima versione, come nel Conto economico; undefined = lettura non riuscita
  const ultima = await db.stimaCosti.findFirst({ where: { mese, popolazione: "GLS" }, orderBy: { creataIl: "desc" }, select: { creataIl: true, creataDa: true, versioneAnagrafica: true } }).catch(() => undefined);
  // l'elettricità di GLS c'è solo nei mesi che hanno la contabilità di GLS
  const stato = fraseCostiGls({ mese, salvati: ultima && { il: ultima.creataIl.toISOString(), da: ultima.creataDa, nota: ultima.versioneAnagrafica }, contabilita: conto?.glsElettricita != null });
  const tStd = adit.length ? tariffeDaAdit(adit.map((r) => ({ ...r, voce: r.voce as VoceAdit }))) : null;
  // noleggi della flotta GLS per riga del foglio F.O. GLS (canone pro-rata, sostitutivi esclusi)
  const per = new Map<number, CellaNoleggioGls>();
  for (const m of fo.mezzi) {
    const qq = quotaCanone(m, mese, "GLS");
    if (!qq) continue;
    const riga = rigaNoleggioGls(m.leasingCompany);
    const c = per.get(riga) ?? { riga, importo: 0, mezzi: 0, societa: [] };
    c.importo += qq; c.mezzi++;
    if (m.leasingCompany && !c.societa.includes(m.leasingCompany)) c.societa.push(m.leasingCompany);
    per.set(riga, c);
  }
  const chiaveGls = (o: Record<string, number> | undefined) => (o ? Object.entries(o).filter(([k]) => k.toUpperCase().startsWith("GLS")).reduce((a, [, v]) => a + v, 0) : null);
  const fineMese = `${mese}-${String(new Date(Date.UTC(anno, Number(mese.slice(5)), 0)).getUTCDate()).padStart(2, "0")}`;
  // chi timbra si controlla nella Verifica GLS; chi non la può aprire tiene qui il controllo
  const puoVerifica = puoAprire(user, "/presenze/gls");
  // il payroll si carica in Consuntivo; chi non lo può aprire (la voce «Costo del personale» nascosta) lo trascina qui
  const puoConsuntivo = puoAprire(user, "/costi/consuntivo");
  const pulsanti = pulsantiGls(user, [{ href: "/costi/gls/mandati", nome: "Mandati GLS: rotte e volumi" }, { href: ROTTA_GLS, nome: "Quanto costa una rotta di GLS" }, { href: "/gls/pacco", nome: "Quanto costa un pacco di GLS" }]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi/gls" title="Costi GLS"
        subtitle={`Quanto costa il personale di GLS nel mese. Servono le presenze di Castel Maggiore del mese e del mese prima (se qualcuno le ha già caricate e puoi vederle, si aprono da sole) e il DB_CDL_base con il foglio SIC GLS BO. Il payroll del mese, se è già stato caricato${puoConsuntivo ? " in Consuntivo" : ""}, c'è già.`} />
      <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control px-4 py-3 text-[17px] font-semibold ${stato.salvati ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"}`}>
        <span className="min-w-0">{stato.frase}</span>
        {stato.salvati && puoAprire(user, "/conto-economico") && <Link href={`/conto-economico?mese=${mese}`} className="text-sm underline">Apri il Conto economico</Link>}
      </p>
      {pulsanti.length > 0 && <div className="flex flex-wrap gap-2 text-sm">{pulsanti.map((p) => <Link key={p.href} href={p.href} className="btn-secondary">{p.nome}</Link>)}</div>}
      <GlsClient
        mese={mese} fineMese={fineMese} canRun={can(user, "costi.run")} puoFile={await apreFileGls(user)} puoVerifica={puoVerifica} puoConsuntivo={puoConsuntivo}
        tariffe={tar} parametri={par.map((p) => ({ voce: p.chiave, validaDal: p.validaDal, valore: p.valore }))} festivi={[...festPrima, ...fest]}
        tariffeStd={tStd} meseTariffe={meseTariffe} fatturaOb={fatturaOb}
        payrollSalvato={paySalvato.length ? { righe: paySalvato.map((r) => ({ ...r, importo: Number(r.importo) })) as RigaPayroll[], dipendenti: new Set(paySalvato.map((r) => r.matr)).size } : null}
        fo={{ carburante: chiaveGls(fo.q8?.perStation), q8File: fo.q8?.file ?? null, autostrade: chiaveGls(fo.telepass?.perStation), telepassFile: fo.telepass?.file ?? null, noleggi: [...per.values()].map((c) => ({ ...c, importo: Math.round(c.importo * 100) / 100 })) }}
      />
    </div>
  );
}
