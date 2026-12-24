/**
 * Sintesi di Presenze Amazon → Archivio file (titolare 18/12/2026: prima i numeri, il resto si apre). Regole pure, senza letture:
 * tutto si ricava da quello che la pagina ha già (registro dei file del mese, archivio di questo PC, giorni letti dal giro
 * del portale). La griglia «Cosa c'è e cosa manca» e i numeri in testa escono dalla stessa funzione: non possono dire due
 * cose diverse. Un dato che non c'è resta null (si scrive «—»), mai zero.
 */
import type { CoperturaMese } from "@/domain/presenze/csvAddetti";

/** Riga del registro dei file sul sito (tabella dei file delle presenze), già filtrata sul mese scelto. */
export type FileRegistrato = { tipo: string; station: string; giorno: number; caricatoIl: string };
/** File dell'archivio di questo PC: bastano i campi che dicono cosa copre. */
export type FileArchivio = {
  hash: string; nome: string; caricatoIl: string; kind: string; station?: string; tipo?: string;
  /** mesi coperti «AAAA-MM» */ mesi: string[];
  /** CSV Amazon: station e giorno delle righe */ giorniFlex?: { station: string; data: string }[];
};

/** Un giorno di una station: c'è il CSV, i pacchi li ha letti il giro del portale (il CSV non serve), oppure non c'è niente. */
export type StatoGiorno = "csv" | "portale" | "manca";
/** Un file del mese (tracking SIC, tracking STD, Zucchetti): c'è o manca; `locale` = è su questo PC. */
export type Spunta = { ok: boolean; quando: string | null; locale: boolean };
export type RigaGriglia = { st: string; giorni: StatoGiorno[]; sic: Spunta; std: Spunta; zuc: Spunta };

export const giorniNelMese = (mese: string) => { const [a, m] = mese.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };

/**
 * Quanti giorni del mese sono già passati: dal primo a ieri, o tutto il mese se è finito; zero se il mese non è cominciato.
 * È la stessa regola dei «giorni attesi» della copertura del giro (`ultimoAtteso`), contata sul giorno di Roma dal server.
 */
export const giorniPassati = (portale: Pick<CoperturaMese, "ultimoAtteso">) => (portale.ultimoAtteso ? Number(portale.ultimoAtteso.slice(8)) : 0);

/**
 * La griglia del mese, una riga per station. Giorno: «csv» se c'è il CSV Amazon (nel registro del sito o su questo PC),
 * altrimenti «portale» se il giro ha già letto i pacchi di quel giorno, altrimenti «manca». Tracking e Zucchetti: prima il
 * file di questo PC che copre il mese, poi quello segnato nel registro del sito.
 */
export function grigliaMese(mese: string, registrati: FileRegistrato[], locali: FileArchivio[], portale: Pick<CoperturaMese, "station">, stations: readonly string[]): RigaGriglia[] {
  const nGiorni = giorniNelMese(mese);
  const flex = new Set<string>();
  for (const r of registrati) if (r.tipo === "FLEX_CSV") flex.add(`${r.station}|${r.giorno}`);
  for (const f of locali) for (const g of f.giorniFlex ?? []) if (g.data.startsWith(mese)) flex.add(`${g.station}|${Number(g.data.slice(8))}`);
  const spunta = (st: string, tipo: string): Spunta => {
    const loc = locali.find((f) => f.station === st && f.mesi.includes(mese) && (tipo === "ZUCCHETTI" ? f.kind === "ZUCCHETTI" : f.kind === "TRACKING" && `TRACKING_${f.tipo}` === tipo));
    const srv = registrati.find((r) => r.station === st && r.tipo === tipo);
    return loc ? { ok: true, quando: loc.caricatoIl, locale: true } : srv ? { ok: true, quando: srv.caricatoIl, locale: false } : { ok: false, quando: null, locale: false };
  };
  return stations.map((st) => {
    const coperti = new Set(portale.station.find((p) => p.stazione === st)?.coperti ?? []);
    return {
      st,
      giorni: Array.from({ length: nGiorni }, (_, i): StatoGiorno => (flex.has(`${st}|${i + 1}`) ? "csv" : coperti.has(i + 1) ? "portale" : "manca")),
      sic: spunta(st, "TRACKING_SIC"), std: spunta(st, "TRACKING_STD"), zuc: spunta(st, "ZUCCHETTI"),
    };
  });
}

export const FILE_DEL_MESE = [["sic", "Tracking SIC"], ["std", "Tracking STD"], ["zuc", "Zucchetti"]] as const;

export type SintesiStation = {
  st: string; /** giorni già passati con il CSV */ csv: number; /** giorni già passati letti dal giro */ portale: number;
  /** giorni già passati senza niente: i rossi della griglia */ senzaDati: number[];
};
export type SintesiGriglia = {
  /** giorni del mese già passati (gli stessi per tutte le station) */ giorniPassati: number;
  /** station × giorni già passati */ caselle: number; csv: number; portale: number; senzaDati: number;
  perStation: SintesiStation[];
  /** il mese è finito: solo da allora servono anche gli export Zucchetti (la stessa regola degli operations) */ finito: boolean;
  /** tracking SIC e STD, uno per station; a mese finito anche lo Zucchetti */ fileAttesi: number; fileCheCiSono: number;
  sic: number; std: number; zuc: number;
  /** quali mancano: station e nome del file */ fileMancanti: { st: string; cosa: string }[];
};

/**
 * I numeri della griglia. I giorni si contano solo fino a ieri (un giorno non ancora passato non manca), e un giorno letto
 * dal giro non è un giorno mancante. Finché il mese non è finito l'export Zucchetti serve «a fine mese»: non è tra i file
 * attesi né tra quelli che mancano (se c'è già si vede, ma non si conta).
 */
export function sintesiGriglia(griglia: RigaGriglia[], passati: number): SintesiGriglia {
  const perStation = griglia.map((r): SintesiStation => {
    const finora = r.giorni.slice(0, passati);
    return { st: r.st, csv: finora.filter((g) => g === "csv").length, portale: finora.filter((g) => g === "portale").length, senzaDati: finora.flatMap((g, i) => (g === "manca" ? [i + 1] : [])) };
  });
  const somma = (f: (s: SintesiStation) => number) => perStation.reduce((a, s) => a + f(s), 0);
  const conta = (k: "sic" | "std" | "zuc") => griglia.filter((r) => r[k].ok).length;
  const sic = conta("sic"), std = conta("std"), zuc = conta("zuc");
  const finito = griglia.length > 0 && passati === griglia[0].giorni.length;
  const attesi = FILE_DEL_MESE.filter(([k]) => finito || k !== "zuc");
  return {
    giorniPassati: passati, caselle: griglia.length * passati, csv: somma((s) => s.csv), portale: somma((s) => s.portale), senzaDati: somma((s) => s.senzaDati.length),
    perStation, finito, fileAttesi: griglia.length * attesi.length, fileCheCiSono: sic + std + (finito ? zuc : 0), sic, std, zuc,
    fileMancanti: griglia.flatMap((r) => attesi.flatMap(([k, cosa]) => (r[k].ok ? [] : [{ st: r.st, cosa }]))),
  };
}

const elenco = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/**
 * La risposta in testa alla pagina: ci sono i tracking del mese? Se sì si passa alla verifica (`pronti`). A mese finito dice
 * anche a chi manca l'export Zucchetti, che serve per il Fine mese.
 */
export function fraseFile(s: SintesiGriglia, nomeMese: string): { testo: string; pronti: boolean } {
  const quali = (cosa: string) => s.fileMancanti.filter((f) => f.cosa === cosa).map((f) => f.st), tutte = s.perStation.length;
  const di = (xs: string[]) => (xs.length === tutte ? "tutte le station" : elenco(xs));
  const sic = quali("Tracking SIC"), std = quali("Tracking STD"), zuc = quali("Zucchetti"), n = sic.length + std.length;
  if (n === tutte * 2) return { testo: `Per ${nomeMese} non c'è ancora nessun tracking.`, pronti: false };
  if (n) return { testo: `${n === 1 ? "Manca ancora un tracking" : `Mancano ancora ${n} tracking`} di ${nomeMese}: ${[sic.length && `dipendenti (SIC) di ${di(sic)}`, std.length && `somministrati (STD) di ${di(std)}`].filter(Boolean).join("; ")}.`, pronti: false };
  return { testo: `I tracking di ${nomeMese} ci sono tutti.${zuc.length ? ` Per il Fine mese ${zuc.length === 1 ? "manca ancora l'export Zucchetti" : "mancano ancora gli export Zucchetti"} di ${di(zuc)}.` : ""}`, pronti: true };
}

/**
 * La frase in testa all'Archivio. «Ci sono tutti» e «passa alla verifica» si dicono solo per i file che i controlli possono
 * davvero leggere, cioè quelli arrivati su questo PC dopo il controllo con il sito (`leggibili`): il registro (`registro`)
 * ricorda anche i file tolti, rifiutati o scaduti. Prima della risposta del sito non si dice niente; se il sito non risponde
 * si dice che si vede solo questo PC, e il verde non c'è.
 */
export function rispostaArchivio(x: { sito: "leggo" | "errore" | "ok"; leggibili: SintesiGriglia; registro: SintesiGriglia; nomeMese: string }): { testo: string; tono: "attesa" | "avviso" | "manca" | "ok"; pronti: boolean } {
  if (x.sito === "leggo") return { testo: "Controllo i file sul sito…", tono: "attesa", pronti: false };
  const f = fraseFile(x.leggibili, x.nomeMese), n = nonPiuQui(x.leggibili, x.registro);
  if (x.sito === "errore") return { testo: `Il controllo dei file sul sito non è riuscito fino in fondo: vedo solo i file di questo PC. ${f.testo}`, tono: "avviso", pronti: false };
  const persi = !n ? "" : n === 1 ? " Un file del mese risulta caricato in passato, ma adesso sul sito non c'è più: i controlli non lo possono leggere." : ` ${n} file del mese risultano caricati in passato, ma adesso sul sito non ci sono più: i controlli non li possono leggere.`;
  return { testo: `${f.testo}${persi}`, tono: f.pronti ? "ok" : "manca", pronti: f.pronti };
}
/** Quanti file attesi sono scritti nel registro ma non si possono leggere da nessuna parte. */
export const nonPiuQui = (leggibili: SintesiGriglia, registro: SintesiGriglia) => Math.max(0, leggibili.fileMancanti.length - registro.fileMancanti.length);

/**
 * La stessa risposta per un operations: i tracking che mancano (con la station), se può passare alla verifica e, a mese finito,
 * a quali station manca l'export Zucchetti. «Ci sono tutti» vale per quello che è stato guardato: i tracking.
 */
export function rispostaOps(stations: readonly string[], presenti: readonly { station: string; cosa: "SIC" | "STD" | "ZUCCHETTI" }[], finito: boolean): { mancano: { station: string; cosa: "SIC" | "STD" }[]; senzaZucchetti: string[]; zucchetti: string | null } {
  const ce = (station: string, cosa: string) => presenti.some((p) => p.station === station && p.cosa === cosa);
  const mancano = stations.flatMap((station) => (["SIC", "STD"] as const).filter((cosa) => !ce(station, cosa)).map((cosa) => ({ station, cosa })));
  const senzaZucchetti = finito ? stations.filter((s) => !ce(s, "ZUCCHETTI")) : [];
  return { mancano, senzaZucchetti, zucchetti: senzaZucchetti.length ? `Per il controllo con Zucchetti manca ancora l'export di ${elenco(senzaZucchetti)}.` : null };
}

export type SintesiArchivio = {
  file: number; /** di questi, quanti sono anche sul sito (condivisi con gli altri PC) */ sulSito: number;
  /** quante delle nostre station hanno almeno un file */ station: number; /** mesi coperti da almeno un file, in ordine */ mesi: string[];
  /** il file caricato per ultimo */ ultimo: { nome: string; caricatoIl: string; hash: string } | null;
  /** quanti file per tipo (Tracking SIC, Tracking STD, Zucchetti, CSV Amazon) */ perTipo: { tipo: string; file: number }[];
};

export const nomeTipo = (f: Pick<FileArchivio, "kind" | "tipo">) => `${f.kind === "FLEX" ? "CSV Amazon" : f.kind === "ZUCCHETTI" ? "Zucchetti" : "Tracking"}${f.tipo ? ` ${f.tipo}` : ""}`;

/** I numeri dell'archivio di questo PC. `sulSito` = impronte dei file che il sito ha ancora. Senza file `ultimo` è null. */
export function sintesiArchivio(locali: FileArchivio[], sulSito: { has: (hash: string) => boolean }, stations: readonly string[]): SintesiArchivio {
  const st = new Set<string>(), mesi = new Set<string>(), tipi = new Map<string, number>();
  let ultimo: FileArchivio | null = null;
  for (const f of locali) {
    if (f.station) st.add(f.station);
    for (const g of f.giorniFlex ?? []) st.add(g.station);
    for (const m of f.mesi) mesi.add(m);
    tipi.set(nomeTipo(f), (tipi.get(nomeTipo(f)) ?? 0) + 1);
    if (!ultimo || f.caricatoIl > ultimo.caricatoIl) ultimo = f;
  }
  return {
    file: locali.length, sulSito: locali.filter((f) => sulSito.has(f.hash)).length,
    station: stations.filter((s) => st.has(s)).length, mesi: [...mesi].sort(),
    ultimo: ultimo ? { nome: ultimo.nome, caricatoIl: ultimo.caricatoIl, hash: ultimo.hash } : null,
    perTipo: [...tipi].map(([tipo, file]) => ({ tipo, file })).sort((a, b) => a.tipo.localeCompare(b.tipo)),
  };
}

/** I file dell'elenco nell'ordine scelto: per nome (come arrivano dall'archivio) o dal più recente. */
export function ordinaFile<T extends { nome: string; caricatoIl: string }>(file: T[], ordine: "nome" | "recenti"): T[] {
  return ordine === "nome" ? file : [...file].sort((a, b) => b.caricatoIl.localeCompare(a.caricatoIl) || a.nome.localeCompare(b.nome));
}

/** Giorni scritti corti: «3, 7, 12» e, se sono tanti, i primi e quanti altri. */
export function elencoGiorni(giorni: number[], massimo = 8): string {
  return giorni.length <= massimo ? giorni.join(", ") : `${giorni.slice(0, massimo).join(", ")} e altri ${giorni.length - massimo}`;
}
