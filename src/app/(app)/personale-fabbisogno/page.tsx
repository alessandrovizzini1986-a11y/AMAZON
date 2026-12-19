import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { BadgeDato } from "@/components/BadgeDato";
import { fabbisognoPersone, SETTIMANE_AVANTI } from "@/lib/personale/fabbisogno";
import { AssentiOggi } from "./AssentiOggi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Persone per le rotte — FleetDSP" };

const gm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const n1 = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 1 });
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT")} €`;
const mBreve = (m: string) => `${["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"][Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

/**
 * Persone per le rotte (prompt «sito intelligente», fase 3): quante persone serviranno nelle prossime settimane per le rotte
 * del forecast, contro chi è in forza e chi esce; i contratti STD da rinnovare; le leve con il costo. Nessun avviso automatico:
 * prima il titolare guarda il backtest.
 */
export default async function FabbisognoPage() {
  await requireSuperAdmin();
  const f = await fabbisognoPersone();
  const allarmi = f.ds.flatMap((d) => d.righe.filter((r) => r.allarme).map((r) => ({ ds: d.ds, ...r })));
  const ultimaSett = f.settimaneBase.at(-1)!;
  const daRinnovare = f.ds.reduce((a, d) => a + (d.righe.find((r) => r.settimana === ultimaSett)?.daRinnovare ?? 0), 0);
  const rinnoviMin = f.ds.reduce((a, d) => a + Math.max(0, ...d.righe.map((r) => r.rinnoviNecessari)), 0);
  const falsi = f.ds.reduce((a, d) => a + d.falsiAllarmi, 0), mesiBt = f.ds.reduce((a, d) => a + d.backtest.length, 0);
  const da = "forecast di Amazon (rotte previste), fatture Amazon (rotte fatte), file HR dell'organico, file dell'agenzia «Query STD-SL», buste paga (backtest)";
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Persone · Persone per le rotte" title="Persone per le rotte"
        subtitle={`Nelle prossime ${SETTIMANE_AVANTI} settimane, station per station: quante persone servono per le rotte previste, quante ce ne sono, quali contratti STD vanno rinnovati e, se mancano persone, cosa si può fare e quanto costa. È una stima: nessun avviso parte da solo finché non hai visto il backtest. La vedi solo tu.`} />
      <p className="-mt-4 text-sm"><BadgeDato info={{ stato: "stima", periodo: `settimane dal ${gm(f.settimaneBase[0])} al ${gm(f.settimaneBase.at(-1)!)}`, fonte: da, nota: "Persone per rotta di oggi × rotte previste dal forecast." }} /></p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <NumeroDettaglio etichetta="Mancano davvero" valore={allarmi.length} href="#tabella" tono={allarmi.length ? "danger" : "ok"} totaleRighe={allarmi.length}
          anteprima={allarmi.length ? allarmi.map((a) => [`${a.ds} dal ${gm(a.settimana)}`, `${Math.ceil(a.mancanoConRinnovi)} persone`]) : undefined}
          guida={{ cosa: "Settimane e station in cui mancano persone anche rinnovando tutti i contratti STD in scadenza.", da, come: "Necessari − (in forza − SIC che escono); si segnala solo oltre la soglia della station (il doppio dell'errore medio del backtest, almeno 3).", perche: "È la mancanza vera: servono nuove persone o spostamenti." }} />
        <NumeroDettaglio etichetta={`STD in scadenza entro il ${gm(ultimaSett)}`} valore={daRinnovare} href="#tabella" tono={daRinnovare ? "warn" : undefined}
          guida={{ cosa: "Contratti STD Amazon delle 7 DS che finiscono prima dell'ultima settimana guardata.", da: "il file dell'agenzia «Query STD-SL»", come: "Data reale di fine contratto prima della settimana." }} />
        <NumeroDettaglio etichetta="Rinnovi necessari (almeno)" valore={rinnoviMin} href="#tabella" tono={rinnoviMin ? "warn" : undefined}
          guida={{ cosa: "Quanti dei contratti in scadenza vanno rinnovati come minimo per coprire le rotte previste.", da, come: "Per ogni station il massimo, sulle settimane, di necessari − disponibili senza rinnovi (entro i contratti in scadenza)." }} />
        <NumeroDettaglio etichetta="Falsi allarmi nel backtest" valore={`${falsi} su ${mesiBt}`} href="#backtest"
          guida={{ cosa: "Mesi passati in cui l'allarme sarebbe scattato e invece le rotte sono state fatte con meno persone.", da: "buste paga (persone SIC e STD del mese) e fatture (rotte del mese)", come: "Persone per rotta del mese prima × rotte vere del mese, contro le persone vere; falso allarme = previsione oltre la soglia sopra il vero. La soglia viene dallo stesso backtest: è una prima taratura." }} />
      </div>

      <AssentiOggi />

      <section id="tabella" className="card scroll-mt-4 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Settimana per settimana<Guida cosa="Per ogni station e settimana: rotte previste, persone necessarie, persone disponibili se nessun contratto in scadenza viene rinnovato, e quanti rinnovi servono come minimo." da={da}
          come="Persone per rotta = in forza oggi (SIC + STD) ÷ rotte fatturate a settimana nelle ultime 4 settimane chiuse. Necessari = rotte previste × persone per rotta. Disponibili = in forza oggi − chi esce prima della settimana (SIC con data di cessazione, STD a fine contratto). Rinnovi necessari = necessari − disponibili, al massimo i contratti in scadenza. Rosso = mancano anche rinnovando tutti."
          perche="Per rinnovare in tempo i contratti giusti e accorgersi prima di una mancanza vera." /></h2>
        <div className="mt-2"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="La station; sotto le persone per rotta di oggi.">DS</ThSpiegato>
            {f.settimaneBase.map((w) => <ThSpiegato key={w} className="text-right" cosa={`Settimana Amazon dal ${gm(w)}.`} come="Sopra: necessari / disponibili senza rinnovi. Sotto: rinnovi necessari o persone mancanti.">dal {gm(w)}</ThSpiegato>)}
          </tr></thead>
          <tbody>{f.ds.map((d) => (
            <tr key={d.ds}>
              <td className="font-semibold">{d.ds}<span className="block text-[11px] font-normal text-ink-muted">{d.k === null ? "senza rotte fatturate" : `${n1(d.k * 100)} persone ogni 100 rotte/sett.`}</span></td>
              {f.settimaneBase.map((w) => {
                const r = d.righe.find((x) => x.settimana === w);
                if (!r) return <td key={w} className="text-right text-ink-faint">—</td>;
                return (
                  <td key={w} className={`text-right font-mono ${r.allarme ? "bg-danger-soft" : r.rinnoviNecessari ? "bg-warn-soft" : ""}`} title={`${r.rotte} rotte previste; ${r.escono} escono prima della settimana, di cui ${r.daRinnovare} STD a fine contratto`}>
                    {n1(r.necessari)} / {r.disponibili}
                    <span className="block text-[11px]">{r.allarme ? `mancano ${Math.ceil(r.mancanoConRinnovi)}` : r.rinnoviNecessari ? `rinnovi ≥ ${r.rinnoviNecessari} su ${r.daRinnovare}` : r.rotte === 0 ? "nessun forecast" : "coperta"}</span>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table></div>
        <p className="mt-2 text-xs text-ink-muted">Rosso = mancano persone anche rinnovando tutti i contratti in scadenza; giallo = servono rinnovi; «coperta» = bastano le persone di oggi. Passa sopra una cella per rotte previste e uscite.</p>
      </section>

      {allarmi.length > 0 && (
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Cosa si può fare dove mancano persone<Guida cosa="Per ogni mancanza vera le leve possibili con il costo al mese." da={da} come="Spostamenti: persone in più nella stessa settimana in altre station, oltre il loro margine d'errore (costo zero). Nuove somministrazioni: per il resto, al costo medio al mese di un STD attivo della station (costo orario × ore a settimana × 52 ÷ 12)." perche="Per scegliere prima che manchino le persone." /></h2>
          <ul className="mt-2 flex flex-col gap-2 text-sm">{allarmi.map((a) => (
            <li key={a.ds + a.settimana}><b>{a.ds}, dal {gm(a.settimana)}: mancano {Math.ceil(a.mancanoConRinnovi)} persone</b> ({a.rotte} rotte previste){a.leve.length ? ": " : "."}{a.leve.map((l) => `${l.leva} ${l.persone}${l.costoMese !== null ? ` (${eur(l.costoMese)} al mese)` : ""} — ${l.nota}`).join("; ")}</li>
          ))}</ul>
        </section>
      )}

      <section id="backtest" className="card scroll-mt-4 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Backtest: le persone previste contro quelle vere<Guida cosa="Per i mesi passati: con le persone per rotta del mese prima e le rotte vere del mese, quante persone avremmo detto che servivano, contro quante ce n'erano davvero." da="buste paga (persone SIC e STD con una busta nel mese, per station) e fatture Amazon (rotte del mese)" come="Errore = previste − vere. La soglia di allarme di una station è il doppio dell'errore medio assoluto, almeno 3 persone. Agosto sbaglia di più (ferie): la soglia lo tiene in conto." perche="Per sapere quanto fidarsi del conto prima di far partire gli avvisi." /></h2>
        <div className="mt-2"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="La station.">DS</ThSpiegato>
            {f.mesiBacktest.map((m) => <ThSpiegato key={m} className="text-right" cosa={`Errore in persone per ${mBreve(m)}.`} come="Previste − vere: + = avremmo detto che servivano più persone di quelle che c'erano.">{mBreve(m)}</ThSpiegato>)}
            <ThSpiegato className="text-right" cosa="Soglia di allarme della station." come="Il doppio dell'errore medio assoluto, almeno 3.">Soglia</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Mesi in cui l'allarme sarebbe scattato senza motivo.">Falsi allarmi</ThSpiegato>
          </tr></thead>
          <tbody>{f.ds.map((d) => (
            <tr key={d.ds}>
              <td>{d.ds}</td>
              {f.mesiBacktest.map((m) => { const b = d.backtest.find((x) => x.mese === m); return <td key={m} className="text-right font-mono" title={b ? `previste ${n1(b.previste)}, vere ${b.vere}` : ""}>{b ? `${b.errore > 0 ? "+" : ""}${n1(b.errore)}` : "—"}</td>; })}
              <td className="text-right font-mono">{d.soglia}</td>
              <td className="text-right font-mono">{d.falsiAllarmi} su {d.backtest.length}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <p className="mt-2 text-xs text-ink-muted">Persone in forza oggi e costo medio di un STD: {f.ds.map((d) => `${d.ds} ${d.inForza.sic} SIC + ${d.inForza.std} STD, ${d.rotteSettimana ?? "—"} rotte a settimana${d.costoStdMese !== null ? `, STD ${eur(d.costoStdMese)}/mese` : ""}`).join(" · ")}. Le persone su più station non sono contate in nessuna. <Link className="text-brand underline" href="/personale-buste?scheda=organico#std">Somministrati</Link></p>
      </section>
    </div>
  );
}
