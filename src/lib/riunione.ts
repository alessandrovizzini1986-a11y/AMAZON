import "server-only";
import { db } from "@/lib/db";
import { versioneDati } from "@/lib/versioneDati";
import { tieniSeCompleto } from "@/lib/tieniSeCompleto";
import { oggiRoma } from "@/lib/portale-sync/server";
import { storicoRotte } from "@/lib/portale-sync/previsioneRotte";
import { calcolaForecast } from "@/app/(app)/fatture-amazon/forecast/dati";
import { datiPanoramica } from "@/lib/panoramica";
import { fabbisognoPersone } from "@/lib/personale/fabbisogno";
import { ultimaQueryStd } from "@/lib/personale/std";
import { pianoRiconsegne } from "@/lib/flotta/riconsegne";
import { datiControlloGls, totaliPerMezzo } from "@/lib/gls/controllo";
import { gruppiSommati, perMezzo, riepilogo, type RigaGiorno } from "@/domain/gls/controllo";
import { inFila, MOTIVI_CONSEGNE, MOTIVI_RITIRI, sommaMotivi } from "@/domain/gls/motivi";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { prevediTipi, guardaAvantiTipi, storicoMassime, unAnnoFa, type GiornoStorico } from "@/domain/forecast/previsioneRotte";
import { meseSpostato } from "@/lib/mesi";
import { euroPer, furgoniRiunione, penaliPerMese, testeDs, testeInsieme, tutte, type Decisione, type Quattro, type StatoDecisione } from "@/domain/riunione";

/**
 * Le letture della pagina «Riunione» (regole in `src/domain/riunione.ts`). Nessun conto nuovo: rotte e previsione sono quelle della
 * Panoramica, gli euro quelli del Forecast e delle fatture, i furgoni quelli di «In breve», le persone quelle di «Persone per le rotte»,
 * GLS quello del Controllo giornaliero. Una lettura che non riesce finisce in `falliti` e i suoi numeri mancano: non sono zero.
 */
export const SETTIMANE_INDIETRO = 2, SETTIMANE_AVANTI = 6;

export type PeriodoAmazon = {
  /** domenica della settimana oppure AAAA-MM */ chiave: string; dal: string; al: string; stato: "finita" | "in corso" | "prevista";
  rotte: Quattro & { /** già fatte, nel periodo in corso */ fatte: number | null; /** la forchetta della previsione */ da: number | null; a: number | null; /** di quanto sbaglia di solito questa stima, in % */ errore: number | null; /** la stima viene da un anno fa: Amazon non ha ancora dato il forecast */ dalloStorico: boolean };
  /** rotte massime: il giorno più pieno, cioè i furgoni che servono; per più station si sommano le massime di ognuna */ massime: Quattro & { giorno: string | null };
  euro: Quattro & { /** quanto è già in fattura */ inFattura: number | null; tipo: "fattura" | "previsto" | "misto" | null };
  /** station con almeno un giorno chiuso che non ha ancora le rotte: il numero del totale è incompleto e non si confronta */ senza: string[];
  /** giorni del periodo per cui Amazon non ha ancora dato il forecast */ giorniSenza: number;
};
export type AmazonDi = { settimane: PeriodoAmazon[]; mesi: PeriodoAmazon[] };

const giorniTra = (dal: string, al: string) => { const o: string[] = []; for (let d = dal; d <= al; d = addGiorni(d, 1)) o.push(d); return o; };
const fineMese = (m: string) => addGiorni(`${meseSpostato(m, 1)}-01`, -1);
const annoPrima = (m: string) => `${Number(m.slice(0, 4)) - 1}${m.slice(4)}`;
const chiuso = (g: GiornoStorico | undefined, oggi: string) => !!g && g.rotte !== null && g.fonte !== "oggi" && g.data < oggi;

async function amazon(oggi: string) {
  const mese = oggi.slice(0, 7), questa = inizioSettimana(oggi);
  const primaDi = `${annoPrima(meseSpostato(mese, -2))}-01`;
  const [st, f, linee] = await Promise.all([
    storicoRotte(oggi),
    calcolaForecast(3, oggi, { conBacktest: false }),
    db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${primaDi}T00:00:00Z`) } }, _sum: { avere: true } }),
  ]);
  const euro = euroPer(linee.map((l) => ({ ds: dsAmazon(l.ds), data: l.data.toISOString().slice(0, 10), classe: l.classe, avere: Number(l._sum.avere ?? 0) })));
  const per = new Map(st.giorni.map((g) => [`${g.ds}|${g.data}`, g])), massime = new Map(storicoMassime(st.giorni, oggi, st.fatturatoFinoAl).map((m) => [`${m.ds}|${m.data}`, m]));
  const orizzonte = new Map<string, string>(); for (const g of st.giorni) if (g.uso != null && g.data > (orizzonte.get(g.ds) ?? "")) orizzonte.set(g.ds, g.data);
  const previsti = new Map(f.previsione.filter((p) => !p.soloSD).map((p) => [`${p.ds}|${p.settimana}`, p.totale]));
  const inFattura = (ds: string, al: string) => (st.fatturatoFinoAl[ds] ?? "") >= al;
  const pieno = (g: GiornoStorico | undefined) => { const u = g?.furgoni?.uso; return u ? u.next + u.mfn + u.same : null; };

  const di = (ds: readonly string[]): AmazonDi => {
    const c = prevediTipi(st.giorni, oggi, "chiusura", ds, DS_FATTURATO), d = prevediTipi(st.giorni, oggi, "dopo", ds, DS_FATTURATO);
    const avanti = guardaAvantiTipi(st.giorni, oggi, ds, c, d, SETTIMANE_AVANTI, SETTIMANE_INDIETRO + 1).settimane;
    // un giorno chiuso, con rotte previste, che non ha ancora le rotte vere: quella station manca
    const senzaDati = (dal: string, al: string) => ds.filter((s) => giorniTra(dal, al < oggi ? al : addGiorni(oggi, -1)).some((g) => { const x = per.get(`${s}|${g}`); return (x?.uso ?? 0) > 0 && !chiuso(x, oggi); }));
    const euroSett = (dom: string): { v: number | null; certo: number; tipi: Set<string> } => {
      const tipi = new Set<string>(); let certo = 0;
      const v = tutte(ds.map((s) => { if (inFattura(s, addGiorni(dom, 6))) { const x = euro.settimana.get(`${s}|${dom}`)?.alPari ?? 0; tipi.add("fattura"); certo += x; return x; } const p = previsti.get(`${s}|${dom}`); if (p != null) tipi.add("previsto"); return p ?? null; }));
      return { v, certo, tipi };
    };
    const tipo = (t: Set<string>) => (t.size === 2 ? "misto" as const : ([...t][0] as "fattura" | "previsto" | undefined) ?? null);
    const maxDi = (sab: string, campo: "rotte" | "uso") => tutte(ds.map((s) => massime.get(`${s}|${sab}`)?.[campo]));

    const settimane = avanti.map((w, i): PeriodoAmazon | null => {
      if (i === 0) return null; // serve solo come «settimana prima» della prima in vista
      const dal = w.domenica, al = addGiorni(dal, 6), k = i - (SETTIMANE_INDIETRO + 1), senza = k <= 0 ? senzaDati(dal, al) : [], prima = avanti[i - 1];
      const ora = k < 0 ? w.rotte : w.attese, p = k === 0 ? c : k === 1 ? d : null;
      const maxVera = maxDi(al, "rotte"), maxPrev = maxDi(al, "uso"), e = euroSett(dal), eAnno = tutte(ds.map((s) => euro.settimana.get(`${s}|${unAnnoFa(dal)}`)?.alPari));
      const giorno = ds.length === 1 ? giorniTra(dal, al).reduce<{ g: string; v: number } | null>((m, g) => { const v = pieno(per.get(`${ds[0]}|${g}`)); return v !== null && v > (m?.v ?? 0) ? { g, v } : m; }, null)?.g ?? null : null;
      return {
        chiave: dal, dal, al, stato: k < 0 ? "finita" : k === 0 ? "in corso" : "prevista",
        rotte: { ora, previste: w.forecastCompleto ? w.forecast : null, prima: k <= 0 ? prima.rotte : prima.attese, annoFa: w.annoFaRotte, fatte: k === 0 ? c.settimana.fatte : null, da: p?.settimana.da ?? null, a: p?.settimana.a ?? null, errore: p?.errore ?? null, dalloStorico: w.da === "storico" },
        massime: { ora: k < 0 ? maxVera : maxPrev, previste: maxPrev, prima: maxDi(addGiorni(al, -7), "rotte") ?? maxDi(addGiorni(al, -7), "uso"), annoFa: maxDi(unAnnoFa(al), "rotte"), giorno },
        euro: { ora: e.v === null || (k > 0 && !w.forecastCompleto) ? null : Math.round(e.v), previste: null, prima: euroSett(addGiorni(dal, -7)).v, annoFa: eAnno, inFattura: Math.round(e.certo), tipo: tipo(e.tipi) },
        senza, giorniSenza: 0,
      };
    }).filter((x): x is PeriodoAmazon => !!x);

    const rotteMese = (m: string) => {
      const gg = giorniTra(`${m}-01`, fineMese(m)); let ora = 0, previste = 0, fatte = 0, buchi = 0, n = 0;
      for (const g of gg) for (const s of ds) {
        const x = per.get(`${s}|${g}`); if (x?.uso != null) previste += x.uso;
        if (chiuso(x, oggi)) { ora += x!.rotte!; fatte += x!.rotte!; n++; continue; }
        const p = c.giorni.get(`${s}|${g}`) ?? d.giorni.get(`${s}|${g}`) ?? x?.uso;
        if (p != null) { ora += p; n++; } else if (g > (orizzonte.get(s) ?? "")) buchi++;
      }
      return { ora: n ? Math.round(ora) : null, previste: buchi || !previste ? null : Math.round(previste), fatte, giorniSenza: Math.ceil(buchi / ds.length) };
    };
    const veri = (m: string) => tutte(ds.map((s) => { let t = 0, n = 0; for (const g of giorniTra(`${m}-01`, fineMese(m))) { const x = per.get(`${s}|${g}`); if (chiuso(x, oggi)) { t += x!.rotte!; n++; } } return n ? t : null; }));
    const euroMese = (m: string) => {
      const vere = ds.map((s) => euro.mese.get(`${s}|${m}`)?.alPari ?? 0), stime = ds.map((s) => f.stima.find((x) => x.ds === s && x.mese === m));
      const certo = vere.reduce((a, x) => a + x, 0), previsto = stime.reduce((a, x) => a + (x?.previsto ?? 0), 0);
      return { v: certo + previsto || null, certo, giorni: Math.max(0, ...stime.map((x) => x?.giorniSenza ?? 0)), tipo: previsto > 0 ? (certo > 0 ? "misto" as const : "previsto" as const) : "fattura" as const };
    };
    const maxMese = (m: string, vere: boolean) => tutte(ds.map((s) => { const v = [...massime.values()].filter((x) => x.ds === s && x.data >= `${m}-01` && addGiorni(x.data, -6) <= fineMese(m)).map((x) => (vere ? x.rotte : x.rotte ?? x.uso)).filter((x): x is number => x !== null); return v.length ? Math.max(...v) : null; }));
    const mesi = [-1, 0, 1].map((k): PeriodoAmazon => {
      const m = meseSpostato(mese, k), p = meseSpostato(m, -1), a = annoPrima(m), r = rotteMese(m), e = euroMese(m), senza = k <= 0 ? senzaDati(`${m}-01`, fineMese(m)) : [];
      return {
        chiave: m, dal: `${m}-01`, al: fineMese(m), stato: k < 0 ? "finita" : k === 0 ? "in corso" : "prevista",
        rotte: { ora: r.ora, previste: r.previste, prima: k <= 0 ? veri(p) : rotteMese(p).ora, annoFa: veri(a), fatte: k === 0 ? r.fatte : null, da: null, a: null, errore: null, dalloStorico: false },
        massime: { ora: maxMese(m, k < 0), previste: null, prima: maxMese(p, false), annoFa: maxMese(a, true), giorno: null },
        euro: { ora: e.v === null ? null : Math.round(e.v), previste: null, prima: k === 1 ? euroMese(p).v : tutte(ds.map((s) => euro.mese.get(`${s}|${p}`)?.alPari)), annoFa: tutte(ds.map((s) => euro.mese.get(`${s}|${a}`)?.alPari)), inFattura: Math.round(e.certo), tipo: e.tipo },
        senza, giorniSenza: Math.max(r.giorniSenza, e.giorni),
      };
    });
    return { settimane, mesi };
  };
  const altro = [...euro.mese].filter(([k]) => k.endsWith(`|${mese}`)).reduce((a, [, x]) => a + x.altro, 0);
  return { questa, tutte: di(DS_FATTURATO), perDs: Object.fromEntries(DS_FATTURATO.map((s) => [s, di([s])])) as Record<string, AmazonDi>, fatturatoFinoAl: st.fatturatoFinoAl, incentiviMese: Math.round(altro) };
}

// ───────────────────────── GLS ─────────────────────────
type NumeriGls = { rotte: number; affidate: number; affidateRotta: number | null; stopConsegne: number | null; stopRitiri: number | null; ritiri: number; ritiriRotta: number | null; performance: number | null };
export type PeriodoGls = { chiave: string; dal: string; al: string; /** ultimo giorno con il mandato nel periodo */ finoAl: string; giorni: number; inCorso: boolean; previste: number | null; tutti: NumeriGls; mezzi: { gruppo: string; n: NumeriGls }[] };
type Vol = { rotte: number; affidate: number; ritiriAffidati: number; stopConsegne: number; stopRitiri: number; performance: number | null };
const numeri = (v: Vol): NumeriGls => { const r = (x: number) => (v.rotte ? x / v.rotte : null); return { rotte: v.rotte, affidate: v.affidate, affidateRotta: r(v.affidate), stopConsegne: r(v.stopConsegne), stopRitiri: r(v.stopRitiri), ritiri: v.ritiriAffidati, ritiriRotta: r(v.ritiriAffidati), performance: v.performance }; };
const lunedi = (d: string) => addGiorni(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));

async function gls(oggi: string) {
  const d = await datiControlloGls(oggi), ultimo = d.finoAl.mandato;
  if (!ultimo) return null;
  const lun = lunedi(ultimo), mese = ultimo.slice(0, 7), dalMese = `${meseSpostato(mese, -3)}-01`;
  const settimane = [3, 2, 1, 0].map((k) => ({ dal: addGiorni(lun, -7 * k), al: addGiorni(lun, -7 * k + 5) })), mesi = [3, 2, 1, 0].map((k) => { const m = meseSpostato(mese, -k); return { dal: `${m}-01`, al: fineMese(m) }; });
  const [tot, sanzioni, cons, rit, finoStampe] = await Promise.all([
    totaliPerMezzo(dalMese, ultimo),
    db.mandatoSanzione.findMany({ where: { societaCod: 91, data: { gte: `${meseSpostato(mese, -5)}-01` } }, select: { data: true, causale: true, totale: true } }),
    db.$queryRaw<{ data: string; da: number; fatte: number; point: number; motivi: Record<string, number> | null }[]>`
      select c.data, sum(c.esiti)::int as da, sum(c.consegnate)::int as fatte, coalesce(sum(c.point), 0)::int as point,
        (select jsonb_object_agg(k, n) from (select x.k, sum(x.v::int)::int as n from "GlsConsegneGiorno" y, jsonb_each_text(coalesce(y.motivi, '{}'::jsonb)) as x(k, v) where y.data = c.data group by x.k) z) as motivi
      from "GlsConsegneGiorno" c where c.data >= ${settimane[2].dal < `${mese}-01` ? settimane[2].dal : `${mese}-01`} group by c.data order by c.data`,
    db.$queryRaw<{ data: string; da: number; fatte: number; motivi: Record<string, number> | null }[]>`
      select c.data, sum(c.ritiri)::int as da, sum(c.fatti)::int as fatte,
        (select jsonb_object_agg(k, n) from (select x.k, sum(x.v::int)::int as n from "GlsRitiriZona" y, jsonb_each_text(coalesce(y.motivi, '{}'::jsonb)) as x(k, v) where y.data = c.data group by x.k) z) as motivi
      from "GlsRitiriZona" c where c.data >= ${settimane[2].dal < `${mese}-01` ? settimane[2].dal : `${mese}-01`} group by c.data order by c.data`,
    db.glsConsegneGiorno.aggregate({ _max: { data: true } }),
  ]);
  const periodo = (x: { dal: string; al: string }, chiave: string): PeriodoGls | null => {
    const righe = d.righe.filter((r: RigaGiorno) => r.data >= x.dal && r.data <= x.al), con = righe.filter((r) => r.haMandato && r.operativo);
    if (!con.length) return null;
    const r = riepilogo(righe), g = gruppiSommati(perMezzo(tot.filter((t) => t.data >= x.dal && t.data <= x.al)).values());
    // quanto GLS aveva previsto: solo nei giorni che hanno sia il forecast sia il mandato (il sabato il forecast non c'è)
    const conFc = con.filter((y) => y.fcast);
    return { chiave, ...x, finoAl: con[con.length - 1].data, giorni: r.giorniOperativi, inCorso: x.al > ultimo && con[con.length - 1].data === ultimo, previste: conFc.length === con.filter((y) => y.giorno !== "sab").length && r.fcast ? r.fcast : null, tutti: numeri(r), mezzi: g.map((m) => ({ gruppo: m.gruppo, n: numeri(m) })) };
  };
  const giornata = (dal: string, al: string) => {
    const c = cons.filter((x) => x.data >= dal && x.data <= al), r = rit.filter((x) => x.data >= dal && x.data <= al), s = (xs: { da: number; fatte: number }[], k: "da" | "fatte") => xs.reduce((a, x) => a + x[k], 0);
    return { dal, al, giorni: c.length, consegne: c.length ? { da: s(c, "da"), fatte: s(c, "fatte"), point: c.reduce((a, x) => a + x.point, 0), perche: inFila(sommaMotivi(c.map((x) => x.motivi)), MOTIVI_CONSEGNE) } : null, ritiri: r.length ? { da: s(r, "da"), fatte: s(r, "fatte"), perche: inFila(sommaMotivi(r.map((x) => x.motivi)), MOTIVI_RITIRI) } : null };
  };
  const g = finoStampe._max.data;
  return {
    finoAl: d.finoAl, settimane: settimane.map((x) => periodo(x, x.dal)).filter((x): x is PeriodoGls => !!x), mesi: mesi.map((x) => periodo(x, x.dal.slice(0, 7))).filter((x): x is PeriodoGls => !!x),
    penali: penaliPerMese(sanzioni.map((x) => ({ mese: x.data.slice(0, 7), causale: x.causale, quante: 1, euro: Number(x.totale) }))),
    giornata: g ? { ultimo: giornata(g, g), settimana: giornata(lunedi(g), g), scorsa: giornata(addGiorni(lunedi(g), -7), addGiorni(lunedi(g), -2)), mese: giornata(`${g.slice(0, 7)}-01`, g) } : null,
  };
}

// ───────────────────────── tutto insieme ─────────────────────────
const VERSIONE = "1";
async function pesanti(oggi: string) {
  const falliti: string[] = [];
  const prova = async <T,>(nome: string, f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { console.error(`[riunione] ${nome}`, e); falliti.push(nome); return null; } };
  const [a, pan, fab, std, g] = await Promise.all([prova("rotte e fatturato di Amazon", () => amazon(oggi)), prova("furgoni", () => datiPanoramica(oggi)), prova("persone", () => fabbisognoPersone(oggi)), prova("contratti dei somministrati", () => ultimaQueryStd()), prova("GLS", () => gls(oggi))]);
  const flotta = DS_FATTURATO.map((ds) => { const f = pan?.mezzi.flotta.find((x) => x.ds === ds); return { ds, ho: f?.disponibili ?? null, servono: f?.rottaMax ?? null }; });
  if (pan && flotta.some((f) => f.ho === null)) falliti.push("furgoni");
  const persone = fab?.stdLetto ? { perDs: fab.ds.map((d) => ({ ds: d.ds, inForza: d.inForza.sic + d.inForza.std, settimane: testeDs(d.righe) })), tutte: testeInsieme(fab.ds.map((d) => testeDs(d.righe))), fileAl: std?.versione ?? null } : null;
  if (fab && !fab.stdLetto) falliti.push("contratti dei somministrati");
  return { oggi, falliti: [...new Set(falliti)], amazon: a, flotta, persone, gls: g };
}

export async function datiRiunione(oggi = oggiRoma()) {
  const v = await versioneDati().catch(() => "senza");
  // riconsegne e decisioni cambiano mentre si è in riunione: si leggono ogni volta
  const [p, piano, decisioni] = await Promise.all([
    tieniSeCompleto(["riunione", VERSIONE, oggi, v], () => pesanti(oggi), (x) => !x.falliti.length, ["riunione"]),
    pianoRiconsegne().then((x) => x.righe).catch((e) => { console.error("[riunione] riconsegne", e); return null; }),
    db.decisioneRiunione.findMany({ orderBy: { createdAt: "desc" }, take: 80 }).catch((e) => { console.error("[riunione] decisioni", e); return null; }),
  ]);
  const massime = Object.fromEntries(DS_FATTURATO.map((ds) => [ds, (p.amazon?.perDs[ds]?.settimane ?? []).filter((w) => w.stato === "prevista").map((w) => ({ domenica: w.chiave, servono: w.massime.ora }))]));
  const elenco = decisioni?.map((d): Decisione => ({ id: d.id, appalto: d.appalto === "GLS" ? "GLS" : "AMAZON", settimana: d.settimana, testo: d.testo, chi: d.chi, entro: d.entro, stato: d.stato as StatoDecisione, nota: d.nota, da: d.creatoDa, il: d.createdAt.toISOString() })) ?? null;
  return { ...p, falliti: [...p.falliti, ...(piano ? [] : ["riconsegne dei furgoni"]), ...(elenco ? [] : ["decisioni scritte"])], furgoni: furgoniRiunione(p.flotta, piano ?? [], oggi, massime), conRiconsegne: !!piano, decisioni: elenco };
}
export type DatiRiunione = Awaited<ReturnType<typeof datiRiunione>>;
