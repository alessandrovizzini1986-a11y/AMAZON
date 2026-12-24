import Link from "next/link";
import { Guida } from "@/components/Guida";
import { BadgeDato } from "@/components/BadgeDato";
import { etichettaMese, isMese } from "@/lib/mesi";
import { requireSuperAdmin } from "@/lib/auth";
import { datiPanoramica } from "@/lib/panoramica";
import { percheManca } from "@/domain/cruscotto";
import { NOME_VOCE, costiDaDisegnare, mesePieno, partiCosto, ultimiPieni, variazionePct, versoRotta } from "@/domain/panoramica";
import type { VoceCosto } from "@/domain/conto/economico";
import { BarraParti, BarreClassifica, LineeMese, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { NumeroGrande, Porte, Riquadro, Testa, Variazione } from "@/components/panoramica/Pezzi";
import { DA, eur, ggmm, infoMese, margineScritto, meseNome, num, ora, pct, puntoMese, rigaStime, sopra } from "../comune";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti di Cruscotto, Controlli e Da fare insieme: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Panoramica dei soldi — FleetDSP" };

/** Dove si approfondisce ogni voce di costo: la pagina che ha le sue righe. */
const PAGINA_VOCE: Record<VoceCosto, string> = { personale: "/costi", mezzi: "/vehicles", carburante: "/fatture-amazon/carburante", pedaggi: "/carburante-telepass/telepass", parcheggi: "/fatture-amazon/rimborsi", altri: "/costi/consuntivo#fornitori" };

/**
 * Soldi in una schermata: guadagno? dove vanno i soldi? quale DS rende di più? Tutto dal Conto economico dell'anno
 * (stessi numeri, stessa regola dei mesi pieni); sotto, le porte verso le pagine di sempre.
 * Si può restringere a una DS (`?ds=`) e scegliere il mese toccandolo nel grafico (`?mese=`): tutti i riquadri seguono.
 */
export default async function PanoramicaSoldiPage({ searchParams }: { searchParams: Promise<{ ds?: string; mese?: string }> }) {
  const sp = await searchParams;
  // il controllo sta qui e non solo nel layout: passando da una scheda all'altra Next non riesegue il layout
  await requireSuperAdmin();
  const d = await datiPanoramica();
  const s = d.soldi;
  const dsList = Object.keys(s.perDs);
  const ds = sp.ds && dsList.includes(sp.ds) ? sp.ds : null;
  const serieMesi = ds ? s.perDs[ds] : s.amazon;
  const chi = ds ?? "Amazon";
  const pieni = ultimiPieni(serieMesi);
  // il mese della pagina: quello toccato nel grafico (se ha almeno i ricavi), altrimenti l'ultimo mese pieno
  const chiesto = isMese(sp.mese) ? serieMesi.find((m) => m.mese === sp.mese && m.ricavi !== null) ?? null : null;
  const ultimo = chiesto ?? pieni.ultimo;
  const prima = ultimo ? [...serieMesi].filter((m) => m.mese < ultimo.mese && mesePieno(m)).at(-1) ?? null : null;
  const pieno = !!ultimo && mesePieno(ultimo);
  const qui = (x: { ds?: string | null; mese?: string | null }) => { const q = new URLSearchParams(); const dd = x.ds === undefined ? ds : x.ds, mm = x.mese === undefined ? (chiesto ? chiesto.mese : null) : x.mese; if (dd) q.set("ds", dd); if (mm) q.set("mese", mm); const t = q.toString(); return `/panoramica/soldi${t ? `?${t}` : ""}`; };
  const conto = (mese?: string | null, dsC: string | null = ds) => { const q = new URLSearchParams(); if (mese) q.set("mese", mese); if (dsC) q.set("ds", dsC); const t = q.toString(); return `/conto-economico${t ? `?${t}` : ""}`; };

  const mesi = serieMesi.map(puntoMese);
  const perRotta = (x: number | null, rotte: number | null) => (x === null || !rotte ? null : Math.round((x / rotte) * 100) / 100);
  // per rotta solo i mesi pieni: in un mese parziale i costi sono del mese intero e le rotte no
  const ricRotta = serieMesi.map((m) => (mesePieno(m) ? perRotta(m.ricavi, m.rotte) : null)), cosRotta = serieMesi.map((m) => (mesePieno(m) ? perRotta(m.costi, m.rotte) : null));
  // nel grafico i costi si disegnano solo nei mesi pieni (regola in costiDaDisegnare)
  const costiGrafico = costiDaDisegnare(serieMesi);
  const iUlt = ultimo ? serieMesi.findIndex((m) => m.mese === ultimo.mese) : -1, iPrima = prima ? serieMesi.findIndex((m) => m.mese === prima.mese) : -1;
  const resta = (i: number) => (i >= 0 && ricRotta[i] !== null && cosRotta[i] !== null ? ricRotta[i]! - cosRotta[i]! : null);
  const dsUlt = ultimo ? Object.entries(s.perDs).map(([k, r]) => ({ ds: k, m: r.find((x) => x.mese === ultimo.mese) ?? null })) : [];
  const amazonMese = ultimo ? s.amazon.find((m) => m.mese === ultimo.mese) ?? null : null;
  const parti = ultimo ? partiCosto(ultimo) : [];
  const glsUlt = ds ? null : ultimiPieni(s.gls).ultimo;
  const classifica = [...dsUlt].filter((x) => x.m && mesePieno(x.m) && x.m.marginePct !== null).sort((a, b) => (b.m!.marginePct ?? 0) - (a.m!.marginePct ?? 0));
  const corr = ds ? s.corrDs[ds] : { fattCorr: s.fattCorr, fattPrecStessiGiorni: s.fattPrecStessiGiorni, taglioCorr: s.taglioCorrMin === s.taglioCorrMax ? s.taglioCorrMax : null, fattYtd: s.fattYtd };
  const cpp = ds ? s.costoPaccoDs[ds] ?? null : s.costoPacco;
  // il costo per pacco è fatto con i costi del Conto economico: se lì il mese è una stima, lo è anche qui
  const meseCpp = serieMesi.find((m) => m.mese === cpp?.mese) ?? null;
  const posto = ds ? classifica.findIndex((x) => x.ds === ds) : -1;
  const frase = !ultimo ? "Non c'è ancora un mese pieno nell'anno: i numeri qui sotto sono parziali."
    : !pieno ? `${etichettaMese(ultimo.mese)} non è un mese pieno per ${chi}: i suoi numeri sono provvisori e non si confrontano con gli altri mesi.`
      : ds ? `A ${meseNome(ultimo.mese)} ${ds} ha reso ${ultimo.stato === "stima" ? "circa " : ""}${eur(ultimo.margine)} su ${eur(ultimo.ricavi)} di ricavi (${pct(ultimo.marginePct)})${amazonMese && mesePieno(amazonMese) && amazonMese.marginePct !== null ? `, contro il ${pct(amazonMese.marginePct)} di tutta Amazon` : ""}.${posto >= 0 ? ` È ${posto + 1}ª su ${classifica.length} per margine.` : ""}`
        : `A ${meseNome(ultimo.mese)} Amazon ha reso ${ultimo.stato === "stima" ? "circa " : ""}${eur(ultimo.margine)} su ${eur(ultimo.ricavi)} di ricavi (${pct(ultimo.marginePct)})${ultimo.stato === "stima" ? ": è una stima, alcuni costi non sono ancora definitivi" : ""}.${classifica.length > 1 ? ` La DS che rende di più è ${classifica[0].ds} (${pct(classifica[0].m!.marginePct)}), quella che rende di meno ${classifica.at(-1)!.ds} (${pct(classifica.at(-1)!.m!.marginePct)}).` : ""}`;
  const pillola = (on: boolean) => `inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${on ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;

  return (
    <div className="flex flex-col gap-6">
      <Testa area={sopra("/panoramica/soldi", "Soldi")} domanda="Guadagno? Dove vanno i soldi?" frase={frase} alle={ora(d.calcolatoAlle)} falliti={d.falliti} />

      <nav aria-label="Scegli la station" className="-mt-2 flex flex-wrap items-center gap-2">
        <Link href={qui({ ds: null })} scroll={false} aria-current={!ds ? "true" : undefined} className={pillola(!ds)}>Tutta Amazon</Link>
        {dsList.map((k) => <Link key={k} href={qui({ ds: k })} scroll={false} aria-current={ds === k ? "true" : undefined} className={pillola(ds === k)}>{k}</Link>)}
        {chiesto && <Link href={qui({ mese: null })} scroll={false} className="ml-1 text-[13px] font-semibold text-brand hover:underline">{etichettaMese(chiesto.mese)} ✕ torna all&apos;ultimo mese pieno</Link>}
      </nav>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <NumeroGrande grande etichetta={ultimo ? `Margine di ${chi}, ${meseNome(ultimo.mese)}` : `Margine di ${chi}`} valore={ultimo ? `${pieno ? "" : "≈ "}${eur(ultimo.margine) ?? "—"}` : null} info={ultimo ? infoMese(ultimo) : { stato: "mancante" }}
          variazione={ultimo && prima && pieno ? <Variazione pct={variazionePct(ultimo.margine, prima.margine)} rispetto={`su ${meseNome(prima.mese)}`} /> : undefined}
          sotto={ultimo ? (pieno ? <>{pct(ultimo.marginePct)} dei ricavi{prima ? <> · {meseNome(prima.mese)}: {pct(prima.marginePct)}</> : null}{rigaStime(ultimo) ? <span className="mt-0.5 block text-xs">{rigaStime(ultimo)}</span> : null}</> : "Provvisorio: il mese non è pieno o manca una voce di costo.") : "Serve un mese con le fatture fino all'ultimo giorno e tutti i costi."}
          href={conto(ultimo?.mese)} vai="Vedi quanto ci resta"
          guida={<Guida cosa="Ricavi meno costi nel mese scelto: l'ultimo mese pieno, o quello toccato nel grafico." da={DA.conto} come="Ricavi delle fatture meno personale, furgoni, carburante, pedaggi, parcheggi e altri costi dello stesso mese. Con una station scelta, solo i suoi ricavi e i suoi costi." perche="È il risultato del mese." />} />
        <NumeroGrande etichetta={s.meseCorr ? `Fatturato di ${meseNome(s.meseCorr)}, finora` : "Fatturato del mese"} valore={eur(corr?.fattCorr)}
          info={s.meseCorr && corr?.fattCorr !== null && corr?.fattCorr !== undefined ? { stato: "parziale", periodo: corr.taglioCorr ? `01–${ggmm(corr.taglioCorr)}` : `fino al ${ggmm(s.taglioCorrMin)}–${ggmm(s.taglioCorrMax)}`, fonte: "fatture Amazon" } : { stato: "mancante", nota: percheManca(d.falliti, "fatturato", "Nessuna fattura del mese in corso.") }}
          variazione={<Variazione pct={variazionePct(corr?.fattCorr, corr?.fattPrecStessiGiorni)} rispetto={`su ${meseNome(s.mesePrec)}, stessi giorni`} />}
          sotto={<>Da inizio anno: {eur(corr?.fattYtd) ?? "—"}</>} href={ds ? `/fatture-amazon/fatturato?ds=${ds}` : "/fatture-amazon/fatturato"} vai="Apri il Fatturato"
          guida={<Guida cosa="L'imponibile delle fatture Amazon del mese in corso." da="Fatturato" come="Somma delle righe di fattura fino all'ultimo giorno fatturato; il confronto è con gli stessi giorni del mese prima." perche="Dice a che punto è il mese." />} />
        <NumeroGrande etichetta={ultimo ? `Resta per ogni rotta, ${meseNome(ultimo.mese)}` : "Resta per ogni rotta"} valore={eur(resta(iUlt), 2)} info={ultimo && pieno ? infoMese(ultimo) : { stato: "mancante", nota: "Si calcola solo sui mesi pieni: in un mese parziale i costi sono del mese intero e le rotte no." }}
          variazione={resta(iUlt) !== null && resta(iPrima) !== null ? <Variazione pct={variazionePct(resta(iUlt), resta(iPrima))} rispetto={`su ${meseNome(prima!.mese)}`} /> : undefined}
          sotto={resta(iUlt) !== null ? <>Ricavo {eur(ricRotta[iUlt], 2) ?? "—"} · costo {eur(cosRotta[iUlt], 2) ?? "—"} · {num(ultimo!.rotte) ?? "—"} rotte</> : undefined}
          href={versoRotta(ultimo?.mese, ds)} vai="Apri Quanto costa una rotta"
          guida={<Guida cosa="Quanto resta di ogni rotta fatturata dopo aver pagato tutti i costi." da={`${DA.conto} e le fatture Amazon`} come="(Ricavi − costi del mese) ÷ rotte fatturate nello stesso mese." perche="Toglie l'effetto del numero di rotte: dice se una rotta rende più o meno di prima." />} />
        <NumeroGrande etichetta="Costo per pacco consegnato" valore={cpp ? eur(cpp.costoPacco, 3) : null} info={cpp?.mese && cpp.costoPacco !== null ? (meseCpp ? { ...infoMese(meseCpp), periodo: meseNome(cpp.mese), fonte: "costo per pacco, con i costi del conto economico" } : { stato: "stima", periodo: meseNome(cpp.mese), fonte: "costo per pacco", nota: "Lo stato dei costi di questo mese non si legge." }) : { stato: "mancante", nota: "Serve un mese con pacchi, costi e fatture fino all'ultimo giorno." }}
          sotto={cpp ? <>Ricavo {eur(cpp.ricavoPacco, 3) ?? "—"} · margine {eur(cpp.marginePacco, 3) ?? "—"} per pacco</> : undefined}
          href="/costo-pacco" vai="Vedi il costo di un pacco"
          guida={<Guida cosa="Quanto costa consegnare un pacco, nell'ultimo mese completo del portale." da="Il costo per pacco di Amazon calcolato dal sito" come="Costi del mese ÷ pacchi consegnati dello stesso mese, dal portale Amazon." perche="È il numero che Amazon guarda per confrontare i fornitori." />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Riquadro className="xl:col-span-3" domanda="I ricavi coprono i costi, mese per mese?" risposta={`${chi}. Lo spazio tra le due linee è il margine; un mese con il pallino vuoto non è pieno: si vedono solo i ricavi fatturati finora. Tocca un mese per vederlo in tutta la pagina.`}
          guida={<Guida cosa="Ricavi e costi per ogni mese dell'anno, di tutta Amazon o della station scelta." da={DA.conto} come="Ricavi = fatture del mese. Costi = tutte le voci del conto economico, dalla contabilità dove c'è e dalla stima dove manca." perche="Fa vedere un mese in cui i costi salgono più dei ricavi." />}
          approfondisci={[{ href: conto(ultimo?.mese), testo: "Quanto ci resta" }, { href: `${conto(ultimo?.mese)}#perche`, testo: "Perché si muove il margine" }]}>
          <LineeMese mesi={mesi} formato="euro" descrizione={`Ricavi e costi di ${chi} per mese`} vaiA={qui({ mese: "{mese}" }).replace("%7Bmese%7D", "{mese}")} scelto={ultimo?.mese ?? null}
            serie={[{ nome: "Ricavi", colore: COLORI.blu, valori: serieMesi.map((m) => m.ricavi) }, { nome: "Costi", colore: COLORI.arancio, valori: costiGrafico }]}
            extra={[{ nome: "Margine", valori: serieMesi.map(margineScritto) }]} />
          <VediNumeri colonne={["Mese", "Ricavi", "Costi", "Margine", "Stato"]} righe={serieMesi.map((m, i) => [mesi[i].nome, eur(m.ricavi), eur(m.costi), margineScritto(m), m.stato === "mancante" ? "manca qualcosa" : m.stato])} nota="≈ = margine provvisorio: il mese non è pieno o manca una voce di costo." />
        </Riquadro>

        <Riquadro className="xl:col-span-2" domanda={ultimo ? `Dove sono andati i soldi a ${meseNome(ultimo.mese)}?` : "Dove vanno i soldi?"} risposta={parti.length ? `${chi}: ${NOME_VOCE[parti[0].voce].toLowerCase()} è la voce più grande, ${pct(parti[0].quota * 100)} dei costi.` : undefined}
          guida={<Guida cosa="I costi del mese scelto, divisi per voce." da={DA.conto} come="Ogni voce in euro e in percentuale del totale dei costi dello stesso mese. Una voce che manca non compare: non è zero." perche="Dice dove ha senso guardare per primo se si vuole spendere meno." />}
          approfondisci={ultimo ? [{ href: conto(ultimo.mese), testo: "Le voci del conto economico" }, { href: "/costi/consuntivo#fornitori", testo: "Per fornitore" }] : undefined}>
          <BarraParti formato="euro" descrizione={`Costi di ${chi} per voce`} parti={parti.map((p) => ({ nome: NOME_VOCE[p.voce], valore: p.valore, href: PAGINA_VOCE[p.voce] }))} />
          {ultimo && ultimo.ricavi ? <p className="mt-3 text-xs text-ink-muted">Sul fatturato dello stesso mese{pieno ? "" : " (parziale)"}: {parti.slice(0, 3).map((p) => `${NOME_VOCE[p.voce].toLowerCase()} ${pct((p.valore / ultimo.ricavi!) * 100)}`).join(", ")}.</p> : null}
        </Riquadro>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Riquadro domanda={ultimo ? `Quale DS rende di più, a ${meseNome(ultimo.mese)}?` : "Quale DS rende di più?"} risposta="Margine in percentuale dei ricavi della DS. La linea tratteggiata è il margine di tutta Amazon. Tocca una DS per vedere solo lei."
          guida={<Guida cosa="Il margine di ogni DS nel mese scelto, in percentuale dei suoi ricavi." da={DA.conto} come="(Ricavi − costi della DS) ÷ ricavi della DS. Una DS con il mese non pieno resta senza barra." perche="Mette le station sulla stessa base, grandi e piccole." />}
          approfondisci={[{ href: ds ? `/panoramica/station?ds=${ds}` : "/panoramica/station", testo: ds ? `${ds} in una schermata` : "Una station in una schermata" }, { href: "/controlli/anomalie", testo: "Anomalie per rotta" }, { href: "/cruscotto#st", testo: "Station per station" }]}>
          <BarreClassifica formato="pct" descrizione="Margine percentuale per DS" largoValore={104} riferimento={amazonMese && mesePieno(amazonMese) && amazonMese.marginePct !== null ? { valore: amazonMese.marginePct, nome: "Tutta Amazon" } : undefined}
            righe={[...dsUlt].sort((a, b) => ((b.m && mesePieno(b.m) ? b.m.marginePct : null) ?? -Infinity) - ((a.m && mesePieno(a.m) ? a.m.marginePct : null) ?? -Infinity)).map((x) => ({ nome: x.ds, valore: x.m && mesePieno(x.m) ? x.m.marginePct : null, dopo: x.m && mesePieno(x.m) && x.m.margine !== null ? eur(x.m.margine) ?? undefined : undefined, href: qui({ ds: x.ds }), spento: !!ds && ds !== x.ds, nota: x.m ? `${x.ds}: ricavi ${eur(x.m.ricavi) ?? "—"}, costi ${eur(x.m.costi) ?? "—"}` : undefined }))} />
          <VediNumeri colonne={["DS", "Ricavi", "Costi", "Margine", "Margine %"]} righe={dsUlt.map((x) => [x.ds, eur(x.m?.ricavi), eur(x.m?.costi), x.m ? margineScritto(x.m) : null, x.m && mesePieno(x.m) ? pct(x.m.marginePct) : null])} />
        </Riquadro>

        <Riquadro domanda="Una rotta rende più o meno di prima?" risposta={`${chi}: ricavo e costo per rotta fatturata, solo nei mesi pieni. Toglie l'effetto del numero di rotte.`}
          guida={<Guida cosa="Quanto si incassa e quanto si spende per ogni rotta fatturata, per mese." da={`${DA.conto} e le fatture Amazon`} come="Ricavi del mese ÷ rotte fatturate e costi del mese ÷ rotte fatturate. Le rotte si contano come nel Fatturato." perche="Se le due linee si avvicinano, il margine si sta stringendo anche se il fatturato sale." />}
          approfondisci={[{ href: versoRotta(ultimo?.mese, ds), testo: "Quanto costa una rotta" }, { href: "/fatture-amazon/tariffe", testo: "Tariffe delle rotte" }, { href: "/personale-rotta", testo: "Costo del personale per rotta" }]}>
          <LineeMese mesi={mesi} formato="euro2" descrizione={`Ricavo e costo per rotta di ${chi}, per mese`} altezza={220} daZero={false} scelto={ultimo?.mese ?? null}
            serie={[{ nome: "Ricavo per rotta", colore: COLORI.blu, valori: ricRotta }, { nome: "Costo per rotta", colore: COLORI.arancio, valori: cosRotta }]}
            extra={[{ nome: "Rotte fatturate", valori: serieMesi.map((m) => num(m.rotte)) }]} />
          <VediNumeri colonne={["Mese", "Rotte", "Ricavo per rotta", "Costo per rotta", "Resta"]} righe={serieMesi.map((m, i) => [mesi[i].nome, num(m.rotte), eur(ricRotta[i], 2), eur(cosRotta[i], 2), eur(resta(i), 2)])} />
        </Riquadro>
      </div>

      {glsUlt && (
        <Link href={`/conto-economico?mese=${glsUlt.mese}`} className="card group flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-5 transition-all hover:border-brand hover:shadow-lift">
          <div>
            <div className="text-[13px] font-semibold text-ink-muted">GLS, margine di {meseNome(glsUlt.mese)} <BadgeDato info={infoMese(glsUlt)} className="ml-1" /></div>
            <div className="mt-1 text-[26px] font-bold tabular-nums tracking-[-0.02em] text-ink">{eur(glsUlt.margine) ?? "—"} <span className="text-[15px] font-semibold text-ink-muted">{pct(glsUlt.marginePct) ?? "—"} su {eur(glsUlt.ricavi) ?? "—"} di ricavi</span></div>
          </div>
          <div className="text-[13px] text-ink-muted">GLS è un cliente a parte: non si somma ad Amazon. <span className="font-semibold text-brand">Vedi quanto ci resta <span aria-hidden>→</span></span></div>
        </Link>
      )}

      <Porte gruppi={[
        { domanda: "Quanto guadagno?", porte: [
          { href: "/conto-economico", titolo: "Quanto ci resta", descr: "ricavi, costi e margine per cliente, mese e DS" },
          { href: `/conto-economico/rotta?cliente=amazon${ds ? `&ds=${ds}` : ""}`, titolo: "Quanto costa una rotta", descr: "voce per voce e mese per mese, Amazon e GLS" },
          { href: "/costo-pacco", titolo: "Costo di un pacco Amazon", descr: "costo, ricavo e margine per pacco, per DS e driver" },
          { href: "/controlli/anomalie", titolo: "Anomalie dei numeri per rotta", descr: "costi e ricavi per rotta fuori dal solito, con il perché" },
        ] },
        { domanda: "Quanto fatturo, e quanto fatturerò?", porte: [
          { href: "/fatture-amazon/fatturato", titolo: "Fatturato", descr: "per mese, DS e classe; rotte e € per rotta" },
          { href: "/fatture-amazon/forecast", titolo: "Rotte previste", descr: "settimana per settimana, stima del mese e affidabilità" },
          { href: "/incentivi-peak", titolo: "Premi di Natale da Amazon", descr: "calcolati, pagati, da contestare, stima" },
          { href: "/fatture-amazon/tariffe", titolo: "Tariffe delle rotte", descr: "prezzo in vigore per ogni voce, e gli aumenti" },
        ] },
        { domanda: "Amazon mi paga il giusto?", porte: [
          { href: "/fatture-amazon/registro", titolo: "Registro delle fatture", descr: "tutte le fatture, con i controlli" },
          { href: "/fatture-amazon/contestare", titolo: "Rotte da contestare", descr: "pagate meno della tariffa, con il testo pronto" },
          { href: "/fatture-amazon/rimborsi", titolo: "Rimborsi", descr: "parcheggi, pedaggi, carburante, training" },
          { href: "/fatture-amazon/carburante", titolo: "Gasolio: spesa e rimborso", descr: "rimborso al km contro la spesa Q8, stessi giorni" },
          { href: "/qualita-amazon", titolo: "Come ci giudica Amazon", descr: "la scorecard di Amazon, per station e settimana" },
        ] },
        { domanda: "Quanto costano le persone?", porte: [
          { href: "/costi", titolo: "Costo del personale Amazon", descr: "stima a metà e fine mese, consuntivo" },
          { href: "/personale-rotta", titolo: "Costo per rotta", descr: "quanto costa ogni driver per rotta fatta" },
          { href: "/personale-malattia", titolo: "Costo della malattia", descr: "carenza e integrazione, persona per persona" },
          { href: "/costi/ferie", titolo: "Ferie e permessi", descr: "quanto valgono i saldi e cosa scade a marzo" },
          { href: "/costi/gls", titolo: "Costo del personale GLS", descr: "l'appalto di Castel Maggiore" },
        ] },
        { domanda: "Gasolio, pedaggi e fornitori", porte: [
          { href: "/caricamenti?sezione=registro#registro-mezzi", titolo: "Cosa manca questo mese", descr: "Telepass, Q8 e telematica, station per station" },
          { href: "/carburante-telepass/telepass", titolo: "Telepass del mese", descr: "pedaggi, Area C e altro, per station" },
          { href: "/carburante-telepass/q8", titolo: "Carburante Q8 del mese", descr: "la spesa per station" },
          { href: "/costi/consuntivo#fornitori", titolo: "Costi per fornitore", descr: "ogni fornitore, per mese e DS" },
        ] },
        { domanda: "Da dove arrivano questi numeri?", porte: [
          { href: "/portale-amazon", titolo: "Rotte fatte", descr: "il giro del portale e cosa c'è nel sito" },
          { href: "/caricamenti", titolo: "Carica un file", descr: "ogni file: caricato fino a quando" },
          { href: "/controlli/totali", titolo: "Totali a confronto", descr: "perché due pagine danno numeri diversi" },
        ] },
      ]} />
    </div>
  );
}
