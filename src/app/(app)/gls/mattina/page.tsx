import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ScaricaExcel } from "@/components/panoramica/Grafici";
import { requireSuperAdmin } from "@/lib/auth";
import { meseScritto } from "@/lib/mesi";
import { oggiRoma } from "@/lib/portale-sync/server";
import { datiMattina, type GiornoInTesta } from "@/lib/gls/mattina";
import { CAUSE, INIZIO_MATTINA, conDeposito, giornoScritto, nomeCausa } from "@/domain/gls/mattina";
import { RegoleCitate } from "@/components/gls/RegoleCitate";
import { Mattina } from "./Mattina";
import { corta, maiuscola, num, pct } from "./sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Controllo di ogni mattina GLS — FleetDSP" };

const STATO: Record<GiornoInTesta["stato"], { segno: string; parola: string; classe: string }> = {
  chiusa: { segno: "✓", parola: "chiusa", classe: "border-ok bg-ok-soft text-ok" }, pronta: { segno: "!", parola: "da fare", classe: "border-warn bg-warn-soft text-warn" },
  file: { segno: "…", parola: "mancano file", classe: "border-line bg-surface text-ink-muted" }, prima: { segno: "·", parola: "da guardare", classe: "border-line bg-surface-raised text-ink-muted" },
};
/** Chi fa cosa e a che ora: i punti di blocco della procedura di sede, più quello che si guarda qui la mattina dopo. */
const ORARI: [string, string, string, string][] = [
  ["04:30", "Sede", "Pronti all'arrivo", "Spedizioni vecchie già in ribalta; quello che manca si segnala subito"],
  ["08:00", "Sede", "Merce smistata", "Tutta letta, anomalie aperte entro 10 minuti, giacenze contate"],
  ["08:30", "Sede", "Giri pronti", "Le vecchie in testa al carico; Express 12, Exchange e documenti dati agli autisti"],
  ["11:00", "Sede", "Magazzino vuoto", "Merce rimasta letta con il codice giusto; linea in ritardo oltre 45 minuti: codice 9010, PDX 17 e ticket"],
  ["12:00 e 13:00", "Sede", "Express 12 e ritiri", "Express 12 consegnati entro le 12; ritiri del giorno assegnati entro le 13"],
  ["20:00", "Sede", "Esiti chiusi", "Niente senza esito, giacenze aperte, chiesto il perché di ogni «non consegnata»"],
  ["23:45", "Sede", "Fine giornata", "Merce rimasta contata zona per zona"],
  ["La mattina dopo", "Chi carica i file", "Carica i file di ieri", "Mandato, consegne, ritiri, pannello, log e report"],
  ["Subito dopo", "Il titolare", "Questa pagina", "Resa, perché, cose da chiudere, e la giornata si chiude"],
];

export default async function MattinaGls({ searchParams }: { searchParams: Promise<{ giorno?: string }> }) {
  await requireSuperAdmin();
  const oggi = oggiRoma(), { giorno } = await searchParams, d = await datiMattina(oggi, /^\d{4}-\d{2}-\d{2}$/.test(giorno ?? "") ? giorno! : null);
  const testa = (
    <PageHeader pagina="/gls/mattina" title="Controllo di ogni mattina" subtitle="La resa del giorno, il perché, e cosa chiudere prima che diventi una penale."
      action={<Guida cosa="Cinque passi, sempre gli stessi, per una giornata di Castel Maggiore." da="Mandato, stampe di consegne e ritiri, log e report di GLS, caricati in Carica i file GLS." come="Consegnati = consegnati e lasciati al GLS Point ÷ affidati, come in «Com'è andata GLS». La resa del contratto conta anche la merce rimasta in deposito: è una stima. Le cose da chiudere sono le righe delle stampe rimaste senza esito, senza motivo, senza giacenza o ferme. La giornata si chiude solo quando non manca niente." perche="Un ritiro senza esito o una giacenza non aperta costano se nessuno li chiude. E GLS tiene conto di una causa esterna solo con il ticket." />} />
  );
  if (!d.giorno) return <div className="flex flex-col gap-4">{testa}<p className="card p-5 text-[15px]">Non c'è ancora nessun mandato di GLS. <Link href="/gls/file" className="font-semibold text-brand underline">Carica i file GLS</Link></p></div>;
  const dopo = d.testa.filter((x) => x.stato === "file" && x.data > d.giorno), mese = d.giorno.slice(0, 7), aperte = d.aperte.filter((x) => x !== d.giorno);
  const reg = d.registro, con = reg.filter((x) => x.affidate !== null), chiuse = reg.filter((x) => x.g?.chiusaIl).length, aff = con.reduce((a, x) => a + x.affidate!, 0), fatte = con.reduce((a, x) => a + x.consegnate!, 0), dep = conDeposito(con.map((x) => ({ affidate: x.affidate!, consegnate: x.consegnate!, deposito: x.deposito })));
  const perCausa = CAUSE.map((c) => ({ nome: c.nome, giorni: reg.filter((x) => x.g?.cause.includes(c.id)).length })).filter((c) => c.giorni).sort((a, b) => b.giorni - a.giorni);
  type Riga = (typeof reg)[number];
  const statoReg = (x: Riga) => (x.g?.chiusaIl ? "chiusa" : x.g?.foto?.riaperta ? "riaperta: stampa nuova" : x.g ? "cominciata" : x.stato === "file" ? "mancano file" : x.stato === "prima" ? "prima dell'inizio" : "da fare");
  const ticket = (x: Riga) => (x.g?.ticket ? x.g.ticket : x.g?.senzaTicket ? "non aperto" : "—"), resa = (x: Riga) => (x.affidate ? x.consegnate! / x.affidate : null), resaDep = (x: Riga) => (x.affidate !== null && x.deposito !== null ? conDeposito([{ affidate: x.affidate, consegnate: x.consegnate!, deposito: x.deposito }])?.resa ?? null : null);
  const note = (x: Riga) => [x.g?.nota, x.g?.risposta && `La sede: ${x.g.risposta}`, x.g?.azione && `Cosa facciamo: ${x.g.azione}`].filter((t): t is string => !!t);
  return (
    <div className="flex flex-col gap-4">
      {testa}
      <nav aria-label="Giorni" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {(d.testa.some((x) => x.data === d.giorno) ? d.testa : [{ data: d.giorno, stato: d.stato, mancano: [] }, ...d.testa]).toReversed().map((x) => {
          const s = STATO[x.stato], qui = x.data === d.giorno;
          return <Link key={x.data} href={`/gls/mattina?giorno=${x.data}`} scroll={false} aria-current={qui ? "date" : undefined} title={x.mancano.length ? `Mancano: ${x.mancano.join(", ")}` : undefined}
            className={`shrink-0 rounded-control border px-3 py-1.5 text-center text-[13px] leading-tight ${s.classe} ${qui ? "ring-2 ring-brand" : ""}`}><b className="block text-[14px] text-ink">{giornoScritto(x.data).slice(0, 3)} {corta(x.data)}</b><span aria-hidden>{s.segno} </span>{s.parola}</Link>;
        })}
      </nav>
      {dopo.length > 0 && <p className="rounded-control bg-warn-soft px-4 py-3 text-[14.5px] text-warn">{dopo.length === 1 ? `Di ${giornoScritto(dopo[0].data)} mancano dei file` : `Di ${dopo.length} giorni dopo mancano dei file, dal ${corta(dopo[0].data)} al ${corta(dopo.at(-1)!.data)}`}. <Link href={`/gls/file?mese=${dopo[0].data.slice(0, 7)}#manca`} className="font-semibold underline">Carica i file GLS</Link></p>}
      {aperte.length > 0 && <p className="text-[14.5px] text-ink-muted">Da chiudere anche: {aperte.slice(0, 5).map((x, i) => <span key={x}>{i > 0 && ", "}<Link href={`/gls/mattina?giorno=${x}`} className="font-semibold text-brand underline">{giornoScritto(x)}</Link></span>)}{aperte.length > 5 && ` e altre ${aperte.length - 5}`}.</p>}

      <Mattina key={d.giorno} recente={d.recente} s={d.situazione} g={d.g} righe={d.righe} risolte={d.risolte} quasi={d.quasi} fermeDel={d.fermeDel} nonCe={d.file.nonCe} nonPrevisti={d.file.nonPrevisti} fermo={d.fermo} mese={{ mese, nome: meseScritto(mese), affidate: d.mese.affidate, consegnate: d.mese.consegnate, conDeposito: d.mese.conDeposito, senzaMandato: d.mese.senzaMandato }} delGiorno={d.delGiorno} motivi={d.motivi} voci={d.voci} palmari={d.palmari} previsti={d.fcast} penali={d.penali} />

      <Esplodi id="registro" titolo={`Il registro di ${meseScritto(mese)}`} riassunto={perCausa.length ? `${chiuse} giornate chiuse su ${reg.length}. La causa più frequente: ${perCausa[0].nome.toLowerCase()}, ${perCausa[0].giorni === 1 ? "un giorno" : `${perCausa[0].giorni} giorni`}.` : `${chiuse} giornate chiuse su ${reg.length}. Nessuna causa scritta.`}>
        <p className="text-[14.5px] text-ink-muted">Giorno per giorno la resa, il perché e il ticket. Serve quando GLS chiede conto del mese.</p>
        {perCausa.length > 0 && <p className="mt-2 text-[14.5px]">Quanti giorni per causa: {perCausa.map((c) => `${c.nome.toLowerCase()} ${c.giorni}`).join(", ")}.</p>}
        {/* sul telefono una riga per giorno: la tabella a schede sarebbe lunga dieci schermate */}
        <ul className="mt-3 divide-y divide-line md:hidden">{[...reg].reverse().map((x) => <li key={x.data} className="py-2 text-[14px]"><div className="flex items-baseline justify-between gap-3"><Link href={`/gls/mattina?giorno=${x.data}`} className="font-semibold text-brand underline">{giornoScritto(x.data).slice(0, 3)} {corta(x.data)}</Link><b className="tabular-nums">{pct(resa(x))}</b></div>
          <p className="text-[13.5px] text-ink-muted">{x.g?.cause.length ? `${x.g.cause.map(nomeCausa).join(", ")} · ` : ""}{x.g?.ticket ? `ticket ${x.g.ticket} · ` : ""}{statoReg(x)}</p></li>)}
          <li className="flex items-baseline justify-between gap-3 py-2 text-[14px] font-semibold"><span>Totale del mese, {chiuse} chiuse</span><span className="tabular-nums">{pct(aff ? fatte / aff : null)}</span></li></ul>
        <div className="mt-3 hidden overflow-x-auto md:block"><table className="w-full text-[14px]" data-tabella-intera>
          <thead><tr><ThSpiegato cosa="Il giorno di lavoro. Toccandolo si apre il suo controllo." da="Mandato di GLS, o quello che qualcuno ha scritto qui.">Giorno</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi consegnati su pacchi affidati agli autisti." come="Consegnati e lasciati al GLS Point ÷ affidati." da="Mandato di GLS.">Consegnati</ThSpiegato><ThSpiegato className="text-right" cosa="La resa contando anche la merce rimasta in deposito: la stima più vicina a quella del contratto." come="Consegnati ÷ (affidati + rimasti in deposito). Il totale conta solo i giorni che hanno il report." da="Mandato e report giornaliero.">Con il deposito</ThSpiegato><ThSpiegato className="text-right" cosa="Pacchi affidati e non consegnati." da="Mandato di GLS.">Non consegnati</ThSpiegato><ThSpiegato cosa="Le cause scelte da chi ha fatto il controllo, con quello che ha scritto." da="Questa pagina.">Perché</ThSpiegato><ThSpiegato cosa="Il numero del ticket ServiceNow, se la causa è esterna." da="Questa pagina.">Ticket</ThSpiegato><ThSpiegato cosa="A che punto è il controllo di quel giorno, e chi l'ha chiuso." da="Il pulsante «Chiudi».">Controllo</ThSpiegato></tr></thead>
          <tbody>{[...reg].reverse().map((x) => <tr key={x.data}><td className="whitespace-nowrap"><Link href={`/gls/mattina?giorno=${x.data}`} className="font-semibold text-brand underline">{giornoScritto(x.data).slice(0, 3)} {corta(x.data)}</Link></td><td className="text-right tabular-nums">{pct(resa(x))}</td><td className="text-right tabular-nums">{pct(resaDep(x))}</td><td className="text-right tabular-nums">{x.affidate === null ? "—" : num(x.affidate - x.consegnate!)}</td><td>{x.g?.cause.length ? x.g.cause.map(nomeCausa).join(", ") : "—"}{note(x).map((t) => <span key={t} className="block text-[13px] text-ink-muted">{t}</span>)}</td><td>{ticket(x)}</td><td className="whitespace-nowrap">{statoReg(x)}{x.g?.chiusaDa && <span className="block text-[13px] text-ink-muted">{x.g.chiusaDa}</span>}</td></tr>)}</tbody>
          <tfoot><tr><td>Totale</td><td className="text-right tabular-nums">{pct(aff ? fatte / aff : null)}</td><td className="text-right tabular-nums">{pct(dep?.resa ?? null)}{dep && dep.giorni < dep.su && <span className="block text-xs font-normal" data-quota>{dep.giorni} giorni su {dep.su}</span>}</td><td className="text-right tabular-nums">{num(aff - fatte)}</td><td>{perCausa.length ? `${reg.filter((x) => x.g?.cause.length).length} giorni con una causa` : "—"}</td><td>{reg.filter((x) => x.g?.ticket).length} giorni con ticket</td><td>{chiuse} chiuse</td></tr></tfoot></table></div>
        <div className="mt-3"><ScaricaExcel file={`GLS_registro_${mese}`} colonne={["Giorno", "Affidati", "Consegnati", "Non consegnati", "Consegnati su affidati", "Rimasti in deposito", "Resa con il deposito", "Perché", "Cosa è successo", "Servizi con un orario non riusciti", "Cosa ha risposto la sede", "Cosa facciamo", "Ticket", "Controllo", "Chiusa da"]}
          righe={reg.map((x) => [`${corta(x.data)}/${x.data.slice(0, 4)}`, x.affidate, x.consegnate, x.affidate === null ? null : x.affidate - x.consegnate!, resa(x) === null ? null : resa(x)! * 100, x.deposito, resaDep(x) === null ? null : resaDep(x)! * 100, x.g?.cause.map(nomeCausa).join(", ") || null, x.g?.nota || null, x.g?.tempo ?? null, x.g?.risposta || null, x.g?.azione || null, x.g?.ticket || (x.g?.senzaTicket ? "non aperto" : null), statoReg(x), x.g?.chiusaDa ?? null])}
          totale={["Totale", aff, fatte, aff - fatte, aff ? (fatte / aff) * 100 : null, con.some((x) => x.deposito !== null) ? con.reduce((a, x) => a + (x.deposito ?? 0), 0) : null, dep ? dep.resa * 100 : null, null, null, reg.some((x) => x.g?.tempo != null) ? reg.reduce((a, x) => a + (x.g?.tempo ?? 0), 0) : null, null, null, null, `${chiuse} chiuse`, null]} formati={[null, "numero", "numero", "numero", "pct", "numero", "pct", null, null, "numero", null, null, null, null, null]} nota="Consegnati su affidati = mandato. Resa con il deposito = consegnati ÷ (affidati + rimasti in deposito), solo nei giorni con il report: è una stima di quella del contratto. Una cella vuota vuol dire che il dato manca." /></div>
      </Esplodi>

      <Esplodi id="processo" titolo="Il processo: chi fa cosa e a che ora" riassunto="Sette controlli in sede durante il giorno, poi questa pagina la mattina dopo.">
        <div className="overflow-x-auto"><table className="w-full text-[14px]" data-tabella-intera><thead><tr><th>Quando</th><th>Chi</th><th>Cosa si controlla</th><th>Cosa deve essere fatto</th></tr></thead><tbody>{ORARI.map(([a, b, c, e]) => <tr key={`${a}${c}`}><td className="whitespace-nowrap font-semibold">{a}</td><td>{b}</td><td>{c}</td><td>{e}</td></tr>)}</tbody></table></div>
        <ul className="mt-3 list-disc pl-5 text-[14.5px]">
          <li><b>Il lunedì</b>: guarda la resa della settimana passata in <Link href="/gls/controllo" className="text-brand underline">Com'è andata GLS</Link> e porta le cause in <Link href="/riunione" className="text-brand underline">Riunione</Link>.</li>
          <li><b>Il venerdì</b>: conta la merce rimasta in deposito e decidi se uscire il sabato. L'arretrato del lunedì è la penale più cara dopo la resa.</li>
          <li><b>Quando arriva il mandato con le penali</b>: quelle sbagliate si contestano entro 30 giorni in <Link href="/costi/gls/mandati" className="text-brand underline">Penali e mandati GLS</Link>.</li>
        </ul>
        <div className="mt-3"><RegoleCitate ids={["ticket", "backlog", "contestare"]} titolo="Le regole dietro: ticket, arretrato del lunedì, 30 giorni" /></div>
        <p className="mt-3 text-[14.5px]">Una cosa nei file non c'è: quali spedizioni sono Exchange, Express 12, «entro le 12» o con un documento da riportare. Per questo si chiedono alla sede ogni giorno.</p>
      </Esplodi>
      <p className="text-[13.5px] text-ink-muted">{maiuscola(giornoScritto(INIZIO_MATTINA))} è il primo giorno da chiudere: quelli prima si possono guardare, ma non risultano da fare.</p>
    </div>
  );
}
