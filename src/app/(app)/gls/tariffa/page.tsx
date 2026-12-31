import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Esplodi } from "@/components/Esplodi";
import { SchedePagina } from "@/components/SchedePagina";
import { renderMarkdown } from "@/lib/vademecum";
import { VademecumContent } from "@/app/(app)/vademecum/VademecumContent";
import { datiTariffa, offertaInUso, propostaInUso, proveTariffa } from "@/lib/gls/tariffa";
import { datiControlloGls, targheSenzaTipo, totaliPerMezzo } from "@/lib/gls/controllo";
import { festiviGls, fileGlsDal } from "@/lib/gls/file";
import { chiaveWeek, giorniCheNonTornano, giornoDellaSettimana, perMezzo } from "@/domain/gls/controllo";
import { periodoDelMese } from "@/domain/gls/proposta";
import { contoMese, faseDelMese, giorniDaFare, ritmoMese } from "@/domain/gls/offerta";
import { isMese, meseSpostato } from "@/lib/mesi";
import { CATEGORIE, numeriDa, numeriScritti, pesoScritto } from "@/domain/gls/tariffa";
import { MostraNota, ScriviNota, TogliFile } from "./Comandi";
import { ComeVa, type Periodo } from "./ComeVa";
import { OffertaVista } from "./OffertaVista";
import { Passi } from "./Passi";
import { frasePrezzo } from "./proposta/sintesi";
import { daFareQui, inFrase, passiFile } from "./sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const quando = (d: Date) => d.toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const SCHEDE = [{ id: "come-va", label: "Come va" }, { id: "offerta", label: "L'offerta spiegata" }, { id: "carica", label: "Carica i file" }, { id: "archivio", label: "File e appunti" }];

/** La tariffa GLS del 2027: come va adesso contro l'offerta, l'offerta spiegata, i file da caricare, l'archivio (docs/gls/PROMPT_tariffa.md). Solo il titolare. */
export default async function TariffaPage({ searchParams }: { searchParams: Promise<{ mese?: string; periodo?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams, oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const [d, uso, c, file, daGuardare, prove, finale] = await Promise.all([datiTariffa(), offertaInUso(), datiControlloGls(oggi), fileGlsDal(`${meseSpostato(oggi.slice(0, 7), -1)}-01`, oggi), db.glsFile.count({ where: { stato: "DA_VERIFICARE" } }), proveTariffa(), propostaInUso()]);
  const mese = isMese(sp.mese) ? sp.mese : (c.finoAl.mandato ?? oggi).slice(0, 7), periodo: Periodo = sp.periodo === "giorno" || sp.periodo === "settimana" ? sp.periodo : "mese";
  const conMandato = c.righe.filter((g) => g.volumi && g.haMandato), delMese = conMandato.filter((g) => g.data.startsWith(mese));
  // l'ultimo giorno in cui siamo usciti davvero: un mandato a zero (la vigilia) non è una giornata da guardare
  const ultimo = delMese.filter((g) => g.operativo).at(-1);
  const righe = periodo === "mese" || !ultimo ? delMese : conMandato.filter((g) => (periodo === "giorno" ? g.data === ultimo.data : chiaveWeek(g.data) === chiaveWeek(ultimo.data) && g.data <= ultimo.data));
  const dal = righe[0] && righe[0].data < `${mese}-01` ? righe[0].data : `${mese}-01`, al = `${mese}-31`;
  const [mezzi, targhe] = await Promise.all([totaliPerMezzo(dal, al), targheSenzaTipo(`${meseSpostato(oggi.slice(0, 7), -1)}-01`, oggi)]);
  const gruppi = perMezzo(mezzi), offerta = uso?.offerta ?? null, fase = faseDelMese(mese);
  const chiusi = new Set([...festiviGls(Number(mese.slice(0, 4))), ...c.righe.filter((g) => g.fcast === 0).map((g) => g.data), ...file.giorni.filter((g) => g.nonCe.includes("MANDATO")).map((g) => g.giorno)]);
  // un mese passato, con i mandati arrivati oltre la sua fine, è completo: i giorni senza mandato sono giorni in cui GLS era ferma
  const passato = mese < meseSpostato(oggi.slice(0, 7), -1) && !!c.finoAl.mandato && c.finoAl.mandato > al;
  const mancano = passato ? [] : giorniDaFare(mese, new Set(delMese.map((g) => g.data)), chiusi);
  const previsto = new Map(c.righe.map((g) => [g.data, g.fcast]));
  const ritmo = ritmoMese(delMese.map((g) => ({ data: g.data, affidate: g.volumi!.affidate, feriale: giornoDellaSettimana(g.data) < 5 })), mancano.map((d) => previsto.get(d) ?? null));
  const conto = offerta && ritmo.stima !== null ? contoMese(offerta, fase, ritmo.stima) : null;
  const passi = passiFile({ giorni: file.giorni, oggi, forecastFinoAl: c.finoAl.forecast, targhe: targhe.length, offerta: uso, nonLetta: uso?.nonLetta ?? null, al: { MANDATO: c.finoAl.mandato, LOG_GIORNALIERO: c.finoAl.log, REPORT_GIORNALIERO: c.finoAl.report } });
  const daFare = daFareQui(passi), note = d.note, quanti = d.gruppi.reduce((s, g) => s + g.file.length, 0);
  const gruppiFile = d.gruppi.filter((g) => g.file.length);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/tariffa" title="Tariffa GLS" subtitle="Come va GLS adesso, contro la tariffa del 2027 che stiamo chiedendo." />
      <p className={`rounded-control px-4 py-3 text-sm ${daFare.length ? "bg-warn-soft" : "bg-ok-soft"}`}>{daFare.length ? <>Da fare: <b>{inFrase(daFare[0].titolo)}</b>. {daFare[0].stato}.{daFare.length > 1 ? ` Poi ${daFare.length === 2 ? "un'altra cosa" : `altre ${daFare.length - 1} cose`}.` : ""} <a className="font-semibold underline" href="#carica">Apri i passi</a></> : "✓ I file ci sono tutti: i numeri arrivano fino a ieri."}</p>
      {finale && <a href="/gls/tariffa/proposta" className="card flex flex-wrap items-center gap-x-4 gap-y-2 border-brand p-4 hover:shadow-lift"><span className="min-w-0 flex-1 basis-60"><b className="block text-[17px]">La proposta finale</b><span className="text-sm text-ink-muted">{frasePrezzo(finale.proposta)}</span></span><span className="font-semibold text-brand">Aprila →</span></a>}
      <SchedePagina schede={finale ? SCHEDE.map((s) => (s.id === "offerta" ? { ...s, label: "L'offerta di prima" } : s)) : SCHEDE} />
      <div data-scheda="come-va"><ComeVa mese={mese} periodo={periodo} righe={righe} delMese={delMese} gruppi={gruppi} offerta={offerta} perRotta={finale ? finale.proposta.prezzo.partenza[periodoDelMese(mese)] : offerta?.volumi.perRotta[fase] ?? null} finale={!!finale} fase={fase} ritmo={ritmo} conto={conto} chiuso={!mancano.length && delMese.length > 0} nonTornano={giorniCheNonTornano(righe, gruppi)} /></div>
      <div data-scheda="offerta">{uso ? <OffertaVista x={uso} prove={prove} /> : <p id="offerta" className="card p-5">Non lo so ancora: manca l&apos;Excel dell&apos;offerta. <a className="font-semibold text-brand underline" href="#carica-offerta">Caricalo</a></p>}</div>
      <div data-scheda="carica"><Passi passi={passi} daGuardare={daGuardare} /></div>
      <div data-scheda="archivio" className="flex flex-col gap-5" id="archivio">
      <section className="flex flex-col gap-4" id="file">
        <h2 className="text-lg font-semibold">{quanti === 0 ? "I file: non ce n'è ancora nessuno" : quanti === 1 ? "Un file da scaricare" : `I ${quanti} file da scaricare`}</h2>
        {gruppiFile.map((g) => {
          const elenco = (
            <ul className="mt-3 divide-y divide-line">
              {g.file.map((f) => (
                <li key={f.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold [overflow-wrap:anywhere]">{f.nome}</p>
                    {f.nota && <p className="text-sm">{f.nota}</p>}
                    <p className="text-xs text-ink-muted">{quando(f.caricatoIl)} · {pesoScritto(f.dimensione)}</p>
                    {f.prima.length > 0 && (
                      <details className="mt-1 text-sm">
                        <summary className="cursor-pointer text-brand">{f.prima.length === 1 ? "Una versione di prima" : `${f.prima.length} versioni di prima`}</summary>
                        <ul className="mt-1 flex flex-col gap-1">{f.prima.map((v) => <li key={v.id}><a className="text-brand underline" href={`/api/gls/tariffa/${v.id}`} download>{quando(v.caricatoIl)}</a> <span className="text-ink-muted">· {pesoScritto(v.dimensione)}</span></li>)}</ul>
                      </details>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a className="btn-primary h-11" href={`/api/gls/tariffa/${f.id}`} download aria-label={`Scarica ${f.nome}`}>Scarica</a>
                    <TogliFile id={f.id} nome={f.nome} />
                  </div>
                </li>
              ))}
            </ul>
          );
          // in vista solo quello che si manda: il resto si apre, così i ragionamenti non finiscono in fondo a un elenco lungo
          return g.categoria === "CONSEGNA"
            ? <div key={g.categoria} className="card p-4 md:p-5"><h3 className="font-semibold">{CATEGORIE.CONSEGNA.nome}</h3><p className="text-sm text-ink-muted">{CATEGORIE.CONSEGNA.spiega}</p>{elenco}</div>
            : <Esplodi key={g.categoria} id={`file-${g.categoria.toLowerCase()}`} titolo={CATEGORIE[g.categoria].nome} riassunto={`${g.file.length === 1 ? "Un file" : `${g.file.length} file`}. ${CATEGORIE[g.categoria].spiega}`}>{elenco}</Esplodi>;
        })}
        <p className="text-sm">Per aggiungere un file: <a className="font-semibold text-brand underline" href="#carica-offerta">Offerta e documenti</a>.</p>
        {d.tolti.length > 0 && (
          <Esplodi id="tolti" titolo="File tolti dall'elenco" riassunto={`${d.tolti.length}: si possono ancora scaricare o rimettere`}>
            <ul className="flex flex-col gap-2 text-sm">{d.tolti.map((f) => <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1"><a className="text-brand underline [overflow-wrap:anywhere]" href={`/api/gls/tariffa/${f.id}`} download>{f.nome}</a><span className="text-ink-muted">{quando(f.caricatoIl)} · {pesoScritto(f.dimensione)}</span><TogliFile id={f.id} nome={f.nome} rimetti /></li>)}</ul>
          </Esplodi>
        )}
      </section>

      <section className="flex flex-col gap-3" id="ragionamenti">
        <h2 className="text-lg font-semibold">I ragionamenti: perché quei numeri</h2>
        {note.map((x) => (
          <Esplodi key={x.id} id={`nota-${x.id}`} titolo={x.titolo} riassunto={x.sintesi || undefined}>
            {numeriDa(x.numeri).length > 0 && <ul className="mb-3 list-disc pl-5 text-sm">{numeriDa(x.numeri).map((k) => <li key={k.nome}>{k.nome}: <b>{k.valore}</b>{k.sotto ? ` (${k.sotto})` : ""}</li>)}</ul>}
            <VademecumContent html={renderMarkdown(x.testo)} />
            <p className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-muted">Scritto il {quando(x.scrittaIl)} da {x.scrittaDa}. <ScriviNota nota={{ id: x.id, titolo: x.titolo, sintesi: x.sintesi, testo: x.testo, numeri: numeriScritti(numeriDa(x.numeri)) }} togliere /> <MostraNota id={x.id} condivisa={x.condivisa} /></p>
          </Esplodi>
        ))}
        <ScriviNota nota={null} />
      </section>
      </div>
    </div>
  );
}
