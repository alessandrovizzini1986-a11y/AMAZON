import "server-only";
import { db } from "@/lib/db";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { MINUTI_A_META } from "@/lib/tieniSeCompleto";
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
import { LETTURE } from "@/domain/cruscotto";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { addGiorni, inizioSettimana } from "@/domain/forecast/settimane";
import { prevediTipi, guardaAvantiTipi, settimanaInFattura, storicoMassime, TIPI_ROTTA, unAnnoFa, type GiornoStorico, type TipoRotta } from "@/domain/forecast/previsioneRotte";
import { baseAnnoPrima, provaAnnoPrima, type BaseAnnoPrima } from "@/domain/forecast/rotteMese";
import { meseSpostato } from "@/lib/mesi";
import { datiPenaliGls } from "@/lib/gls/penali";
import { attesoInTutto } from "@/domain/gls/penali";
import { euroPer, furgoniRiunione, penaliPerMese, testeDs, testeInsieme, tutte, type Decisione, type Quattro, type StatoDecisione } from "@/domain/riunione";

/**
 * Le letture della pagina «Riunione» (regole in `src/domain/riunione.ts`). Nessun conto nuovo: rotte e previsione sono quelle della
 * Panoramica, gli euro quelli del Forecast e delle fatture, i furgoni quelli di «In breve», le persone quelle di «Persone per le rotte»,
 * GLS quello del Controllo giornaliero. Una lettura che non riesce finisce in `falliti` e i suoi numeri mancano: non sono zero.
 */
export const SETTIMANE_INDIETRO = 2, SETTIMANE_AVANTI = 6;

type TipoDi = { ora: number | null; previste: number | null; annoFa: number | null };
export type PeriodoAmazon = {
  /** domenica della settimana oppure AAAA-MM */ chiave: string; dal: string; al: string; stato: "finita" | "in corso" | "prevista";
  rotte: Quattro & { /** già fatte, nel periodo in corso */ fatte: number | null; /** la forchetta della previsione */ da: number | null; a: number | null; /** di quanto sbaglia di solito questa stima, in % */ errore: number | null; /** la stima viene da un anno fa: Amazon non ha ancora dato il forecast */ dalloStorico: boolean };
  /** di cui: ogni tipo di rotta ha la sua tariffa e si confronta con sé stesso; null = non diviso (mesi) */
  tipi: Record<TipoRotta, TipoDi> | null;
  /** rotte massime: il giorno più pieno, cioè i furgoni che servono; per più station si sommano le massime di ognuna. `vere` = dalle fatture; altrimenti è il forecast */ massime: Quattro & { giorno: string | null; vere: boolean };
  euro: Quattro & { /** quanto è già in fattura */ inFattura: number | null; tipo: "fattura" | "previsto" | "misto" | null };
  /** station con almeno un giorno chiuso che non ha ancora le rotte: il numero è incompleto e non si confronta */ senza: string[];
  /** giorni del periodo per cui Amazon non ha ancora dato il forecast: il totale è un pezzo e non si confronta */ giorniSenza: number;
};
/** Un mese da qui in avanti (pagina Rotte previste): le stesse rotte del periodo, divise per tipo, e la stima dal solo anno prima. */
export type MeseAvanti = PeriodoAmazon & { perTipo: Record<TipoRotta, number> | null; base: { rotte: number | null; massima: number | null; nuovi: TipoRotta[]; annoFa: Record<TipoRotta, number | null>; fattori: Record<TipoRotta, number | null> | null } };
export type AmazonDi = { settimane: PeriodoAmazon[]; mesi: PeriodoAmazon[]; /** questo mese e i due dopo */ avanti: MeseAvanti[]; /** errore medio della stima dal solo anno prima */ prova: { errore: number | null; mesi: number } };

const giorniTra = (dal: string, al: string) => { const o: string[] = []; for (let d = dal; d <= al; d = addGiorni(d, 1)) o.push(d); return o; };
const fineMese = (m: string) => addGiorni(`${meseSpostato(m, 1)}-01`, -1);
const annoPrima = (m: string) => `${Number(m.slice(0, 4)) - 1}${m.slice(4)}`;
const chiuso = (g: GiornoStorico | undefined, oggi: string) => !!g && g.rotte !== null && g.fonte !== "oggi" && g.data < oggi;
const tondo = (x: number | null) => (x === null ? null : Math.round(x));

async function amazon(oggi: string) {
  const mese = oggi.slice(0, 7), questa = inizioSettimana(oggi);
  const primaDi = `${annoPrima(meseSpostato(mese, -2))}-01`;
  const [st, f, linee] = await Promise.all([
    storicoRotte(oggi),
    calcolaForecast(3, oggi, { conBacktest: false }),
    db.amazonInvoiceLine.groupBy({ by: ["ds", "data", "classe"], where: { data: { gte: new Date(`${primaDi}T00:00:00Z`) } }, _sum: { avere: true, quantita: true } }),
  ]);
  const righeEuro = linee.map((l) => ({ ds: dsAmazon(l.ds), data: l.data.toISOString().slice(0, 10), classe: l.classe, avere: Number(l._sum.avere ?? 0), quantita: l._sum.quantita ?? 0 }));
  const euro = euroPer(righeEuro);
  const per = new Map(st.giorni.map((g) => [`${g.ds}|${g.data}`, g])), massime = new Map(storicoMassime(st.giorni, oggi, st.fatturatoFinoAl).map((m) => [`${m.ds}|${m.data}`, m]));
  const orizzonte = new Map<string, string>(); for (const g of st.giorni) if (g.uso != null && g.data > (orizzonte.get(g.ds) ?? "")) orizzonte.set(g.ds, g.data);
  const previsti = new Map(f.previsione.filter((p) => !p.soloSD).map((p) => [`${p.ds}|${p.settimana}`, p.totale]));
  const giorniDi = (ds: string, dal: string, al: string) => giorniTra(dal, al).flatMap((d) => per.get(`${ds}|${d}`) ?? []);
  const inFattura = (ds: string, dom: string) => addGiorni(dom, 6) < oggi && settimanaInFattura(giorniDi(ds, dom, addGiorni(dom, 6)), addGiorni(dom, 6), st.fatturatoFinoAl[ds]);
  const furgoniPrevisti = (g: GiornoStorico | undefined) => { const u = g?.furgoni?.uso; return u ? u.next + u.mfn + u.same : null; };
  const furgoniVeri = (g: GiornoStorico | undefined) => { const u = g?.furgoniTipi; return u ? u.next + u.mfn + u.same : null; };
  // un giorno chiuso, con rotte previste, che non ha ancora le rotte vere: quella station manca
  const senzaDati = (ds: readonly string[], dal: string, al: string) => ds.filter((s) => giorniTra(dal, al < oggi ? al : addGiorni(oggi, -1)).some((g) => { const x = per.get(`${s}|${g}`); return (x?.uso ?? 0) > 0 && !chiuso(x, oggi); }));

  const guarda = (ds: readonly string[]) => {
    const c = prevediTipi(st.giorni, oggi, "chiusura", ds, DS_FATTURATO), d = prevediTipi(st.giorni, oggi, "dopo", ds, DS_FATTURATO);
    // le settimane in vista sono SETTIMANE_AVANTI; quelle dopo servono solo per i ritiri dei mesi più lontani
    const tutto = guardaAvantiTipi(st.giorni, oggi, ds, c, d, 11, SETTIMANE_INDIETRO + 1).settimane;
    return { c, d, avanti: tutto.slice(0, SETTIMANE_INDIETRO + SETTIMANE_AVANTI + 2), tutto };
  };
  const visto = new Map(DS_FATTURATO.map((s) => [s, guarda([s])])), insieme = guarda(DS_FATTURATO);

  // Amazon dà i ritiri (SWA) solo per un paio di settimane: dopo, il suo forecast non li ha. Le settimane li aggiungono già
  // (`guardaAvantiTipi`, da un anno fa); qui gli stessi ritiri si aggiungono ai giorni del mese, ai furgoni e agli euro, altrimenti
  // gennaio risulterebbe più piccolo delle sue settimane e a chi fa i ritiri sembrerebbe servire qualche furgone in meno.
  const ritiri = new Map<string, number>(), conRitiri = new Set<string>();
  const prezzoRitiro = (s: string) => { const r = righeEuro.filter((x) => x.ds === s && x.classe === "ND_SWA" && x.data >= addGiorni(oggi, -90)), q = r.reduce((a, x) => a + x.quantita, 0); return q ? r.reduce((a, x) => a + x.avere, 0) / q : 0; };
  for (const [s, v] of visto) for (const w of v.tutto) {
    const m = w.perTipo.mfn; if (w.domenica <= questa || m.da !== "storico" || !m.attese || !w.forecastCompleto) continue;
    const gg = giorniTra(w.domenica, addGiorni(w.domenica, 6)).filter((d) => (per.get(`${s}|${d}`)?.uso ?? 0) > 0), manca = m.attese - gg.reduce((a, d) => a + (per.get(`${s}|${d}`)?.tipi?.uso?.mfn ?? 0), 0);
    if (!gg.length || manca <= 0) continue;
    conRitiri.add(`${s}|${w.domenica}`); for (const d of gg) ritiri.set(`${s}|${d}`, manca / gg.length);
  }
  const ritiriTra = (s: string, dal: string, al: string) => giorniTra(dal, al).reduce((a, d) => a + (ritiri.get(`${s}|${d}`) ?? 0), 0);
  const piuPieno = (s: string, dal: string, al: string, che: "veri" | "previsti" | "misti") => giorniTra(dal, al).reduce<{ g: string; v: number } | null>((m, g) => {
    const x = per.get(`${s}|${g}`), p = furgoniPrevisti(x), prev = p === null ? null : p + (ritiri.get(`${s}|${g}`) ?? 0), v = che === "veri" ? furgoniVeri(x) : che === "previsti" ? prev : furgoniVeri(x) ?? prev;
    return v !== null && v > (m?.v ?? -1) ? { g, v } : m;
  }, null);

  const memoBasi = new Map<string, BaseAnnoPrima>();
  const baseDi = (s: string, m: string) => memoBasi.get(`${s}|${m}`) ?? memoBasi.set(`${s}|${m}`, baseAnnoPrima(st.giorni, oggi, s, m)).get(`${s}|${m}`)!;

  const di = (ds: readonly string[], { c, d, avanti }: ReturnType<typeof guarda>): AmazonDi => {
    const euroSett = (dom: string): { v: number | null; certo: number; tipi: Set<string> } => {
      const tipi = new Set<string>(); let certo = 0;
      const v = tutte(ds.map((s) => {
        if (inFattura(s, dom)) { const x = euro.settimana.get(`${s}|${dom}`)?.alPari ?? 0; tipi.add("fattura"); certo += x; return x; }
        const p = previsti.get(`${s}|${dom}`); if (p == null) return null;
        tipi.add("previsto"); return p + ritiriTra(s, dom, addGiorni(dom, 6)) * prezzoRitiro(s);
      }));
      return { v, certo, tipi };
    };
    const tipo = (t: Set<string>) => (t.size === 2 ? "misto" as const : ([...t][0] as "fattura" | "previsto" | undefined) ?? null);
    const maxVera = (dom: string) => tutte(ds.map((s) => massime.get(`${s}|${addGiorni(dom, 6)}`)?.rotte));
    const maxPrevista = (dom: string) => tutte(ds.map((s) => (massime.get(`${s}|${addGiorni(dom, 6)}`)?.uso == null ? null : tondo(piuPieno(s, dom, addGiorni(dom, 6), "previsti")?.v ?? null))));
    // oltre la prossima settimana il totale è la somma delle station, così la riga «Tutte» torna con la colonna
    const attese = (i: number) => { const w = avanti[i], k = i - (SETTIMANE_INDIETRO + 1); return k > 1 && ds.length > 1 ? tutte(ds.map((s) => visto.get(s)!.avanti[i].attese)) : w.attese; };

    const settimane = avanti.map((w, i): PeriodoAmazon | null => {
      if (i === 0) return null; // serve solo come «settimana prima» della prima in vista
      const dal = w.domenica, al = addGiorni(dal, 6), k = i - (SETTIMANE_INDIETRO + 1), prima = avanti[i - 1], domPrima = prima.domenica, senza = k <= 0 ? senzaDati(ds, dal, al) : [], primaMonca = senzaDati(ds, domPrima, addGiorni(domPrima, 6)).length > 0;
      const p = k === 0 ? c : k === 1 ? d : null, vera = maxVera(dal), prevista = maxPrevista(dal), e = euroSett(dal), stimati = ds.some((s) => conRitiri.has(`${s}|${dal}`)), completo = k <= 0 || w.forecastCompleto;
      const tipoDi = (t: TipoRotta): TipoDi => { const x = w.perTipo[t]; return { ora: k < 0 ? x.rotte : k > 1 && ds.length > 1 ? tutte(ds.map((s) => visto.get(s)!.avanti[i].perTipo[t].attese)) : x.attese, previste: x.forecastCompleto && x.da !== "storico" ? x.forecast : null, annoFa: x.annoFaRotte }; };
      return {
        chiave: dal, dal, al, stato: k < 0 ? "finita" : k === 0 ? "in corso" : "prevista",
        rotte: { ora: k < 0 ? w.rotte : attese(i), previste: w.forecastCompleto && !stimati ? w.forecast : null, prima: primaMonca && k <= 1 ? null : k <= 0 ? prima.rotte : attese(i - 1), annoFa: w.annoFaRotte, fatte: k === 0 ? c.settimana.fatte : null, da: p?.settimana.da ?? null, a: p?.settimana.a ?? null, errore: p?.errore ?? null, dalloStorico: w.da === "storico" },
        tipi: { next: tipoDi("next"), same: tipoDi("same"), mfn: tipoDi("mfn") },
        massime: { ora: k < 0 ? vera ?? prevista : prevista, previste: stimati ? null : prevista, prima: maxVera(domPrima) ?? maxPrevista(domPrima), annoFa: maxVera(unAnnoFa(dal)), vere: k < 0 && vera !== null, giorno: ds.length === 1 ? piuPieno(ds[0], dal, al, k < 0 && vera !== null ? "veri" : "previsti")?.g ?? null : null },
        euro: { ora: completo ? tondo(e.v) : null, previste: null, prima: tondo(euroSett(domPrima).v), annoFa: tutte(ds.map((s) => euro.settimana.get(`${s}|${unAnnoFa(dal)}`)?.alPari)), inFattura: Math.round(e.certo), tipo: tipo(e.tipi) },
        senza, giorniSenza: 0,
      };
    }).filter((x): x is PeriodoAmazon => !!x);

    const rotteMese = (m: string) => {
      const gg = giorniTra(`${m}-01`, fineMese(m)); let ora = 0, previste = 0, fatte = 0, n = 0, stimati = false; const buchi = new Set<string>();
      for (const g of gg) for (const s of ds) {
        const x = per.get(`${s}|${g}`), extra = ritiri.get(`${s}|${g}`) ?? 0; if (x?.uso != null) previste += x.uso; if (extra) stimati = true;
        if (chiuso(x, oggi)) { ora += x!.rotte!; fatte += x!.rotte!; n++; continue; }
        const p = c.giorni.get(`${s}|${g}`) ?? d.giorni.get(`${s}|${g}`) ?? x?.uso;
        if (p != null) { ora += p + extra; n++; } else if (g > (orizzonte.get(s) ?? "")) buchi.add(g);
      }
      return { ora: n ? Math.round(ora) : null, previste: buchi.size || !previste || stimati ? null : Math.round(previste), fatte, buchi: buchi.size };
    };
    // le stesse rotte di `rotteMese`, un tipo alla volta
    const tipiMese = (m: string) => {
      const o: Record<TipoRotta, number> = { next: 0, same: 0, mfn: 0 };
      for (const g of giorniTra(`${m}-01`, fineMese(m))) for (const s of ds) {
        const k = `${s}|${g}`, x = per.get(k), p = c.giorni.has(k) ? c : d.giorni.has(k) ? d : null;
        for (const t of TIPI_ROTTA) o[t] += chiuso(x, oggi) ? x!.rotteTipi?.[t] ?? 0 : p ? p.perTipo[t].giorni.get(k) ?? 0 : x?.tipi?.uso?.[t] ?? 0;
        if (!chiuso(x, oggi)) o.mfn += ritiri.get(k) ?? 0;
      }
      return o;
    };
    const veri = (m: string) => (senzaDati(ds, `${m}-01`, fineMese(m)).length ? null : tondo(tutte(ds.map((s) => { const xs = giorniDi(s, `${m}-01`, fineMese(m)).filter((x) => chiuso(x, oggi)); return xs.length ? xs.reduce((a, x) => a + x.rotte!, 0) : null; }))));
    const euroMese = (m: string) => {
      const vere = ds.map((s) => euro.mese.get(`${s}|${m}`)?.alPari ?? 0), stime = ds.map((s) => f.stima.find((x) => x.ds === s && x.mese === m));
      const certo = vere.reduce((a, x) => a + x, 0), previsto = stime.reduce((a, x) => a + (x?.previsto ?? 0), 0) + ds.reduce((a, s) => a + ritiriTra(s, `${m}-01`, fineMese(m)) * prezzoRitiro(s), 0);
      return { v: certo + previsto || null, certo, buchi: Math.max(0, ...stime.map((x) => x?.giorniSenza ?? 0)), tipo: previsto > 0 ? (certo > 0 ? "misto" as const : "previsto" as const) : "fattura" as const };
    };
    // il giorno più pieno del mese si cerca tra i giorni del mese: una settimana a cavallo porterebbe il picco di un altro mese
    const maxMese = (m: string) => tutte(ds.map((s) => tondo(piuPieno(s, `${m}-01`, fineMese(m), "misti")?.v ?? null)));
    const tuttoInFattura = (m: string) => ds.every((s) => settimanaInFattura(giorniDi(s, `${m}-01`, fineMese(m)), fineMese(m), st.fatturatoFinoAl[s]));
    const periodoMese = (k: number): PeriodoAmazon => {
      const m = meseSpostato(mese, k), p = meseSpostato(m, -1), a = annoPrima(m), r = rotteMese(m), e = euroMese(m), buchi = Math.max(r.buchi, e.buchi), intero = buchi <= 1; // un giorno solo che manca (di solito una domenica) non cambia il confronto
      return {
        chiave: m, dal: `${m}-01`, al: fineMese(m), stato: k < 0 ? "finita" : k === 0 ? "in corso" : "prevista",
        rotte: { ora: r.ora, previste: r.previste, prima: !intero ? null : k <= 0 ? veri(p) : rotteMese(p).ora, annoFa: intero ? veri(a) : null, fatte: k === 0 ? r.fatte : null, da: null, a: null, errore: null, dalloStorico: false },
        tipi: null,
        massime: { ora: maxMese(m), previste: null, prima: maxMese(p), annoFa: maxMese(a), giorno: ds.length === 1 ? piuPieno(ds[0], `${m}-01`, fineMese(m), "misti")?.g ?? null : null, vere: k < 0 && tuttoInFattura(m) },
        euro: { ora: tondo(e.v), previste: null, prima: intero ? tondo(euroMese(p).v) : null, annoFa: intero ? tutte(ds.map((s) => euro.mese.get(`${s}|${a}`)?.alPari)) : null, inFattura: Math.round(e.certo), tipo: e.tipo },
        senza: k <= 0 ? senzaDati(ds, `${m}-01`, fineMese(m)) : [], giorniSenza: buchi,
      };
    };
    const mesi = [-1, 0, 1].map(periodoMese);
    const avantiMesi = [0, 1, 2].map((k): MeseAvanti => {
      const p = k < 2 ? mesi[k + 1] : periodoMese(k), t = tipiMese(p.chiave), basi = ds.map((s) => baseDi(s, p.chiave));
      // il totale di pagina è già arrotondato: le Next prendono la rotta che resta, così i tre tipi sommati lo danno sempre
      const same = Math.round(t.same), mfn = Math.round(t.mfn), somma = (f: (b: BaseAnnoPrima) => number | null) => tutte(basi.map(f));
      const annoFa = { next: somma((b) => b.tipi.next.annoFa), same: somma((b) => b.tipi.same.annoFa), mfn: somma((b) => b.tipi.mfn.annoFa) };
      return { ...p, perTipo: p.rotte.ora === null ? null : { next: p.rotte.ora - same - mfn, same, mfn }, base: { rotte: somma((b) => b.rotte), massima: somma((b) => b.massima), nuovi: [...new Set(basi.flatMap((b) => b.nuovi))], annoFa, fattori: ds.length === 1 ? { next: basi[0].tipi.next.fattore, same: basi[0].tipi.same.fattore, mfn: basi[0].tipi.mfn.fattore } : null } };
    });
    return { settimane, mesi, avanti: avantiMesi, prova: provaAnnoPrima(st.giorni, oggi, ds) };
  };
  const altro = [...euro.mese].filter(([k]) => k.endsWith(`|${mese}`)).reduce((a, [, x]) => a + x.altro, 0);
  return { questa, tutte: di(DS_FATTURATO, insieme), perDs: Object.fromEntries(DS_FATTURATO.map((s) => [s, di([s], visto.get(s)!)])) as Record<string, AmazonDi>, fatturatoFinoAl: st.fatturatoFinoAl, incentiviMese: Math.round(altro) };
}

/** Lo stesso conto serve alla Riunione e a Rotte previste: resta nella memoria del server finché i dati non cambiano, al massimo un'ora. */
let ultimoAmazon: { chiave: string; fino: number; dati: ReturnType<typeof amazon> } | null = null;
export async function amazonTenuto(oggi = oggiRoma()): ReturnType<typeof amazon> {
  const v = await versioneDati(), chiave = `${oggi}|${v}`;
  if (ultimoAmazon && ultimoAmazon.chiave === chiave && ultimoAmazon.fino > Date.now()) return ultimoAmazon.dati;
  const questo = { chiave, fino: Date.now() + (v ? CACHE_MAX_SECONDI * 1000 : MINUTI_A_META * 60_000), dati: amazon(oggi) };
  ultimoAmazon = questo;
  questo.dati.catch(() => { if (ultimoAmazon === questo) ultimoAmazon = null; });
  return questo.dati;
}

// ───────────────────────── GLS ─────────────────────────
type NumeriGls = { rotte: number; affidate: number; affidateRotta: number | null; stopConsegne: number | null; stopRitiri: number | null; ritiri: number; ritiriRotta: number | null; performance: number | null };
export type PeriodoGls = { chiave: string; dal: string; al: string; /** ultimo giorno con il mandato nel periodo */ finoAl: string; giorni: number; /** è la settimana (o il mese) di oggi */ inCorso: boolean; /** è la settimana prima di quella di oggi */ scorsa: boolean; /** per la settimana in corso: gli stessi giorni della settimana prima (il sabato le rotte sono meno della metà) */ primaStessi: { giorni: number; tutti: NumeriGls; mezzi: { gruppo: string; n: NumeriGls }[] } | null; previste: number | null; tutti: NumeriGls; mezzi: { gruppo: string; n: NumeriGls }[] };
type Vol = { rotte: number; affidate: number; ritiriAffidati: number; stopConsegne: number; stopRitiri: number; performance: number | null };
const numeri = (v: Vol): NumeriGls => { const r = (x: number) => (v.rotte ? x / v.rotte : null); return { rotte: v.rotte, affidate: v.affidate, affidateRotta: r(v.affidate), stopConsegne: r(v.stopConsegne), stopRitiri: r(v.stopRitiri), ritiri: v.ritiriAffidati, ritiriRotta: r(v.ritiriAffidati), performance: v.performance }; };
const lunedi = (d: string) => addGiorni(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));

async function gls(oggi: string) {
  const d = await datiControlloGls(oggi), ultimo = d.finoAl.mandato;
  if (!ultimo) return null;
  const lun = lunedi(ultimo), mese = ultimo.slice(0, 7), dalMese = `${meseSpostato(mese, -3)}-01`;
  const settimane = [3, 2, 1, 0].map((k) => ({ dal: addGiorni(lun, -7 * k), al: addGiorni(lun, -7 * k + 5) })), mesi = [3, 2, 1, 0].map((k) => { const m = meseSpostato(mese, -k); return { dal: `${m}-01`, al: fineMese(m) }; });
  const g = (await db.glsConsegneGiorno.aggregate({ _max: { data: true } }))._max.data, meseStampe = `${(g ?? ultimo).slice(0, 7)}-01`, settStampe = addGiorni(lunedi(g ?? ultimo), -7), daStampe = settStampe < meseStampe ? settStampe : meseStampe;
  const [stima, tot, sanzioni, cons, rit] = await Promise.all([
    // se non si legge la riunione resta in piedi: manca solo la frase sulla stima
    datiPenaliGls().then((x) => x.stima && { alGiorno: x.stima.alGiorno, daArrivare: attesoInTutto(x.stima) }).catch((e) => { console.error("[riunione] penali GLS", e); return undefined; }),
    totaliPerMezzo(dalMese, ultimo),
    db.mandatoSanzione.findMany({ where: { societaCod: 91, data: { gte: `${meseSpostato(mese, -5)}-01` } }, select: { data: true, causale: true, totale: true } }),
    db.$queryRaw<{ data: string; da: number; fatte: number; point: number; motivi: Record<string, number> | null }[]>`
      select c.data, sum(c.esiti)::int as da, sum(c.consegnate)::int as fatte, coalesce(sum(c.point), 0)::int as point,
        (select jsonb_object_agg(k, n) from (select x.k, sum(x.v::int)::int as n from "GlsConsegneGiorno" y, jsonb_each_text(coalesce(y.motivi, '{}'::jsonb)) as x(k, v) where y.data = c.data group by x.k) z) as motivi
      from "GlsConsegneGiorno" c where c.data >= ${daStampe} group by c.data order by c.data`,
    db.$queryRaw<{ data: string; da: number; fatte: number; motivi: Record<string, number> | null }[]>`
      select c.data, sum(c.ritiri)::int as da, sum(c.fatti)::int as fatte,
        (select jsonb_object_agg(k, n) from (select x.k, sum(x.v::int)::int as n from "GlsRitiriZona" y, jsonb_each_text(coalesce(y.motivi, '{}'::jsonb)) as x(k, v) where y.data = c.data group by x.k) z) as motivi
      from "GlsRitiriZona" c where c.data >= ${daStampe} group by c.data order by c.data`,
  ]);
  const periodo = (x: { dal: string; al: string }, chiave: string): PeriodoGls | null => {
    const righe = d.righe.filter((r: RigaGiorno) => r.data >= x.dal && r.data <= x.al), con = righe.filter((r) => r.haMandato && r.operativo);
    if (!con.length) return null;
    const r = riepilogo(righe), g = gruppiSommati(perMezzo(tot.filter((t) => t.data >= x.dal && t.data <= x.al)).values());
    // quanto GLS aveva previsto: solo nei giorni che hanno sia il forecast sia il mandato (il sabato il forecast non c'è)
    const conFc = con.filter((y) => y.fcast);
    const mesile = chiave.length === 7, inCorso = mesile ? chiave === oggi.slice(0, 7) : x.dal === lunedi(oggi), finoAl = con[con.length - 1].data;
    let primaStessi: PeriodoGls["primaStessi"] = null;
    if (inCorso && !mesile) { const da = addGiorni(x.dal, -7), a = addGiorni(finoAl, -7), rr = d.righe.filter((y: RigaGiorno) => y.data >= da && y.data <= a), q = riepilogo(rr); if (q.giorniOperativi) primaStessi = { giorni: q.giorniOperativi, tutti: numeri(q), mezzi: gruppiSommati(perMezzo(tot.filter((y) => y.data >= da && y.data <= a)).values()).map((m) => ({ gruppo: m.gruppo, n: numeri(m) })) }; }
    return { chiave, ...x, finoAl, giorni: r.giorniOperativi, inCorso, scorsa: !mesile && x.dal === addGiorni(lunedi(oggi), -7), primaStessi, previste: conFc.length === con.filter((y) => y.giorno !== "sab").length && r.fcast ? r.fcast : null, tutti: numeri(r), mezzi: g.map((m) => ({ gruppo: m.gruppo, n: numeri(m) })) };
  };
  const giornata = (dal: string, al: string) => {
    const c = cons.filter((x) => x.data >= dal && x.data <= al), r = rit.filter((x) => x.data >= dal && x.data <= al), s = (xs: { da: number; fatte: number }[], k: "da" | "fatte") => xs.reduce((a, x) => a + x[k], 0);
    return { dal, al, giorni: c.length, consegne: c.length ? { da: s(c, "da"), fatte: s(c, "fatte"), point: c.reduce((a, x) => a + x.point, 0), perche: inFila(sommaMotivi(c.map((x) => x.motivi)), MOTIVI_CONSEGNE) } : null, ritiri: r.length ? { da: s(r, "da"), fatte: s(r, "fatte"), perche: inFila(sommaMotivi(r.map((x) => x.motivi)), MOTIVI_RITIRI) } : null };
  };
  return {
    finoAl: d.finoAl, settimane: settimane.map((x) => periodo(x, x.dal)).filter((x): x is PeriodoGls => !!x), mesi: mesi.map((x) => periodo(x, x.dal.slice(0, 7))).filter((x): x is PeriodoGls => !!x),
    stimaPenali: stima ?? null, senzaStima: stima === undefined, penali: penaliPerMese(sanzioni.map((x) => ({ mese: x.data.slice(0, 7), causale: x.causale, quante: 1, euro: Number(x.totale) }))),
    giornata: g ? { ultimo: giornata(g, g), settimana: giornata(lunedi(g), g), prima: giornata(addGiorni(lunedi(g), -7), addGiorni(lunedi(g), -2)), mese: giornata(`${g.slice(0, 7)}-01`, g), /** la settimana dell'ultima stampa è quella di oggi, o quella prima? */ settimanaDiOggi: lunedi(g) === lunedi(oggi), unaIndietro: lunedi(g) === addGiorni(lunedi(oggi), -7) } : null,
  };
}

// ───────────────────────── tutto insieme ─────────────────────────
async function pesanti(oggi: string) {
  const falliti: string[] = [];
  const prova = async <T,>(nome: string, f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { console.error(`[riunione] ${nome}`, e); falliti.push(nome); return null; } };
  const [a, pan, fab, std, g] = await Promise.all([prova("rotte e fatturato di Amazon", () => amazonTenuto(oggi)), prova("furgoni", () => datiPanoramica(oggi)), prova("persone", () => fabbisognoPersone(oggi)), prova("contratti dei somministrati", () => ultimaQueryStd()), prova("GLS", () => gls(oggi))]);
  const flotta = DS_FATTURATO.map((ds) => { const f = pan?.mezzi.flotta.find((x) => x.ds === ds); return { ds, ho: f?.disponibili ?? null, servono: f?.rottaMax ?? null }; });
  // la panoramica non lancia errori: dice da sé cosa non è riuscita a leggere
  if (g?.senzaStima) falliti.push("stima delle penali di GLS");
  if (pan) falliti.push(...pan.falliti.filter((x) => x === LETTURE.furgoni || x === LETTURE.forecast));
  const persone = fab?.stdLetto ? { perDs: fab.ds.map((d) => ({ ds: d.ds, inForza: d.inForza.sic + d.inForza.std, settimane: testeDs(d.righe) })), tutte: testeInsieme(fab.ds.map((d) => testeDs(d.righe))), fileAl: std?.versione ?? null } : null;
  if (fab && !fab.stdLetto) falliti.push(LETTURE.std);
  return { oggi, falliti: [...new Set(falliti)], amazon: a, flotta, persone, gls: g };
}

/**
 * I conti pesanti restano nella memoria del server finché i dati non cambiano (al massimo un'ora; tre minuti se qualcosa non si è
 * letto). Non in `unstable_cache`: chi ci sta dentro non rilegge le copie già pronte di storico, forecast, panoramica e persone,
 * e rifarebbe tutto dal database.
 */
let ultima: { chiave: string; fino: number; dati: ReturnType<typeof pesanti> } | null = null;
function tenuti(oggi: string, v: string): ReturnType<typeof pesanti> {
  const chiave = `${oggi}|${v}`;
  if (ultima && ultima.chiave === chiave && ultima.fino > Date.now()) return ultima.dati;
  const questa = { chiave, fino: Date.now() + CACHE_MAX_SECONDI * 1000, dati: pesanti(oggi) };
  ultima = questa;
  questa.dati.then((x) => { if (x.falliti.length || !v) questa.fino = Date.now() + MINUTI_A_META * 60_000; }, () => { if (ultima === questa) ultima = null; });
  return questa.dati;
}

export async function datiRiunione(oggi = oggiRoma()) {
  const v = await versioneDati();
  // riconsegne e decisioni cambiano mentre si è in riunione: si leggono ogni volta
  const [p, piano, decisioni] = await Promise.all([
    tenuti(oggi, v),
    pianoRiconsegne().then((x) => x.righe).catch((e) => { console.error("[riunione] riconsegne", e); return null; }),
    db.decisioneRiunione.findMany({ where: { OR: [{ stato: "APERTA" }, { settimana: { gte: addGiorni(inizioSettimana(oggi), -7) } }, { chiusaIl: { gte: new Date(`${addGiorni(oggi, -8)}T00:00:00Z`) } }] }, orderBy: { createdAt: "desc" } }).catch((e) => { console.error("[riunione] decisioni", e); return null; }),
  ]);
  const massime = Object.fromEntries(DS_FATTURATO.map((ds) => [ds, (p.amazon?.perDs[ds]?.settimane ?? []).filter((w) => w.stato === "prevista").map((w) => ({ domenica: w.chiave, servono: w.massime.ora }))]));
  const elenco = decisioni?.map((d): Decisione => ({ id: d.id, appalto: d.appalto === "GLS" ? "GLS" : "AMAZON", settimana: d.settimana, testo: d.testo, chi: d.chi, entro: d.entro, stato: d.stato as StatoDecisione, chiusaIl: d.chiusaIl ? d.chiusaIl.toISOString().slice(0, 10) : null })) ?? null;
  return { ...p, falliti: [...p.falliti, ...(piano ? [] : ["furgoni da restituire"]), ...(elenco ? [] : ["decisioni scritte"])], furgoni: furgoniRiunione(p.flotta, piano ?? [], oggi, massime), conRiconsegne: !!piano, decisioni: elenco };
}
export type DatiRiunione = Awaited<ReturnType<typeof datiRiunione>>;
