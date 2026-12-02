/**
 * Divise e DPI: giacenze dal form mensile (export di Microsoft Forms, una riga per compilazione) e ordini.
 * La giacenza di una station è l'ULTIMO form che ha compilato: il form è un conteggio, non un movimento.
 * Chiave di un articolo: "PRODOTTO|TAGLIA" (SCARPE|42, GILET|TU, PANTALONE|XL).
 */
export const STATION_DPI = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1", "GLS"] as const;
export const PRODOTTI = ["SCARPE", "GILET", "GUANTI", "PANTALONE", "MAGLIETTA", "FELPA", "GIACCA", "CAPPELLO"] as const;
export type Prodotto = (typeof PRODOTTI)[number];
export const NOME_PRODOTTO: Record<Prodotto, string> = { SCARPE: "Scarpe", GILET: "Gilet", GUANTI: "Guanti", PANTALONE: "Pantaloni", MAGLIETTA: "Magliette", FELPA: "Felpe", GIACCA: "Giacche", CAPPELLO: "Cappelli" };
export const VESTIARIO: Prodotto[] = ["PANTALONE", "MAGLIETTA", "FELPA", "GIACCA"];
export const TAGLIE_VESTIARIO = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];
export const NUMERI_SCARPE = Array.from({ length: 16 }, (_, i) => String(35 + i));

export type Quantita = Record<string, number>;
export type Inventario = { formId: number; station: string; data: string; compilatoIl: string; compilatoDa: string; quantita: Quantita };
export type RigaOrdine = { articolo: string; prodotto: Prodotto | null; taglia: string; qta: number; codice: string; prezzo: number };
export type StatoOrdine = "RICHIESTO" | "CONFERMATO" | "ARRIVATO" | "ANNULLATO";
export type Ordine = { id: string; numero: string; data: string; destinazione: string; fornitore: string; stato: StatoOrdine; arrivatoIl: string | null; note: string; righe: RigaOrdine[] };

const t = (v: unknown) => (v === null || v === undefined ? "" : String(v).replace(/ /g, " ").replace(/\s+/g, " ").trim());
const r2 = (x: number) => Math.round(x * 100) / 100;
export const chiave = (prodotto: string, taglia: string) => `${prodotto}|${taglia}`;
export const somma = (q: Quantita, prodotto?: string) => Object.entries(q).reduce((a, [k, v]) => a + (!prodotto || k.startsWith(prodotto + "|") ? v : 0), 0);

/** Taglia come la scriviamo noi: XXL → 2XL, XXXL → 3XL, taglia unica → TU. */
export function taglia(v: string): string {
  const s = v.toUpperCase().replace(/\s+/g, "");
  if (s === "XXL") return "2XL";
  if (s === "XXXL") return "3XL";
  if (!s || s === "TU" || s === "UNICA" || s === "-") return "TU";
  return s;
}

/** Prodotto dal nome dell'articolo di un ordine ("GIUBBOTTO INVERNALE IMBOTTITO" → GIACCA). */
export function prodottoDa(articolo: string): Prodotto | null {
  const s = articolo.toUpperCase();
  if (/PANTALON|BUCAREST/.test(s)) return "PANTALONE";
  if (/GIUBBOTT|GIACC|C467/.test(s)) return "GIACCA";
  if (/FELPA|KIOTO/.test(s)) return "FELPA";
  if (/MAGLI|T-?SHIRT|POLO|COMIC/.test(s)) return "MAGLIETTA";
  if (/CAPPELL|BERRETT/.test(s)) return "CAPPELLO";
  if (/SCARP/.test(s)) return "SCARPE";
  if (/GILET/.test(s)) return "GILET";
  if (/GUANT/.test(s)) return "GUANTI";
  return null;
}

function colonnaForm(h: string): string | null {
  const s = t(h);
  if (/^\d{2}$/.test(s) && Number(s) >= 35 && Number(s) <= 50) return chiave("SCARPE", s);
  if (/^gilet$/i.test(s)) return chiave("GILET", "TU");
  if (/^guanti$/i.test(s)) return chiave("GUANTI", "TU");
  const m = /^(pantalone|maglietta|felpa|giacca)\s+(XS|S|M|L|XL|2XL|3XL)$/i.exec(s);
  return m ? chiave(m[1].toUpperCase(), m[2].toUpperCase()) : null;
}
const iso = (v: unknown): string | null => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString() : /^\d{4}-\d{2}-\d{2}/.test(t(v)) ? t(v) : null);

/** Legge l'export del form (foglio con le colonne Id, DS, Data e Gilet). Gli altri fogli (pivot, ordini a mano) si ignorano. */
export function leggiForm(fogli: { name: string; rows: unknown[][] }[]): { foglio: string; inventari: Inventario[]; scartate: string[] } | null {
  for (const f of fogli) {
    const h = (f.rows[0] ?? []).map(t);
    const cId = h.findIndex((x) => x.toLowerCase() === "id"), cDs = h.indexOf("DS"), cData = h.indexOf("Data"), cNome = h.indexOf("Nome Cognome"), cFine = h.findIndex((x) => x.toLowerCase() === "ora di completamento");
    if (cId < 0 || cDs < 0 || cData < 0 || !h.some((x) => /^gilet$/i.test(x))) continue;
    const col = h.map(colonnaForm);
    const inventari: Inventario[] = [], scartate: string[] = [];
    for (const r of f.rows.slice(1)) {
      if (!r || !t(r[cId])) continue;
      const station = t(r[cDs]).toUpperCase(), data = iso(r[cData]) ?? iso(r[cFine]);
      if (!(STATION_DPI as readonly string[]).includes(station) || !data) { scartate.push(`form ${t(r[cId])}: station "${t(r[cDs])}" o data non valida`); continue; }
      const quantita: Quantita = {};
      col.forEach((k, i) => { if (k && typeof r[i] === "number" && r[i]) quantita[k] = Math.round(r[i] as number); });
      inventari.push({ formId: Number(r[cId]), station, data: data.slice(0, 10), compilatoIl: iso(r[cFine]) ?? data, compilatoDa: cNome >= 0 ? t(r[cNome]) : "", quantita });
    }
    return { foglio: f.name, inventari, scartate };
  }
  return null;
}

/** L'ultimo form di ogni station (per data del conteggio, poi per ora di compilazione). */
export function ultimiPerStation(inv: Inventario[], finoA?: string): Map<string, Inventario> {
  const m = new Map<string, Inventario>();
  for (const x of inv) {
    if (finoA && x.data > finoA) continue;
    const o = m.get(x.station);
    if (!o || x.data > o.data || (x.data === o.data && x.compilatoIl > o.compilatoIl)) m.set(x.station, x);
  }
  return m;
}

const numero = (s: string): number => {
  const x = s.replace(/[€\s]/g, "");
  if (!x) return NaN;
  const v = x.includes(",") && x.includes(".") ? (x.lastIndexOf(",") > x.lastIndexOf(".") ? x.replace(/\./g, "").replace(",", ".") : x.replace(/,/g, "")) : x.replace(",", ".");
  return Number(v);
};

/**
 * Righe di un ordine incollate da Excel o da una mail (colonne separate da tabulazione):
 * [N. ordine] Articolo, Taglia, Qtà, [Codice], [Categoria], Prezzo, [Importo]. Le righe senza quantità si saltano.
 */
export function leggiOrdineIncollato(testo: string): { numero: string; righe: RigaOrdine[] } {
  const righe: RigaOrdine[] = [];
  let num = "";
  for (const riga of testo.split(/\r?\n/)) {
    const c = riga.split(/\t| {3,}/).map((x) => x.trim()).filter((x, i, a) => x !== "" || i < a.length);
    if (c.length < 3) continue;
    const iniziaConNumero = /^ORD[-\w]*\d/i.test(c[0]);
    const k = iniziaConNumero ? 1 : 0;
    const qta = numero(c[k + 2] ?? "");
    if (!c[k] || !Number.isFinite(qta) || qta <= 0 || /articolo/i.test(c[k])) continue;
    if (iniziaConNumero && !num) num = c[0];
    const prezzi = c.slice(k + 3).map(numero).filter((x) => Number.isFinite(x));
    const haCodice = c.length - k >= 6;
    righe.push({ articolo: c[k], prodotto: prodottoDa(c[k]), taglia: taglia(c[k + 1] ?? ""), qta: Math.round(qta), codice: haCodice ? c[k + 3] ?? "" : "", prezzo: prezzi.length >= 2 ? prezzi[prezzi.length - 2] : prezzi[0] ?? 0 });
  }
  return { numero: num, righe };
}

export const pezziOrdine = (o: { righe: RigaOrdine[] }) => o.righe.reduce((a, r) => a + r.qta, 0);
export const totaleOrdine = (o: { righe: RigaOrdine[] }) => r2(o.righe.reduce((a, r) => a + r.qta * r.prezzo, 0));
export const quantitaOrdine = (o: { righe: RigaOrdine[] }): Quantita => { const q: Quantita = {}; for (const r of o.righe) if (r.prodotto) q[chiave(r.prodotto, r.taglia)] = (q[chiave(r.prodotto, r.taglia)] ?? 0) + r.qta; return q; };

export type GiacenzaStation = {
  station: string; ultimo: Inventario | null; giorni: number | null;
  /** ultimo conteggio */ contato: Quantita;
  /** ordini arrivati dopo l'ultimo conteggio: il form non li ha ancora visti */ arrivatoDopo: Quantita;
  /** ordini richiesti o confermati, non ancora arrivati */ inArrivo: Quantita;
};

/** Giacenze per station: ultimo form + ordini arrivati dopo + ordini in arrivo. */
export function giacenze(inv: Inventario[], ordini: Ordine[], oggi: string): GiacenzaStation[] {
  const ult = ultimiPerStation(inv);
  const piu = (a: Quantita, b: Quantita) => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v; };
  return STATION_DPI.map((station) => {
    const u = ult.get(station) ?? null;
    const arrivatoDopo: Quantita = {}, inArrivo: Quantita = {};
    for (const o of ordini.filter((x) => x.destinazione === station)) {
      if (o.stato === "ARRIVATO" && o.arrivatoIl && (!u || o.arrivatoIl > u.data)) piu(arrivatoDopo, quantitaOrdine(o));
      if (o.stato === "RICHIESTO" || o.stato === "CONFERMATO") piu(inArrivo, quantitaOrdine(o));
    }
    return { station, ultimo: u, giorni: u ? Math.round((Date.parse(oggi) - Date.parse(u.data)) / 86400000) : null, contato: u?.quantita ?? {}, arrivatoDopo, inArrivo };
  });
}

export type Avviso = { station: string; tipo: "MANCA" | "VECCHIO" | "UGUALE" | "TUTTI_UGUALI" | "AZZERATO" | "DOPPIO"; testo: string };

/** Cose da guardare nei form: chi non compila, numeri copiati dal mese prima, conteggi poco credibili. */
export function avvisiForm(inv: Inventario[], oggi: string, giorniMax = 35): Avviso[] {
  const out: Avviso[] = [];
  const data = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  for (const station of STATION_DPI) {
    const s = inv.filter((x) => x.station === station).sort((a, b) => a.data.localeCompare(b.data) || a.compilatoIl.localeCompare(b.compilatoIl));
    if (!s.length) { out.push({ station, tipo: "MANCA", testo: "nessun form compilato" }); continue; }
    const u = s[s.length - 1], giorni = Math.round((Date.parse(oggi) - Date.parse(u.data)) / 86400000);
    if (giorni > giorniMax) out.push({ station, tipo: "VECCHIO", testo: `ultimo form del ${data(u.data)} (${giorni} giorni fa): manca quello del mese` });
    const vest = (x: Inventario) => VESTIARIO.map((p) => TAGLIE_VESTIARIO.map((tg) => x.quantita[chiave(p, tg)] ?? 0).join(",")).join("|");
    // vestiario identico negli ultimi form: conteggio vero o numeri ricopiati?
    let uguali = 1;
    while (uguali < s.length && vest(s[s.length - 1 - uguali]) === vest(u)) uguali++;
    if (uguali >= 3 && somma(u.quantita, "PANTALONE") + somma(u.quantita, "MAGLIETTA") + somma(u.quantita, "FELPA") > 0) out.push({ station, tipo: "UGUALE", testo: `divise identiche negli ultimi ${uguali} form (dal ${data(s[s.length - uguali].data)}): conteggio vero o numeri ricopiati?` });
    // tutte le taglie con lo stesso numero: non è un conteggio
    const piatti = VESTIARIO.filter((p) => { const v = TAGLIE_VESTIARIO.slice(1).map((tg) => u.quantita[chiave(p, tg)] ?? 0); return v[0] > 0 && v.every((x) => x === v[0]); });
    if (piatti.length >= 2) out.push({ station, tipo: "TUTTI_UGUALI", testo: `${piatti.map((p) => NOME_PRODOTTO[p].toLowerCase()).join(", ")}: lo stesso numero su tutte le taglie (${u.quantita[chiave(piatti[0], "M")]}), non sembra un conteggio` });
    // divise sparite senza passare da numeri intermedi
    const prima = s.length > 1 ? s[s.length - 2] : null;
    const tot = (x: Inventario) => VESTIARIO.reduce((a, p) => a + somma(x.quantita, p), 0);
    if (tot(u) === 0) { const ultimoCon = [...s].reverse().find((x) => tot(x) > 0); if (ultimoCon && tot(ultimoCon) >= 10) out.push({ station, tipo: "AZZERATO", testo: `divise a zero; il ${data(ultimoCon.data)} erano ${tot(ultimoCon)} pezzi. Finite davvero o non contate?` }); }
    if (prima && prima.data === u.data && prima.formId !== u.formId) out.push({ station, tipo: "DOPPIO", testo: `due form lo stesso giorno (${data(u.data)}, n. ${prima.formId} e ${u.formId}): vale l'ultimo compilato` });
  }
  return out;
}

/** Totale della rete per prodotto alla fine di ogni mese (ultimo form di ogni station fino a quel giorno). */
export function andamento(inv: Inventario[], stations: readonly string[], mesi: string[]): { mese: string; station: number; totali: Record<string, number> }[] {
  return mesi.map((mese) => {
    const [a, m] = mese.split("-").map(Number);
    const fine = `${mese}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
    const ult = [...ultimiPerStation(inv, fine).values()].filter((x) => stations.includes(x.station));
    const totali: Record<string, number> = {};
    for (const p of PRODOTTI) totali[p] = ult.reduce((s, x) => s + somma(x.quantita, p), 0);
    return { mese, station: ult.length, totali };
  });
}
