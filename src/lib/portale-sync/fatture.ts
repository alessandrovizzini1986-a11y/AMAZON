// Regole pure sulle fatture del portale (testabili senza rete): le usa l'agente (agente/src/fonti/fatture.ts) per decidere
// quali fatture scaricare. Endpoint dal preferito scarica_fatture_amazon.html v3.

export const COMBINAZIONI: [approvalStatus: string, status: string][] = [
  ['APPROVED', 'PAID_V2'],
  ['APPROVED', 'READY_FOR_PAYMENT_V2'],
  ['PENDING_AMZL_ACTION', 'EMPTY'],
  ['PENDING_DSP_ACTION', 'EMPTY'],
];

export type StatoFattura = 'IN REVISIONE' | 'DA ACCETTARE' | 'PRONTA PER IL PAGAMENTO' | 'COMPLETATA';

/** Stessa regola del preferito v3: "in revisione" = approvalStatus PENDING_AMZL_ACTION oppure status FINANCE_TIER_TWO. */
export function statoFattura(approvalStatus: string, status: string, statusRiga?: string): StatoFattura {
  if (approvalStatus === 'PENDING_AMZL_ACTION' || statusRiga === 'FINANCE_TIER_TWO') return 'IN REVISIONE';
  if (approvalStatus === 'PENDING_DSP_ACTION') return 'DA ACCETTARE';
  if (status === 'READY_FOR_PAYMENT_V2') return 'PRONTA PER IL PAGAMENTO';
  return 'COMPLETATA';
}

export const RE_NUMERO = /^INV-[A-Z0-9]+-\d+$/;

const primoNumero = (x: Record<string, unknown>, nomi: string[]) => {
  for (const n of nomi) { const v = x[n]; if (v !== undefined && v !== null && v !== '' && !isNaN(Number(v))) return Number(v); }
  return null;
};
export const importoRiga = (x: Record<string, unknown>) =>
  primoNumero(x, ['totalAmount', 'invoiceTotalAmount', 'invoiceAmount', 'grossAmount', 'amount', 'total']);
export const dataRiga = (x: Record<string, unknown>) =>
  String(x.invoiceDate ?? x.issueDate ?? x.createdDate ?? x.creationDate ?? '').slice(0, 10) || null;

export interface FatturaPortale { numero: string; ds: string; data: string | null; importo: number | null; stato: StatoFattura; draftInvoiceNumber: string }

/** Unisce le righe di tutte le regioni e combinazioni in un elenco per numero fattura (ultima vista vince, come il preferito). */
export function elencoDaRighe(blocchi: { approvalStatus: string; status: string; rows: Record<string, unknown>[] }[]): FatturaPortale[] {
  const tutte = new Map<string, FatturaPortale>();
  for (const b of blocchi) for (const x of b.rows) {
    const numero = String(x.amzlUniqueId ?? '');
    if (!RE_NUMERO.test(numero)) continue;
    tutte.set(numero, {
      numero, ds: String(x.serviceArea ?? ''), data: dataRiga(x), importo: importoRiga(x),
      stato: statoFattura(b.approvalStatus, b.status, String(x.status ?? '')), draftInvoiceNumber: String(x.draftInvoiceNumber ?? ''),
    });
  }
  return [...tutte.values()].sort((p, q) => p.numero.localeCompare(q.numero));
}

/** Quali fatture scaricare: nuove o con importo cambiato, mai quelle in revisione. `note` = numero -> importo gia' nel sito. */
export function fattureDaScaricare(elenco: FatturaPortale[], note: Record<string, number>) {
  const scarica: (FatturaPortale & { motivo: 'nuova' | 'riemessa' })[] = [];
  const inRevisione: FatturaPortale[] = [];
  for (const f of elenco) {
    if (f.stato === 'IN REVISIONE') { inRevisione.push(f); continue; }
    const prima = note[f.numero];
    if (prima === undefined) scarica.push({ ...f, motivo: 'nuova' });
    else if (f.importo !== null && Math.abs(prima - f.importo) > 0.005) scarica.push({ ...f, motivo: 'riemessa' });
  }
  return { scarica, inRevisione };
}


/**
 * Giro dal browser: quali PDF scaricare. Solo i numeri che il sito non conosce, mai quelli in revisione, mai quelli più vecchi
 * della prima fattura 2026 del registro (anche l'elenco di quelle in revisione si ferma lì) (`soglia`: progressivo, null = nessun limite), dal più vecchio, al massimo `max`
 * per giro (le altre al giro dopo). Le fatture riemesse con lo stesso numero si ricaricano a mano in Fatture → Importa:
 * il portale non dice in modo sicuro l'importo.
 */
export function sceltaFattureGiro(elenco: FatturaPortale[], noti: Set<string>, soglia: number | null, max = 40) {
  const prog = (n: string) => Number(/-(\d+)$/.exec(n)?.[1] ?? NaN);
  const recente = (f: FatturaPortale) => soglia === null || prog(f.numero) >= soglia;
  // in revisione: solo quelle recenti (sul portale restano "in revisione" anche fatture dei primi anni del contratto)
  const inRevisione = elenco.filter((f) => f.stato === 'IN REVISIONE' && recente(f));
  const candidate = elenco.filter((f) => f.stato !== 'IN REVISIONE' && !noti.has(f.numero) && f.draftInvoiceNumber);
  const vecchie = candidate.filter((f) => !recente(f));
  const nuove = candidate.filter((f) => !vecchie.includes(f)).sort((p, q) => prog(p.numero) - prog(q.numero));
  return { scarica: nuove.slice(0, max), rimandate: Math.max(0, nuove.length - max), inRevisione, vecchie: vecchie.length, giaNelSito: elenco.filter((f) => noti.has(f.numero)).length };
}
