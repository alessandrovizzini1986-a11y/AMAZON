/**
 * Persone per le rotte (prompt «sito intelligente», fase 3: early warning dell'organico). Regole pure e dichiarate:
 * - persone per rotta = persone in forza oggi ÷ rotte fatturate a settimana (media delle ultime 4 settimane chiuse): dice
 *   come lavora oggi la station (riposi, assenze, ferie e staff compresi), senza ipotesi;
 * - persone necessarie in una settimana = rotte previste dal forecast × persone per rotta;
 * - persone disponibili = in forza oggi − chi esce prima di quella settimana (SIC con data di cessazione, STD a fine contratto);
 * - mancano = necessarie − disponibili; si segnala solo oltre la soglia, scelta più larga dell'errore storico (backtest).
 * Le letture stanno in src/lib/personale/fabbisogno.ts.
 */

export type SettimanaRotte = { settimana: string; rotte: number };
export type Uscita = { giorno: string; gruppo: "SIC" | "STD"; costoMese?: number | null };
/**
 * `mancano` = se nessun contratto STD in scadenza viene rinnovato; `mancanoConRinnovi` = se si rinnovano tutti (escono solo i
 * SIC con una data di cessazione): è la mancanza vera, quella dell'allarme. `daRinnovare` = STD che scadono prima della settimana.
 */
export type RigaFabbisogno = { settimana: string; rotte: number; necessari: number; disponibili: number; mancano: number; mancanoConRinnovi: number; escono: number; daRinnovare: number; rinnoviNecessari: number; stdInScadenza: number };

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Persone per rotta settimanale: null se non ci sono rotte fatturate. */
export const personePerRotta = (persone: number, rotteSettimana: number) => (rotteSettimana > 0 ? persone / rotteSettimana : null);

/** Settimana per settimana: necessari, disponibili e quanti mancano (negativo = persone in più). */
export function fabbisogno(x: { settimane: SettimanaRotte[]; k: number; inForza: number; uscite: Uscita[] }): RigaFabbisogno[] {
  return x.settimane.map((s) => {
    const prima = x.uscite.filter((u) => u.giorno < s.settimana);
    const escono = prima.length, daRinnovare = prima.filter((u) => u.gruppo === "STD").length;
    const disponibili = x.inForza - escono;
    const necessari = r1(s.rotte * x.k);
    const fineSett = new Date(Date.parse(s.settimana) + 6 * 864e5).toISOString().slice(0, 10);
    return { settimana: s.settimana, rotte: Math.round(s.rotte), necessari, disponibili, mancano: r1(necessari - disponibili), mancanoConRinnovi: r1(necessari - (disponibili + daRinnovare)), escono, daRinnovare,
      // quanti dei contratti STD in scadenza vanno rinnovati come minimo per coprire le rotte previste
      rinnoviNecessari: Math.min(daRinnovare, Math.max(0, Math.ceil(necessari - disponibili))),
      stdInScadenza: x.uscite.filter((u) => u.gruppo === "STD" && u.giorno >= s.settimana && u.giorno <= fineSett).length };
  });
}

/**
 * Una station in una riga: quante persone le mancano nelle settimane guardate. Contano solo le settimane in allarme (oltre la
 * soglia della station), arrotondate in su; vale la settimana peggiore. Una station senza rotte previste (o senza rotte
 * fatturate, quindi senza righe) non ha il dato: null, non «zero persone che mancano». Una regola sola per «In breve»,
 * le panoramiche e Persone per le rotte.
 */
export function mancanoDs(righe: (RigaFabbisogno & { allarme: boolean })[]): { settimana: string | null; necessari: number | null; disponibili: number | null; mancano: number | null; allarme: boolean; rinnovi: number } {
  const conRotte = righe.filter((r) => r.rotte > 0), inAllarme = conRotte.filter((r) => r.allarme);
  const peggio = [...(inAllarme.length ? inAllarme : conRotte)].sort((x, y) => y.mancanoConRinnovi - x.mancanoConRinnovi || y.necessari - x.necessari)[0] ?? null;
  return {
    settimana: peggio?.settimana ?? null, necessari: peggio ? Math.ceil(peggio.necessari) : null, disponibili: peggio?.disponibili ?? null,
    mancano: !conRotte.length ? null : inAllarme.length ? Math.max(...inAllarme.map((r) => Math.ceil(r.mancanoConRinnovi))) : 0,
    allarme: inAllarme.length > 0, rinnovi: conRotte.reduce((m, r) => Math.max(m, r.rinnoviNecessari), 0),
  };
}

export type PuntoStorico = { ds: string; mese: string; persone: number; rotteSettimana: number };

/**
 * Backtest: con le persone per rotta del mese prima e le rotte vere del mese, quante persone avremmo detto che servivano,
 * contro quante ce n'erano davvero. Errore in persone e in %, per DS e mese.
 */
export function backtestPersone(storico: PuntoStorico[]): { ds: string; mese: string; previste: number; vere: number; errore: number }[] {
  const out: { ds: string; mese: string; previste: number; vere: number; errore: number }[] = [];
  for (const ds of [...new Set(storico.map((p) => p.ds))]) {
    const xs = storico.filter((p) => p.ds === ds).sort((a, b) => a.mese.localeCompare(b.mese));
    for (let i = 1; i < xs.length; i++) {
      const k = personePerRotta(xs[i - 1].persone, xs[i - 1].rotteSettimana);
      if (k === null || !xs[i].rotteSettimana) continue;
      const previste = r1(k * xs[i].rotteSettimana);
      out.push({ ds, mese: xs[i].mese, previste, vere: xs[i].persone, errore: r1(previste - xs[i].persone) });
    }
  }
  return out;
}

/** Falsi allarmi del backtest: mesi in cui avremmo detto «mancano almeno `soglia` persone» e invece le rotte sono state fatte con meno persone. */
export const falsiAllarmi = (bt: { errore: number }[], soglia: number) => bt.filter((b) => b.errore >= soglia).length;

/** Soglia di allarme di una DS: almeno `minima` persone e almeno il doppio dell'errore medio del backtest (meno falsi allarmi). */
export function sogliaAllarme(errori: number[], minima = 3): number {
  if (!errori.length) return minima;
  const mae = errori.reduce((a, e) => a + Math.abs(e), 0) / errori.length;
  return Math.max(minima, Math.ceil(2 * mae));
}

export type Leva = { leva: string; persone: number; costoMese: number | null; nota: string };

/**
 * Le leve per coprire chi manca anche rinnovando tutti gli STD in scadenza, con il costo al mese dove si sa: spostare persone
 * da station con persone in più nella stessa settimana (costo zero, solo organizzazione), nuove somministrazioni per il resto
 * (costo medio di un STD attivo della station). I rinnovi stanno a parte (`daRinnovare`).
 */
export function leve(x: { mancano: number; costoStdMese: number | null; surplusAltre: { ds: string; persone: number }[] }): Leva[] {
  // si parte da «mancano anche rinnovando tutti gli STD in scadenza»: i rinnovi sono già contati
  let resto = Math.ceil(x.mancano);
  if (resto <= 0) return [];
  const out: Leva[] = [];
  const spostabili = x.surplusAltre.reduce((a, s) => a + s.persone, 0);
  const sposta = Math.min(resto, spostabili);
  if (sposta > 0) { out.push({ leva: "Spostare persone da altre station", persone: sposta, costoMese: 0, nota: `in più nella stessa settimana: ${x.surplusAltre.filter((s) => s.persone > 0).map((s) => `${s.ds} ${s.persone}`).join(", ")}` }); resto -= sposta; }
  if (resto > 0) out.push({ leva: "Nuove somministrazioni", persone: resto, costoMese: x.costoStdMese === null ? null : Math.round(resto * x.costoStdMese), nota: "costo medio di un STD attivo della station" });
  return out;
}

/**
 * Da che giorno si leggono le rotte in fattura: dal primo del mese di un anno fa. Partendo dal 1° gennaio dell'anno in corso, nei
 * primi giorni dell'anno non ci sarebbe nessuna fattura e «bastano le persone?» direbbe «non so» in tutte le station.
 */
export const fattureDal = (oggi: string): string => `${Number(oggi.slice(0, 4)) - 1}-${oggi.slice(5, 7)}-01`;
