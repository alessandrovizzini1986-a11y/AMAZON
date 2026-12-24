import { can } from "@/lib/rbac";
import { meseScelto } from "@/lib/meseServer";
import { PageHeader } from "@/components/ui";
import { aggregaAdit, tariffeDaAdit, type VoceAdit } from "@/domain/costi/adit";
import { versioneParametri } from "@/domain/costi/parametri";
import { aditMese, etaMesi, festivi, leggiStimaSalvata, mesePrec, oggiIso, parametri, stimaSalvata, tariffe, ultimaVersioneMog, ultimoAdit, utenteCosti, versioniCDL, zucchettiControllato } from "../dati";
import { FineMeseClient } from "./FineMeseClient";
import Link from "next/link";
import { puoAprire } from "@/components/navModel";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { colonnaSalvata, fraseSalvata, senzaStation } from "../sintesi";

import { MARCA_SIC_MESE } from "@/domain/costi/sic";
import { tariffeQueryStd } from "@/lib/personale/std";
import { adeguaTariffe } from "@/domain/personale/std";

const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const dynamic = "force-dynamic";
export const metadata = { title: "Costi a fine mese — FleetDSP" };

export default async function FineMesePage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await utenteCosti("costi.view");
  const q = (await searchParams).mese;
  const mese = await meseScelto(q, mesePrec(oggiIso().slice(0, 7)));
  const anno = Number(mese.slice(0, 4));
  // tutte le letture che non dipendono l'una dall'altra partono insieme. Anagrafica CDL, contratti MOG, dati del foglio F.O.
  // e fatturato stimato servono solo dopo «Calcola costi»: li legge il browser al clic (./actions.ts), non questa pagina
  const [tar, par, fest, versioni, zuc, meseTariffe, meseCtrl, prec, versioneMog, tQuery, sp] = await Promise.all([
    tariffe(), parametri(), festivi(anno), versioniCDL(), zucchettiControllato(mese), ultimoAdit(mesePrec(mese)), ultimoAdit(mese), stimaSalvata(mesePrec(mese), "STD"), ultimaVersioneMog(),
    tariffeQueryStd(mese),
    // istituti del mese prima già calcolati: la stima SIC del mese prima salvata con la regola vecchia è fatta sui suoi tracking
    // (serve quando quei tracking non sono più nell'archivio)
    stimaSalvata(mesePrec(mese), "SIC"),
  ]);
  const sicMesePrima = sp && !sp.versioneParametri?.includes(MARCA_SIC_MESE)
    ? { mese: mesePrec(mese), il: sp.creataIl, perStation: sp.righe.reduce<Record<string, Record<string, { importo: number; quantita: number | null }>>>((a, r) => { (a[r.station] ??= {})[r.voce] = { importo: r.importo, quantita: r.quantita }; return a; }, {}) }
    : null;
  const fineMese = `${mese}-${String(new Date(Date.UTC(anno, Number(mese.slice(5)), 0)).getUTCDate()).padStart(2, "0")}`;
  // undefined = lettura non riuscita: non è «non salvata», e la pagina non deve invitare a rifarla
  const [aditT, aditC, salvStd, salvSic] = await Promise.all([meseTariffe ? aditMese(meseTariffe) : [], meseCtrl ? aditMese(meseCtrl) : [], leggiStimaSalvata(mese, "STD").catch(() => undefined), leggiStimaSalvata(mese, "SIC").catch(() => undefined)]);
  // stima già salvata del mese (la stessa che usano Costo del personale, Consuntivo, Cruscotto e Conto economico), per station
  const totSalv = (s: typeof salvStd) => new Map((s?.righe ?? []).filter((r) => r.voce === "TOTALE" && r.station !== "TOTALE").map((r) => [r.station, r.importo]));
  const salvSicNuova = !!salvSic?.versioneParametri?.includes(MARCA_SIC_MESE);
  const tStdSalv = totSalv(salvStd), tSicSalv = totSalv(salvSic);
  const stationSalv = [...new Set([...tStdSalv.keys(), ...tSicSalv.keys()])].sort();
  const colStd = salvStd === undefined ? undefined : colonnaSalvata(tStdSalv), colSic = salvSic === undefined ? undefined : colonnaSalvata(tSicSalv);
  const nonLetta = salvStd === undefined || salvSic === undefined;
  const tAdit = aditT.length ? tariffeDaAdit(aditT.map((r) => ({ ...r, voce: r.voce as VoceAdit }))) : null;
  // se il file dell'agenzia è più recente dell'ADIT e il prezzo dell'ora è cambiato oltre l'1%, la stima segue il file
  const adeg = tAdit && tQuery && meseTariffe && tQuery.versione.slice(0, 7) > meseTariffe ? adeguaTariffe(tAdit, tQuery.costoComune) : null;
  const tStd = adeg?.fattore ? adeg.tariffe : tAdit;
  const adeguamento = adeg?.fattore && tAdit && tQuery ? { fattore: adeg.fattore, versione: tQuery.versione, costoFile: tQuery.costoComune!, standardAdit: tAdit.STANDARD } : null;
  const ctrl = aggregaAdit(aditC.map((r) => ({ ...r, voce: r.voce as VoceAdit })));
  const anag = versioni[0] ?? null;
  const aditDwh = Object.entries(aggregaAdit(aditT.map((r) => ({ ...r, voce: r.voce as VoceAdit })))).flatMap(([station, v]) => Object.entries(v).map(([voce, x]) => ({ station, voce, quantita: x!.quantita, costo: x!.costo, teste: x!.teste })));
  const oreLavoroPrec = prec ? Object.fromEntries([...new Set(prec.righe.map((r) => r.station))].map((s) => [s, prec.righe.filter((r) => r.station === s && r.voce === "ORE_LAVORO").reduce((a, r) => a + (r.quantita ?? 0), 0)])) : null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi/fine-mese" title="Costi a fine mese"
        subtitle="Il giorno di chiusura: controlla il semaforo, premi Calcola costi, leggi i controlli rossi, salva la stima. I tracking si leggono qui nel browser da quelli caricati in Presenze Amazon." />
      <section className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Stima salvata di {mese.split("-").reverse().join("/")}<Guida cosa={"Il costo del personale del mese già salvato, per station. La colonna STD è la «Stima STD» della riga di questo mese nella tabella «Mese per mese» di Costo del personale Amazon. La colonna SIC è la busta pagata il 27 di questo mese: in quella tabella sta nella riga del mese prima, dove si confronta con quella paga (con le stime salvate prima della regola nuova, che valgono per la busta del mese dopo, sta nella riga di questo mese)."} da={"le stime salvate in Costo del personale Amazon → Fine mese con «Salva stima»"} come={"Totale per station dell'ultima stima salvata del mese. STD = competenza del mese; SIC = busta pagata il 27 del mese (con le stime salvate prima della regola nuova: busta del mese dopo). La riga Totale somma le station di ogni colonna; le due colonne non si sommano tra loro, perché sono due mesi di lavoro diversi."} perche={"Per vedere il dettaglio del numero della tabella «Mese per mese» di Costo del personale Amazon senza rifare il calcolo dai tracking."} /></h2>
        <p className="text-[17px] font-semibold leading-snug">{fraseSalvata(mese, colStd, colSic, salvSicNuova)}</p>
        {stationSalv.length === 0 ? !nonLetta && <p className="mt-1 text-sm text-ink-muted">{can(user, "costi.run") ? "Per farla premi «Calcola costi» qui sotto e poi salva le due stime." : "La fa chi chiude i costi del mese."}</p> : <>
          <p className="my-2 text-xs text-ink-muted">{salvStd ? `STD salvata il ${new Date(salvStd.creataIl).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}` : salvStd === undefined ? "STD: non riesco a leggere la stima" : "STD non salvata"} · {salvSic ? `SIC salvata il ${new Date(salvSic.creataIl).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}${salvSicNuova ? "" : " (regola vecchia: busta del mese dopo)"}` : salvSic === undefined ? "SIC: non riesco a leggere la stima" : "SIC non salvata"}. Il dettaglio per voce è nel <Link className="underline" href={`/costi/consuntivo?mese=${mese}`}>Consuntivo</Link> quando arrivano ADIT e paga.</p>
          <Esplodi dentro titolo="Station per station" riassunto={`${stationSalv.length} station, con il totale di ogni colonna`}>
            <table className="table-base text-sm">
              <thead><tr><th>Station</th><th className="text-right">STD €</th><th className="text-right">SIC €</th></tr></thead>
              <tbody>{stationSalv.map((st) => <tr key={st}><td>{st}</td><td className="text-right font-mono">{tStdSalv.has(st) ? eur(tStdSalv.get(st)!) : "—"}</td><td className="text-right font-mono">{tSicSalv.has(st) ? eur(tSicSalv.get(st)!) : "—"}</td></tr>)}</tbody>
              <tfoot><tr className="font-semibold"><td>Totale</td>{[colStd, colSic].map((c, i) => <td key={i} className="text-right font-mono">{c ? eur(c.totale) : "—"}{c && c.mancano.length > 0 && <> <span className="block text-xs font-normal text-warn">{senzaStation(c.mancano)}</span></>}</td>)}</tr></tfoot>
            </table>
          </Esplodi>
        </>}
      </section>
      <FineMeseClient
        mese={mese} fineMese={fineMese} canRun={can(user, "costi.run")}
        puoArchivio={can(user, "presenze.run") && puoAprire(user, "/presenze/archivio")} puoTelepass={can(user, "telepass.run") && puoAprire(user, "/carburante-telepass/telepass")}
        tariffe={tar} parametri={par.map((p) => ({ voce: p.chiave, validaDal: p.validaDal, valore: p.valore }))} versioneParametri={versioneParametri(par, fineMese)}
        festivi={fest} tariffeStd={tStd} meseTariffe={meseTariffe} aditCtrl={ctrl} meseCtrl={meseCtrl}
        anagrafica={anag ? { mese: anag.mese, eta: etaMesi(anag.mese, fineMese) } : null} zucchetti={zuc} oreLavoroPrec={oreLavoroPrec} aditDwh={aditDwh} utente={user.name} versioneMog={versioneMog} tariffeAgenzia={tQuery} sicMesePrima={sicMesePrima} adeguamento={adeguamento}
      />
    </div>
  );
}
