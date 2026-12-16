import { inizioSettimana, totaliSettimanaDs } from './calcolo';
import { addGiorni, settimanaAmazon } from '@/lib/costo-pacco/periods';
import type { Esito, FatturaIncentivo, ParametriPeak, RigaCalcolo, RigaVerifica } from './tipi';
import { statoProvvisorio } from './classifica';

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Dalle righe fattura (modulo fatture del sito) tiene solo l'incentivo Peak. La "Data" delle fatture incentivo e' la
 *  domenica di inizio della settimana di servizio (verificato: 0002589 wk41 -> 04/10, 0002606 wk42 -> 11/10). */
export function filtraFattureIncentivo<T extends { descrizione?: string }>(righe: T[], p: ParametriPeak): T[] {
  return righe.filter(r => p.descrizioniFatturaIncentivo.some(d => (r.descrizione ?? '').trim().toLowerCase() === d.toLowerCase()));
}

export interface OpzioniVerifica {
  oggi: string;
  /** (DS, domenica) delle settimane le cui fatture settimanali sono in revisione o riemesse con importo diverso */
  settimaneProvvisorie?: { ds: string; inizio: string }[];
}

/** Confronto pagato vs calcolato per settimana di servizio x DS. P1 e P2 possono arrivare in fatture separate
 *  (wk42) o in una sola (wk43): il confronto e' sul totale; la separazione P1/P2 del pagato non e' nota. */
export function verifica(calcolo: RigaCalcolo[], fatture: FatturaIncentivo[], p: ParametriPeak, o: OpzioniVerifica): RigaVerifica[] {
  const tot = totaliSettimanaDs(calcolo);
  const pag = new Map<string, FatturaIncentivo[]>();
  for (const f of fatture) {
    const k = `${inizioSettimana(f.dataPeriodo)}|${f.ds}`;
    (pag.get(k) ?? pag.set(k, []).get(k)!).push(f);
  }
  const prov = new Set((o.settimaneProvvisorie ?? []).map(s => `${s.inizio}|${s.ds}`));
  const chiavi = new Set([...tot.map(t => `${t.inizio}|${t.ds}`), ...pag.keys()]);
  const out: RigaVerifica[] = [];
  for (const k of chiavi) {
    const [inizio, ds] = k.split('|');
    const t = tot.find(x => x.inizio === inizio && x.ds === ds);
    const fs = pag.get(k) ?? [];
    const calcolatoP1 = t?.p1 ?? 0, calcolatoP2 = t?.p2 ?? 0, calcolato = t?.totale ?? 0;
    const pagato = fs.length ? r2(fs.reduce((s, f) => s + f.importoNetto, 0)) : null;
    const delta = pagato === null ? null : r2(pagato - calcolato);
    const dataFatturaAttesa = addGiorni(inizio, 7 * p.settimaneRitardoFattura + 6); // sabato della settimana + N (FAQ D15)
    const emissioni = fs.map(f => f.dataEmissione).filter((x): x is string => !!x).sort();
    const scadenzaRicorso = emissioni.length ? addGiorni(emissioni[emissioni.length - 1], p.giorniRicorso) : null;
    const note: string[] = [];
    if (fs.length && !emissioni.length) note.push('Data di emissione mancante: scadenza ricorso non calcolabile');
    if (fs.some(f => statoProvvisorio(f.stato))) note.push('Fattura incentivo in revisione: importo provvisorio');
    const fonte = t?.fonte ?? 'nessuna';
    const lineeP1 = calcolo.filter(r => r.inizio === inizio && r.ds === ds);
    // valore di una rotta in piu' questa settimana: P1 (se la settimana e' nel P1) + importo P2 del livello
    const euroRotta = lineeP1.length ? Math.max(...lineeP1.map(r => (r.rotteP1 > 0 ? p.p1EuroRotta[r.linea] : 0) + (r.livello ? r.euroCr100 : 0))) : 0;

    let esito: Esito;
    const s = p.sogliaEsitoEuro;
    if (pagato === null) {
      if (fonte !== 'fattura') esito = 'Stima: rotte non fatturate';
      else esito = o.oggi > addGiorni(dataFatturaAttesa, 7) ? 'Fattura mancante' : 'In attesa di fattura';
    } else if (prov.has(k)) {
      esito = 'Dati rotte provvisori';
      note.push('Le fatture settimanali di questa settimana sono in revisione o riemesse: riscaricarle prima di contestare');
    } else if (Math.abs(delta!) <= s) esito = 'OK';
    else if (delta! > 0) esito = 'Pagato in più: controlla rotte';
    else if (calcolatoP1 > 0 && Math.abs(pagato - calcolatoP2) <= s) esito = 'P1 non ancora pagato';
    else esito = 'Pagato in meno: valuta ricorso';

    if (esito === 'Pagato in più: controlla rotte') note.push('Amazon conta piu\' rotte del nostro registro: possibili righe mancanti nelle fatture settimanali (anche ricavo rotte mancante)');

    out.push({
      settimana: settimanaAmazon(inizio).etichetta, inizio, ds, calcolatoP1, calcolatoP2, calcolato,
      pagato, delta, deltaPct: delta === null || !calcolato ? null : r2((delta / calcolato) * 100),
      esito, fatture: fs.map(f => f.numero).sort(), dataFatturaAttesa, scadenzaRicorso,
      rotteEquivalentiDelta: delta === null || !euroRotta ? null : r2(delta / euroRotta),
      fonte, note,
    });
  }
  return out.sort((a, b) => (a.inizio + a.ds).localeCompare(b.inizio + b.ds));
}

/** Recap per DS o per settimana, solo sulle righe gia' fatturate (calcolato e pagato sullo stesso perimetro). */
export function recap(righe: RigaVerifica[], per: 'ds' | 'settimana') {
  const m = new Map<string, { chiave: string; righeFatturate: number; calcolato: number; pagato: number; delta: number }>();
  for (const r of righe) {
    if (r.pagato === null) continue;
    const k = per === 'ds' ? r.ds : r.settimana;
    const c = m.get(k) ?? { chiave: k, righeFatturate: 0, calcolato: 0, pagato: 0, delta: 0 };
    c.righeFatturate++; c.calcolato = r2(c.calcolato + r.calcolato); c.pagato = r2(c.pagato + r.pagato); c.delta = r2(c.delta + (r.delta ?? 0));
    m.set(k, c);
  }
  return [...m.values()].sort((a, b) => a.chiave.localeCompare(b.chiave));
}

/** Avvisi "intelligenti" da mostrare in dashboard e nelle schede (non solo nella pagina incentivi). */
export function avvisi(ver: RigaVerifica[], calcolo: RigaCalcolo[], oggi: string, sogliaLivello = 10) {
  const out: { livello: 'alto' | 'medio' | 'info'; ds: string; settimana: string; testo: string; link: string }[] = [];
  for (const v of ver) {
    const link = `/incentivi-peak?settimana=${v.settimana}&ds=${v.ds}`;
    if (v.esito === 'Pagato in meno: valuta ricorso') {
      const gg = v.scadenzaRicorso ? Math.round((Date.parse(v.scadenzaRicorso) - Date.parse(oggi)) / 864e5) : null;
      out.push({ livello: 'alto', ds: v.ds, settimana: v.settimana, link,
        testo: `${v.ds} ${v.settimana}: Amazon ha pagato ${Math.abs(v.delta!).toFixed(0)} € in meno` + (gg !== null ? `, ricorso entro ${gg} giorni (${v.scadenzaRicorso})` : ', data emissione mancante') });
    }
    if (v.esito === 'Fattura mancante') out.push({ livello: 'alto', ds: v.ds, settimana: v.settimana, link, testo: `${v.ds} ${v.settimana}: fattura incentivo attesa entro il ${v.dataFatturaAttesa}, non arrivata` });
    if (v.esito === 'Pagato in più: controlla rotte') out.push({ livello: 'medio', ds: v.ds, settimana: v.settimana, link, testo: `${v.ds} ${v.settimana}: Amazon conta circa ${v.rotteEquivalentiDelta} rotte in piu' del registro fatture` });
    if (v.esito === 'P1 non ancora pagato') out.push({ livello: 'medio', ds: v.ds, settimana: v.settimana, link, testo: `${v.ds} ${v.settimana}: pagato solo il P2, manca il P1 (${v.calcolatoP1} €)` });
  }
  // Settimana in corso o futura vicina a un cambio di livello: informazione operativa per chi pianifica le rotte
  for (const r of calcolo) {
    if (r.inizio < addGiorni(oggi, -6)) continue;
    if (r.rottePerLivelloSu !== null && r.rottePerLivelloSu > 0 && r.rottePerLivelloSu <= sogliaLivello)
      out.push({ livello: 'info', ds: r.ds, settimana: r.settimana, link: `/incentivi-peak?settimana=${r.settimana}&ds=${r.ds}`,
        testo: `${r.chiave} ${r.settimana}: mancano ${r.rottePerLivelloSu} rotte nella settimana per il livello ${r.livello + 1}` });
    if (r.rottePerLivelloGiu !== null && r.rottePerLivelloGiu <= sogliaLivello)
      out.push({ livello: 'medio', ds: r.ds, settimana: r.settimana, link: `/incentivi-peak?settimana=${r.settimana}&ds=${r.ds}`,
        testo: `${r.chiave} ${r.settimana}: perdendo ${r.rottePerLivelloGiu} rotte si scende al livello ${r.livello - 1}` });
  }
  return out;
}
