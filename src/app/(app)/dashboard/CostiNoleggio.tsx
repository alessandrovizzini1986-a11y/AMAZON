"use client";

import { useState } from "react";
import { SelettoreMese } from "@/components/SelettoreMese";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { fraseCosti, riassuntoConteggio, type Confronto, type RigaConfronto } from "@/domain/flotta/costiMese";

// useGrouping "always": in italiano i numeri di 4 cifre altrimenti restano senza punto (3831,00)
const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" } as Intl.NumberFormatOptions);
const delta = (d: number | null, base: number | null) => {
  if (d === null) return { testo: "—", cls: "text-ink-faint" };
  if (Math.abs(d) < 0.005) return { testo: "=", cls: "text-ink-muted" };
  const pct = base ? ` (${d > 0 ? "+" : "−"}${Math.abs((d / base) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })} %)` : "";
  return { testo: `${d > 0 ? "+" : "−"}${eur(Math.abs(d))}${pct}`, cls: d > 0 ? "text-danger" : "text-ok" };
};
const nomeMail = (c: string) => (c === "Avis" ? "AVIS MAGGIORE" : c.toUpperCase());

type Blocco = { titolo: string; etichetta: string; dati: Confronto };

/** Costo dei furgoni per noleggiatore, Amazon e GLS: è la tabella della mail "Stima costi". */
export function CostiNoleggio({ mese, nome, corrente, blocchi, fonte, precNome, annoNome, haStorico, base, aGiorni, precAGiorni, spostati, spostatiDaNota, nonUsate, dentro = false }: {
  mese: string; nome: string; corrente: boolean; blocchi: Blocco[]; fonte: "ADESSO" | "SITO" | "MAIL" | "NESSUNO"; precNome: string; annoNome: string; haStorico: boolean;
  /** la pagina in cui sta la tabella: il cambio di mese resta lì */
  base: string;
  /** il mese è contato in proporzione ai giorni a noleggio (da dicembre 2026); e il mese prima? */
  aGiorni: boolean; precAGiorni: boolean;
  /** sta già dentro una sezione che si apre (Situazione per stazione): niente secondo riquadro */
  dentro?: boolean;
  spostati: number; spostatiDaNota: number; nonUsate: { targa: string; station: string; nota: string }[];
}) {
  const [esito, setEsito] = useState("");
  const stimati = blocchi.reduce((s, b) => s + b.dati.totale.stimati, 0);
  const parziali = blocchi.reduce((s, b) => s + b.dati.totale.parziali, 0), senzaCanone = blocchi.reduce((s, b) => s + b.dati.totale.senzaCanone, 0);
  const frase = fraseCosti({ nome, corrente, fonte, blocchi });

  const copia = async () => {
    const cella = "padding:3px 8px;border:1px solid #8ea9db;font-family:Calibri,Arial,sans-serif;font-size:11pt";
    const tabella = (b: Blocco) => `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;display:inline-table;margin-right:16px;vertical-align:top"><tr><td colspan="2" style="${cella};background:#4472c4;color:#fff;font-weight:bold">FORECAST COSTI VAN ${b.etichetta} ${nome.toUpperCase()}</td></tr>${b.dati.righe.filter((r) => r.canone !== 0).map((r, i) => `<tr style="background:${i % 2 ? "#fff" : "#d9e1f2"}"><td style="${cella}">Costi ${nomeMail(r.compagnia)}</td><td style="${cella};text-align:right">${eur(r.canone)} €</td></tr>`).join("")}<tr><td style="${cella}">Totale costi mezzi</td><td style="${cella};text-align:right">${eur(b.dati.totale.canone)} €</td></tr></table>`;
    const html = blocchi.map(tabella).join("");
    const testo = blocchi.map((b) => [`FORECAST COSTI VAN ${b.etichetta} ${nome.toUpperCase()}`, ...b.dati.righe.filter((r) => r.canone !== 0).map((r) => `Costi ${nomeMail(r.compagnia)}\t${eur(r.canone)} €`), `Totale costi mezzi\t${eur(b.dati.totale.canone)} €`].join("\n")).join("\n\n");
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([testo], { type: "text/plain" }) })]);
      setEsito("Tabelle copiate: incollale nella mail ✓");
    } catch { try { await navigator.clipboard.writeText(testo); setEsito("Copiato come testo ✓"); } catch { setEsito("Copia non riuscita"); } }
    window.setTimeout(() => setEsito(""), 4000);
  };

  const riga = (r: RigaConfronto, forte = false) => {
    const p = delta(r.dPrec, r.prec), a = delta(r.dAnno, r.anno);
    return (
      <tr key={r.compagnia} className={forte ? "font-bold" : ""}>
        <td className="py-2">{r.compagnia}{r.stimati > 0 && <span className="text-warn" title={`${r.stimati} mezzi con canone stimato`}> *</span>}</td>
        <td className="py-2 text-right font-mono">{r.mezzi === null ? "—" : r.mezzi.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)}{r.parziali > 0 && <span className="block text-[11px] font-normal text-ink-muted" data-quota>{r.parziali} in parte</span>}</td>
        <td className="py-2 text-right font-mono">{eur(r.canone)}</td>
        <td className={`whitespace-nowrap py-2 text-right font-mono text-xs ${p.cls}`}>{p.testo}</td>
        <td className={`whitespace-nowrap py-2 text-right font-mono text-xs ${a.cls}`}>{a.testo}</td>
      </tr>
    );
  };

  return (
    <section id="costo-flotta" className={`flex scroll-mt-28 flex-col gap-4 ${dentro ? "" : "card mt-6 p-4 md:p-[22px]"}`} aria-label="Costo dei furgoni per noleggiatore">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 className="text-[19px] font-semibold">Costo dei furgoni per noleggiatore<Guida cosa="Per ogni noleggiatore: quanti mezzi e quanto canone nel mese scelto, con la differenza sul mese prima e sullo stesso mese dell'anno prima. Amazon e GLS sono separati." da="Per il mese in corso, l'anagrafica dei veicoli del sito com'è adesso. Per i mesi passati, la fotografia salvata dal sito in quel mese oppure gli importi delle mail di stima costi." come="Da dicembre 2026 ogni mezzo conta per i giorni in cui è stato a noleggio nel mese: canone ÷ giorni del mese × giorni a noleggio. Chi arriva o viene riconsegnato a metà mese paga solo i suoi giorni; chi passa da GLS ad Amazon (o il contrario) costa a ognuno per i suoi giorni. Un furgone restituito e poi tornato non conta nei giorni in mezzo. I giorni sono gli stessi del Conto economico e del foglio F.O. Fino a novembre 2026: canone intero di chi era in flotta. Sostitutivi esclusi, ALD MT sta con ALD. La differenza è il canone del mese meno quello del mese di confronto." perche="È la tabella della mail di stima costi: con «Copia per la mail» si incolla già pronta." /></h2>
          {frase && <p className="mt-1 text-[19px] font-bold leading-snug md:text-[22px]">{frase}</p>}
          {frase && senzaCanone > 0 && <p className="text-sm font-medium text-warn">{senzaCanone === 1 ? "Un mezzo non ha" : `${senzaCanone} mezzi non hanno`} il canone nella scheda e {senzaCanone === 1 ? "vale" : "valgono"} zero: il costo vero è più alto.</p>}
          <p className="mt-1 text-sm text-ink-muted">{fonte === "ADESSO" ? `${nome}: la flotta com'è oggi, ogni mezzo per i giorni in cui è a noleggio nel mese.` : fonte === "SITO" ? `${nome}: ultima fotografia salvata dal sito in quel mese${aGiorni ? "" : " (canone intero di chi era in flotta)"}.` : fonte === "MAIL" ? `${nome}: importi presi dalla tua mail di stima costi (numero dei mezzi non noto).` : `${nome}: nessun dato salvato per questo mese.`} Sostitutivi esclusi; ALD comprende ALD MT.</p>
        </div>
        <SelettoreMese value={mese} href={base} ricorda={false} da="2025-01" mesiAvanti={0} />
        <button type="button" className="btn-secondary h-10" onClick={copia} disabled={fonte === "NESSUNO"}>Copia per la mail</button>
      </div>
      {esito && <p className="text-sm font-semibold text-ok" role="status">{esito}</p>}
      {fonte === "NESSUNO" ? <p className="text-sm text-ink-muted">Lo storico parte da quando il sito ha iniziato a salvarlo. Per i mesi prima servono le mail di stima costi: mandale e vengono inserite.</p> : (
        <div className="grid gap-6 lg:grid-cols-2">
          {blocchi.map((b) => (
            <div key={b.titolo} className="overflow-x-auto">
              <h3 className="mb-1 font-semibold">{b.titolo}<Guida cosa="I noleggiatori di questo appalto: mezzi, canone del mese e differenze. In fondo il totale." da="Gli stessi dati della sezione. L'appalto dipende dalla stazione del veicolo." come="GLS = le stazioni che non lavorano per Amazon; tutte le altre sono Amazon. I noleggiatori sono in ordine di canone, dal più caro." /></h3>
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted"><th className="py-2 font-semibold">Noleggiatore</th><th className="py-2 text-right font-semibold">Mezzi</th><th className="py-2 text-right font-semibold">Canone €</th><th className="py-2 text-right font-semibold">su {precNome}</th><th className="py-2 text-right font-semibold">su {annoNome}</th></tr></thead>
                <tbody className="[&>tr]:border-b [&>tr]:border-[#eef1f4]">{b.dati.righe.map((r) => riga(r))}{riga(b.dati.totale, true)}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
      {aGiorni && fonte !== "NESSUNO" && fonte !== "MAIL" && (
        <div className="flex flex-col gap-3 text-sm">
          <Esplodi dentro id="come-si-conta" titolo="Mezzi arrivati, riconsegnati o spostati a metà mese: come li conto"
            riassunto={<>{riassuntoConteggio({ parziali, spostati, senzaCanone })}{!precAGiorni && haStorico ? `. Attenzione: fino a novembre 2026 si contava il canone intero, quindi il confronto con ${precNome} mescola due regole.` : ""}</>}>
          <ul className="list-disc space-y-1 pl-5 text-ink-muted">
            <li><b className="text-ink">Ogni mezzo paga i suoi giorni.</b> Canone del mese ÷ giorni del mese × giorni a noleggio. Un furgone riconsegnato il 15 dicembre conta 15 giorni su 31; uno arrivato il 20 ne conta 12.{parziali > 0 ? ` In questo mese ${parziali === 1 ? "un mezzo conta" : `${parziali} mezzi contano`} solo per una parte.` : ""}</li>
            <li><b className="text-ink">Da quando e fino a quando.</b> Arrivo = inizio del contratto nella scheda del mezzo. Uscita = data di cessazione scritta nella Lista Targhe. Una riconsegna che la Lista Targhe non ha ancora registrato conta fino a fine mese.</li>
            <li><b className="text-ink">Restituito e poi tornato.</b> I giorni in cui non l&apos;avevamo non si contano: si riparte dal giorno del contratto nuovo. Un furgone uscito il 25 novembre e tornato il 18 dicembre conta 14 giorni su 31.</li>
            <li><b className="text-ink">Spostati tra GLS e Amazon.</b> Il mezzo costa a un appalto fino all&apos;ultimo giorno in cui ci lavorava e all&apos;altro dal giorno in cui arriva (il giorno del passaggio è di quello nuovo), e compare tra i mezzi di tutti e due. Il giorno è quello scritto nelle note del mezzo («IN GLS FINO AL 22/12/2026»); senza nota, quello in cui il sito ha letto il cambio di station.{spostati > 0 ? ` In questo mese: ${spostati === 1 ? "un mezzo" : `${spostati} mezzi`}${spostatiDaNota > 0 ? `, ${spostatiDaNota === spostati ? (spostati === 1 ? "con il giorno preso dalla nota" : "tutti con il giorno preso dalla nota") : `${spostatiDaNota} con il giorno preso dalla nota`}` : ""}.` : ""}</li>
            {senzaCanone > 0 && <li><b className="text-ink">Senza canone.</b> {senzaCanone === 1 ? "Un mezzo a noleggio nel mese non ha" : `${senzaCanone} mezzi a noleggio nel mese non hanno`} il canone nella scheda: {senzaCanone === 1 ? "è contato" : "sono contati"} tra i mezzi, ma nel totale {senzaCanone === 1 ? "vale" : "valgono"} zero.</li>}
            {!precAGiorni && haStorico && <li><b className="text-ink">Il confronto con {precNome}.</b> Fino a novembre 2026 la tabella contava il canone intero di chi era in flotta e niente per chi era già stato riconsegnato: la differenza sul mese prima mescola le due regole.</li>}
          </ul>
          </Esplodi>
          {nonUsate.length > 0 && (
            <div className="rounded-control border border-warn bg-warn-soft p-2 text-ink">
              <p className="font-semibold">{nonUsate.length === 1 ? "Una nota parla" : `${nonUsate.length} note parlano`} di uno spostamento tra GLS e Amazon in questo mese, ma non {nonUsate.length === 1 ? "l'ho potuta" : "le ho potute"} usare</p>
              <p className="text-xs text-ink-muted">Nella storia del mezzo quel passaggio non c&apos;è: non so da quando era nell&apos;altra station. Il mezzo conta dove sta adesso.</p>
              <ul className="mt-1 space-y-0.5 text-xs">{nonUsate.slice(0, 12).map((x) => <li key={x.targa}><b>{x.targa}</b> ({x.station}): {x.nota}</li>)}</ul>
            </div>
          )}
        </div>
      )}
      <p className="text-xs text-ink-muted">
        {stimati > 0 && <><span className="text-warn">*</span> {stimati} mezzi hanno un canone stimato dal sito (nuovi arrivi senza tariffa nella Lista Targhe): la prima fattura lo sostituisce. </>}
        Rosso = costa di più del mese di confronto, verde = di meno; «—» = per quel mese non c&apos;è un dato salvato.
        {corrente ? " Il mese in corso si aggiorna da solo a ogni cambio della flotta; a fine mese resta salvato com'è." : ""}{!haStorico && corrente ? " Lo storico comincia da questo mese." : ""}
      </p>
    </section>
  );
}
