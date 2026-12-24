import "server-only";
import { db } from "@/lib/db";
import { datiPanoramica } from "@/lib/panoramica";
import { oggiRoma } from "@/lib/portale-sync/server";
import { storicoRotte } from "@/lib/portale-sync/previsioneRotte";
import { datiTagli } from "@/lib/fatture/tagli";
import { storicoMassime } from "@/domain/forecast/previsioneRotte";
import { addGiorni } from "@/domain/forecast/settimane";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import { capacitaInsieme } from "@/domain/flotta/capacita";
import { GIORNI_ANNO_PRIMA, GIORNI_SETTIMANA_PRIMA, TOLLERANZA_FOTO, bastano, fotoCompleta, fotoDel, pezziCheServono, rotteSettimana, settimanaInVista, sommaIntera, tagliateSettimana, type Foto } from "@/domain/inizio";

/**
 * I numeri della pagina «In breve» (src/app/(app)/inizio). Nessun conto nuovo: rotte effettive dallo storico (fattura >
 * Harmony > giro), furgoni e persone di oggi dal Cruscotto, persone che servono da «Persone per le rotte»; in più i
 * confronti con la settimana prima e con un anno prima. I pezzi pesanti (panoramica, storico, tagli) sono già in cache.
 *
 * La foto del giorno (`FotoStation`) si scatta qui, alla prima lettura della giornata, e nel lavoro della notte: così tra
 * una settimana e tra un anno il sito sa quanti furgoni e quante persone c'erano. Si scrive solo se ogni station ha furgoni
 * e persone e se organico e somministrati si sono letti (`fotoCompleta`): una foto sbagliata è peggio di una foto che manca.
 * Una scorecard o un Conto economico che non si leggono non c'entrano: né con la foto, né con l'avviso in testa alla pagina.
 */
import { TIPI_ANDAMENTO, andamentoRotte, andamentoTipo, storicoPerTipo, type PuntoAndamento, type TipoAndamento } from "@/domain/inizioWidget";
export type DatiInizio = Awaited<ReturnType<typeof datiInizio>>;

async function scatta(oggi: string, righe: Foto[], gia: Foto[]): Promise<void> {
  const diverse = righe.filter((r) => { const g = gia.find((x) => x.ds === r.ds); return !g || (["attivi", "officina", "sostitutivi", "disponibili", "sic", "std"] as const).some((k) => g[k] !== r[k]); });
  await Promise.all(diverse.map(({ giorno, ds, ...numeri }) => db.fotoStation.upsert({ where: { giorno_ds: { giorno, ds } }, create: { giorno, ds, ...numeri }, update: numeri })));
}

/** Scatta la foto di oggi senza preparare la pagina: la chiama il lavoro della notte, per i giorni in cui nessuno entra. */
export async function fotografaOggi(oggi = oggiRoma()): Promise<number> {
  const righe = fotoDiOggi(oggi, await datiPanoramica(oggi));
  if (!righe.length) return 0;
  const gia = await db.fotoStation.findMany({ where: { giorno: oggi } });
  await scatta(oggi, righe, gia);
  return righe.length;
}

/** La foto di oggi, una riga per station; vuota se i numeri di oggi non sono completi. */
function fotoDiOggi(oggi: string, pan: Awaited<ReturnType<typeof datiPanoramica>>): Foto[] {
  const righe = pan.mezzi.flotta.filter((f) => DS_FATTURATO.includes(f.ds)).flatMap((f): Foto[] => {
    const p = pan.persone.perDs.find((x) => x.ds === f.ds);
    // un numero che manca non diventa zero: senza la sua riga la foto non è completa e non si scatta
    if (f.attivi === null || f.officina === null || f.sostitutivi === null || f.disponibili === null || !p || p.sic === null || p.std === null) return [];
    return [{ giorno: oggi, ds: f.ds, attivi: f.attivi, officina: f.officina, sostitutivi: f.sostitutivi, disponibili: f.disponibili, sic: p.sic, std: p.std }];
  });
  return fotoCompleta(righe, DS_FATTURATO, { organico: pan.persone.versioneOrganico, std: pan.persone.versioneStd }) ? righe : [];
}

export async function datiInizio(oggi = oggiRoma()) {
  const falliti: string[] = [];
  const prova = async <T,>(nome: string, f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch (e) { console.error(`[inizio] ${nome}`, e); falliti.push(nome); return null; } };
  const giornoSett = addGiorni(oggi, -GIORNI_SETTIMANA_PRIMA), giornoAnno = addGiorni(oggi, -GIORNI_ANNO_PRIMA);
  const [pan, storico, tagliFattura, foto, primaFoto] = await Promise.all([
    prova("furgoni e persone di oggi", () => datiPanoramica(oggi)),
    prova("rotte effettive", () => storicoRotte(oggi)),
    prova("rotte tagliate in fattura", () => datiTagli(null)),
    prova("foto dei giorni passati", () => db.fotoStation.findMany({ where: { OR: [{ giorno: oggi }, { giorno: { gte: addGiorni(giornoSett, -TOLLERANZA_FOTO), lte: giornoSett } }, { giorno: { gte: addGiorni(giornoAnno, -TOLLERANZA_FOTO), lte: giornoAnno } }] } })),
    prova("prima foto", () => db.fotoStation.findFirst({ orderBy: { giorno: "asc" }, select: { giorno: true } })),
  ]);
  if (pan) falliti.push(...pezziCheServono(pan.falliti));
  const ds = DS_FATTURATO;

  // ── rotte: la settimana in vista, contro forecast, settimana prima e un anno prima
  const giorni = storico?.giorni ?? [];
  const vista = settimanaInVista(giorni, oggi);
  const rotte = rotteSettimana(giorni, vista.domenica, oggi, ds);
  const fino = rotte.finoAl ?? addGiorni(vista.domenica, 6);
  // tagliate la mattina: in fattura dove la fattura c'è (dato ufficiale), altrimenti il riepilogo di Harmony
  const domSett = addGiorni(vista.domenica, -GIORNI_SETTIMANA_PRIMA), domAnno = addGiorni(vista.domenica, -GIORNI_ANNO_PRIMA);
  const harmony = await prova("rotte tagliate di Harmony", () => db.harmonyGiorno.findMany({ where: { data: { gte: domSett, lte: addGiorni(vista.domenica, 6) } }, select: { data: true, stazione: true, annullateAmzl: true } }));
  const tagli = new Map<string, number | null>();
  for (const h of harmony ?? []) { const k = `${dsAmazon(h.stazione)}|${h.data}`; if (h.annullateAmzl !== null) tagli.set(k, (tagli.get(k) ?? 0) + h.annullateAmzl); }
  // la fattura vince: un giorno in fattura ha sempre il dato (anche zero)
  const inFattura = new Map<string, number>();
  for (const r of tagliFattura?.righe ?? []) if (r.data >= domAnno) inFattura.set(`${r.ds}|${r.data}`, (inFattura.get(`${r.ds}|${r.data}`) ?? 0) + r.tagliate);
  for (const [k, v] of inFattura) tagli.set(k, v);
  const tagliDi = (d: string) => ({
    adesso: tagliateSettimana(tagli, vista.domenica, d, fino),
    settimanaPrima: tagliateSettimana(tagli, domSett, d, addGiorni(fino, -GIORNI_SETTIMANA_PRIMA)),
    annoPrima: tagliateSettimana(tagli, domAnno, d, addGiorni(fino, -GIORNI_ANNO_PRIMA)),
  });
  const tagliPerDs = ds.map((d) => ({ ds: d, ...tagliDi(d) }));
  const sommaTagli = (k: "adesso" | "settimanaPrima" | "annoPrima") => { const con = tagliPerDs.filter((t) => t[k].tagliate !== null); return { tagliate: con.length ? con.reduce((a, t) => a + t[k].tagliate!, 0) : null, station: con.length }; };

  // ── furgoni e persone: oggi dal Cruscotto, allora dalla foto
  const fotoOggi = pan ? fotoDiOggi(oggi, pan) : [];
  if (fotoOggi.length && foto) await prova("foto di oggi", () => scatta(oggi, fotoOggi, foto.filter((f) => f.giorno === oggi)));
  const vecchie = (foto ?? []).filter((f) => f.giorno !== oggi);
  // furgoni usciti nel giorno più pieno della stessa settimana di un anno fa: dalle fatture (rotta massima effettiva)
  const massime = storico ? storicoMassime(storico.giorni, oggi, storico.fatturatoFinoAl) : [];
  const sabatoAnno = addGiorni(addGiorni(vista.domenica, -GIORNI_ANNO_PRIMA), 6);
  const usatiAnno = (d: string) => massime.find((m) => m.ds === d && m.data === sabatoAnno)?.rotte ?? null;

  const furgoniPerDs = ds.map((d) => {
    const f = pan?.mezzi.flotta.find((x) => x.ds === d) ?? null;
    const ho = f?.disponibili ?? null, servono = f?.rottaMax ?? null;
    return {
      ds: d, disponibili: ho, attivi: f?.attivi ?? null, officina: f?.officina ?? null, servono, ...bastano(ho, servono),
      settimanaPrima: fotoDel(vecchie, d, giornoSett)?.disponibili ?? null, annoPrima: fotoDel(vecchie, d, giornoAnno)?.disponibili ?? null, usatiAnnoPrima: usatiAnno(d),
    };
  });
  const tot = <K extends string>(righe: Record<K, number | null>[], k: K) => sommaIntera(righe.map((r) => r[k]));
  const insieme = capacitaInsieme(furgoniPerDs);
  const furgoniTot = { disponibili: insieme.disponibili, servono: insieme.servono, attivi: tot(furgoniPerDs, "attivi"), officina: tot(furgoniPerDs, "officina"),
    settimanaPrima: tot(furgoniPerDs, "settimanaPrima"), annoPrima: tot(furgoniPerDs, "annoPrima"), usatiAnnoPrima: tot(furgoniPerDs, "usatiAnnoPrima") };

  // persone di un anno fa senza la foto: chi ha avuto una busta per quel mese di lavoro (`PersonaleMese`, dalle buste).
  // I dipendenti ci sono da dicembre 2025, i somministrati da gennaio 2026: un gruppo che in quel mese non ha nessuna
  // riga manca (null), non è zero; se il gruppo c'è ma la station non ha righe, lì erano zero.
  const meseAnno = giornoAnno.slice(0, 7);
  const lavoro = await prova("persone di un anno fa", () => db.personaleMese.findMany({ where: { mese: meseAnno, gruppo: { in: ["SIC", "STD"] } }, select: { station: true, gruppo: true, teste: true } }));
  const testeAnno = (d: string, gruppo: "SIC" | "STD"): number | null => {
    const delGruppo = (lavoro ?? []).filter((x) => x.gruppo === gruppo);
    return delGruppo.length ? delGruppo.filter((x) => dsAmazon(x.station) === d).reduce((a, x) => a + x.teste, 0) : null;
  };
  const personePerDs = ds.map((d) => {
    const p = pan?.persone.perDs.find((x) => x.ds === d) ?? null, m = pan?.persone.mancano.find((x) => x.ds === d) ?? null;
    const fs = fotoDel(vecchie, d, giornoSett), fa = fotoDel(vecchie, d, giornoAnno);
    return {
      ds: d, sic: p?.sic ?? null, std: p?.std ?? null, inForza: p?.inForza ?? null,
      servono: m?.necessari ?? null, mancano: m?.mancano ?? null, rinnovi: m && m.mancano !== null ? m.rinnovi : null, settimanaCheServe: m?.settimana ?? null,
      settimanaPrima: fs ? fs.sic + fs.std : null, annoPrima: fa ? fa.sic + fa.std : null, sicAnnoPrima: testeAnno(d, "SIC"), stdAnnoPrima: testeAnno(d, "STD"),
    };
  });
  const personeTot = { sic: tot(personePerDs, "sic"), std: tot(personePerDs, "std"), inForza: tot(personePerDs, "inForza"), servono: tot(personePerDs, "servono"), mancano: tot(personePerDs, "mancano"), rinnovi: tot(personePerDs, "rinnovi"),
    settimanaPrima: tot(personePerDs, "settimanaPrima"), annoPrima: tot(personePerDs, "annoPrima"), sicAnnoPrima: tot(personePerDs, "sicAnnoPrima"), stdAnnoPrima: tot(personePerDs, "stdAnnoPrima") };

  return {
    oggi, ds, falliti: [...new Set(falliti)],
    settimana: { domenica: vista.domenica, sabato: addGiorni(vista.domenica, 6), inCorso: vista.inCorso, finoAl: rotte.finoAl },
    rotte: { perDs: rotte.perDs.map((r) => ({ ...r, tagli: tagliPerDs.find((t) => t.ds === r.ds)! })), totale: { ...rotte.totale, tagli: { adesso: sommaTagli("adesso"), settimanaPrima: sommaTagli("settimanaPrima"), annoPrima: sommaTagli("annoPrima") } } },
    furgoni: { perDs: furgoniPerDs, totale: { ...furgoniTot, ...bastano(furgoniTot.disponibili, furgoniTot.servono) } },
    persone: { perDs: personePerDs, totale: personeTot, meseAnnoPrima: meseAnno },
    fotoDal: primaFoto?.giorno ?? (fotoOggi.length ? oggi : null), giornoSettimanaPrima: giornoSett, giornoAnnoPrima: giornoAnno,
    // il grafico di andamento: le ultime dodici settimane complete, per tutte le station e per ognuna (stessi conti delle rotte sopra)
    andamento: { tutte: andamentoRotte(giorni, oggi, ds), perDs: Object.fromEntries(ds.map((d) => [d, andamentoRotte(giorni, oggi, [d])])) as Record<string, PuntoAndamento[]> },
    // lo stesso grafico tipo per tipo (next, same day, SWA, cargo bike, Micro): ogni tipo ha la sua tariffa, e si confronta con sé stesso
    andamentoTipi: Object.fromEntries(TIPI_ANDAMENTO.map((t) => [t, { tutte: andamentoTipo(giorni, t, oggi, ds), perDs: Object.fromEntries(ds.map((d) => [d, andamentoTipo(giorni, t, oggi, [d])])) as Record<string, PuntoAndamento[]> }])) as Record<TipoAndamento, { tutte: PuntoAndamento[]; perDs: Record<string, PuntoAndamento[]> }>,
    // e la settimana in vista, tipo per tipo: per le frasi sotto il grafico (settimana prima, un anno fa)
    rotteTipi: Object.fromEntries(TIPI_ANDAMENTO.map((t) => { const x = rotteSettimana(storicoPerTipo(giorni, t), vista.domenica, oggi, ds); return [t, { perDs: x.perDs, totale: x.totale }]; })) as Record<TipoAndamento, Pick<ReturnType<typeof rotteSettimana>, "perDs" | "totale">>,
  };
}
