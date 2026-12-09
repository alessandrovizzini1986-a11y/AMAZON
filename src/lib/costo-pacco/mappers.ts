import { ExportPortale, righe } from './export-schema';
import type { VolumeDriverGiorno, VolumeStazioneGiorno } from './calcolo';

export const volumiStazioneDaExport = (e: ExportPortale): VolumeStazioneGiorno[] =>
  righe(e, 'stazione_giorno').map(r => ({ data: String(r.data), stazione: String(r.stazione), spediti: +r.spediti, consegnati: +r.consegnati, dnr: +r.dnr, rotte: +r.rotte_completate, rts: +r.rts }));

export const volumiDriverDaExport = (e: ExportPortale): VolumeDriverGiorno[] =>
  righe(e, 'driver_giorno').map(r => ({ data: String(r.data), stazione: String(r.stazione), transporterId: String(r.transporter_id), spediti: +r.spediti, consegnati: +r.consegnati, dnr: +r.dnr }));

/** Anagrafica transporter_id -> nome Amazon (ultimo nome visto), per proporre il collegamento ai driver FleetDSP. */
export function anagraficaTransporter(e: ExportPortale): { transporterId: string; nome: string; stazioni: string[]; ultimoGiorno: string }[] {
  const m = new Map<string, { nome: string; st: Set<string>; ultimo: string }>();
  for (const r of righe(e, 'driver_giorno')) {
    const t = String(r.transporter_id); const x = m.get(t) ?? { nome: '', st: new Set<string>(), ultimo: '' };
    if (String(r.data) >= x.ultimo) { x.ultimo = String(r.data); x.nome = String(r.nome); }
    x.st.add(String(r.stazione)); m.set(t, x);
  }
  return [...m].map(([transporterId, x]) => ({ transporterId, nome: x.nome, stazioni: [...x.st].sort(), ultimoGiorno: x.ultimo })).sort((a, b) => a.nome.localeCompare(b.nome));
}

/** Normalizza un nome per il collegamento automatico (maiuscole, senza accenti/spazi doppi, ordine parole indifferente). */
export const chiaveNome = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
