// Export Excel "Incentivi Peak" con FORMULE VIVE: stessa logica del foglio fatto a mano (Incentivi_Peak_2026_PROF),
// ma generato dal sito con i dati gia' presenti (fatture, forecast, portale). Ogni formula porta anche il risultato
// calcolato dalla libreria come valore in cache, cosi' il file si legge anche nelle anteprime che non ricalcolano;
// all'apertura Excel ricalcola tutto (fullCalcOnLoad).
//
// Regole di forma (richieste da Alessandro):
// - tabelle Excel native stile standard (come Ctrl+T), niente colori custom
// - sopra ogni tabella titolo + sottotitoli in italiano semplice ("Cosa leggi", "Come si calcola", "Da dove arriva")
// - una nota (commento) su OGNI intestazione: cos'e' il dato e da dove arriva
// - chiavi di periodo numeriche (202642, 202610): TEXT() cambia con la lingua di Excel, i numeri no
//
// Dipendenza: exceljs (gira nel browser e in Node). Verificato: aperto e ricalcolato con LibreOffice, i valori
// coincidono con la libreria (vedi tests/excel.test.ts e docs/EXCEL.md).

import ExcelJS from 'exceljs';
import { calcolaPeak, inizioSettimana } from './calcolo';
import { addGiorni, parseData, settimanaAmazon, settimanaIso } from '@/lib/costo-pacco/periods';
import type { CrGiorno, FatturaIncentivo, Linea, ParametriPeak, RotteGiorno } from './tipi';
import { verifica } from './verifica';
import type { Scenario } from './stress';

export interface InputExcel {
  parametri: ParametriPeak;
  rotte: RotteGiorno[];
  cr?: CrGiorno[];
  fatture: FatturaIncentivo[];
  /** (DS, domenica) con fatture settimanali in revisione o riemesse */
  settimaneProvvisorie?: { ds: string; inizio: string }[];
  stress?: Scenario[];
  /** Perche' ogni DS prende tanto o poco (dal sito, perchePerDs): serve solo come risultato gia' calcolato delle formule della Dashboard */
  perche?: { ds: string; motivo: string; frase: string }[];
  /** Elenco secco dei dati mancanti (dal sito), finisce nel foglio Controlli */
  datiMancanti?: string[];
  /** Tracciabilita' (Blocco A dello stress test) */
  tracciabilita?: { dato: string; fonte: string; trasformazione: string; puntoDebole: string }[];
  generatoIl: string; // 'DD/MM/YYYY HH:mm'
  generatoDa?: string;
  oggi: string;       // 'YYYY-MM-DD'
}

const EUR = '#,##0;-#,##0;0';
const EUR2 = '#,##0.00;-#,##0.00;0';
const DATA = 'dd/mm/yyyy';
const PCT = '0.0%';
const STILE = { theme: 'TableStyleMedium2', showRowStripes: true } as const;
const MAXR = 5000; // righe coperte dalle formule: si possono aggiungere righe a mano in fondo alle tabelle

const xlDate = (s: string) => parseData(s);
const nSett = (inizio: string) => { const w = settimanaAmazon(inizio); return w.anno * 100 + w.settimana; };

type Cella = ExcelJS.CellValue | { formula: string; result?: unknown };
interface Colonna { nome: string; nota: string; fmt?: string; larg?: number; val: (i: number, riga: number) => Cella }

/** Titolo, sottotitoli, tabella nativa e note sulle intestazioni. */
function tabella(ws: ExcelJS.Worksheet, nome: string, rigaTitolo: number, testi: string[], cols: Colonna[], n: number, totali?: Record<number, Cella>) {
  ws.getCell(rigaTitolo, 1).value = testi[0];
  ws.getCell(rigaTitolo, 1).font = { bold: true, size: 12 };
  testi.slice(1).forEach((t, k) => { const c = ws.getCell(rigaTitolo + 1 + k, 1); c.value = t; c.font = { italic: true }; });
  const h = rigaTitolo + testi.length + 1; // una riga vuota tra testi e tabella
  const rows: Cella[][] = [];
  for (let i = 0; i < n; i++) rows.push(cols.map(c => c.val(i, h + 1 + i)));
  if (totali) rows.push(cols.map((_, j) => totali[j] ?? null));
  if (!rows.length) rows.push(cols.map(() => null));
  ws.addTable({ name: nome, ref: `A${h}`, headerRow: true, style: STILE as any, columns: cols.map(c => ({ name: c.nome, filterButton: true })), rows: rows as any });
  cols.forEach((c, j) => {
    ws.getCell(h, j + 1).note = c.nota;
    if (c.fmt) for (let r = h + 1; r <= h + rows.length; r++) ws.getCell(r, j + 1).numFmt = c.fmt;
    const w = ws.getColumn(j + 1); w.width = Math.max(w.width ?? 0, c.larg ?? Math.min(40, Math.max(12, c.nome.length + 2)));
  });
  return { h, primo: h + 1, ultimo: h + rows.length };
}

export async function costruisciExcel(inp: InputExcel): Promise<ExcelJS.Workbook> {
  const p = inp.parametri;
  const cr = inp.cr ?? [];
  const calc = calcolaPeak(inp.rotte, p, cr);
  const ver = verifica(calc, inp.fatture, p, { oggi: inp.oggi, settimaneProvvisorie: inp.settimaneProvvisorie });
  const crMap = new Map(cr.map(c => [`${c.data}|${c.ds}|${c.linea}`, c.cr100]));
  const wb = new ExcelJS.Workbook();
  wb.creator = inp.generatoDa ?? 'FleetDSP';
  (wb as any).calcProperties = { fullCalcOnLoad: true };

  // ---- Perimetro: griglia completa settimane x chiavi, cosi' anche le righe aggiunte a mano vengono calcolate
  const chiavi = [...new Set<string>([...Object.keys(p.baseline), ...inp.rotte.filter(r => p.stazioni.includes(r.ds)).map(r => `${r.ds} ${r.linea}`)])]
    .sort((a, b) => (a.endsWith('SD') === b.endsWith('SD') ? a.localeCompare(b) : a.endsWith('SD') ? 1 : -1));
  const dsList = [...new Set(chiavi.map(k => k.split(' ')[0]))].sort();
  const primo = [p.p1.da, p.p2.da].sort()[0], ultimo = [p.p1.a, p.p2.a].sort()[1];
  const settimane: string[] = []; for (let d = inizioSettimana(primo); d <= ultimo; d = addGiorni(d, 7)) settimane.push(d);
  const rotteOrd = inp.rotte.filter(r => p.stazioni.includes(r.ds)).sort((a, b) => (a.data + a.ds + a.linea).localeCompare(b.data + b.ds + b.linea));
  const calcIdx = new Map(calc.map(r => [`${r.inizio}|${r.chiave}`, r]));
  const verIdx = new Map(ver.map(v => [`${v.inizio}|${v.ds}`, v]));
  const nND = p.livelli.ND.length;

  const wsD = wb.addWorksheet('Dashboard');
  const wsL = wb.addWorksheet('Leggimi');
  const wsR = wb.addWorksheet('Riepilogo');
  const wsV = wb.addWorksheet('Verifica');
  const wsP = wb.addWorksheet('Pagato_Amazon');
  const wsC = wb.addWorksheet('Calcolo');
  const wsRo = wb.addWorksheet('Rotte');
  const wsG = wb.addWorksheet('Rotte_griglia');
  const wsM = wb.addWorksheet('Rotta_Max');
  const wsPa = wb.addWorksheet('Parametri');
  const wsK = wb.addWorksheet('Controlli');

  // ================= Parametri =================
  const tSt = tabella(wsPa, 'tStazioni', 1, [
    '1. Stazioni: baseline e importo P1 per rotta',
    'Cosa leggi: per ogni stazione (DS) e linea (ND = Next-Day, SD = Same-Day) le rotte di base al giorno e quanto vale ogni rotta idonea nel periodo P1.',
    'Come si compila: baseline comunicata da Amazon (media WK34-36). Baseline vuota = la stazione ha solo il P1 (es. DVN5, DVN6 Away Team).',
    'Da dove arriva: impostazioni della pagina Premi di Natale da Amazon del sito (regole verificate sulle fatture wk41-wk44 2026).',
  ], [
    { nome: 'Chiave', nota: 'DS + linea. E\' la chiave usata in Rotte e Calcolo.', val: i => chiavi[i] },
    { nome: 'DS', nota: 'Codice stazione Amazon.', val: i => chiavi[i].split(' ')[0] },
    { nome: 'Linea', nota: 'ND = Standard Parcel (tutte le varianti), Nursery, ORDT, Rescue, MFN Pickup, Micro Oversize, Cargo Bike, Away Team. SD = Sameday Parcel e Multi-Use.', val: i => chiavi[i].split(' ')[1] },
    { nome: 'Baseline (rotte/giorno)', nota: 'Rotte medie al giorno di riferimento comunicate da Amazon. Vuota = nessun P2.', val: i => p.baseline[chiavi[i]] ?? null },
    { nome: '€ P1 per rotta', nota: 'Importo P1 per ogni rotta idonea nei giorni CR 100%, qualsiasi durata. Verificato sulle fatture P1 wk42: ND 12 €, SD 7 €.', fmt: EUR2, val: i => p.p1EuroRotta[chiavi[i].split(' ')[1] as Linea] },
  ], chiavi.length);
  const PAR: Record<string, string> = {
    chiave: `Parametri!$A$${tSt.primo}:$A$${tSt.ultimo}`, base: `Parametri!$D$${tSt.primo}:$D$${tSt.ultimo}`, p1: `Parametri!$E$${tSt.primo}:$E$${tSt.ultimo}`,
  };

  const liv = [...p.livelli.ND.map(l => ({ linea: 'ND', ...l })), ...p.livelli.SD.map(l => ({ linea: 'SD', ...l }))];
  const tLv = tabella(wsPa, 'tLivelli', tSt.ultimo + 3, [
    '2. Importi P2 per rotta incrementale, per livello',
    'Cosa leggi: quanto vale ogni rotta sopra la baseline. Il livello dipende da quante rotte in più al giorno si fanno in media nella settimana.',
    'Come si compila: soglie e importi della FAQ D11. Le soglie devono restare in ordine crescente (il calcolo usa CONFRONTA).',
    'Da dove arriva: FAQ Peak 2026 D11, confermata dalle fatture P2 wk41-wk43.',
  ], [
    { nome: 'Linea', nota: 'ND o SD: dal livello 4 le soglie sono diverse.', val: i => liv[i].linea },
    { nome: 'Livello', nota: 'Da 1 a 5.', val: i => liv[i].livello },
    { nome: 'Da rotte in più al giorno', nota: 'Soglia minima del fattore di adeguamento (arrotondato) per questo livello.', val: i => liv[i].da },
    { nome: '€ CR 100%', nota: 'Importo per rotta incrementale nei giorni con Capacity Reliability al 100%.', fmt: EUR2, val: i => liv[i].euroCr100 },
    { nome: '€ CR sotto 100%', nota: 'Importo ridotto per i giorni con CR sotto 100%.', fmt: EUR2, val: i => liv[i].euroCrSotto },
  ], liv.length);
  const lv = (c: string, sd: boolean) => sd ? `Parametri!$${c}$${tLv.primo + nND}:$${c}$${tLv.ultimo}` : `Parametri!$${c}$${tLv.primo}:$${c}$${tLv.primo + nND - 1}`;
  PAR.ndDa = lv('C', false); PAR.sdDa = lv('C', true); PAR.nd100 = lv('D', false); PAR.sd100 = lv('D', true); PAR.ndSo = lv('E', false); PAR.sdSo = lv('E', true);

  const arrTxt = { eccesso: 'Per eccesso', difetto: 'Per difetto', matematico: 'Matematico' }[p.arrotondamento];
  const regole: [string, Cella, string, string?][] = [
    ['P1 inizio', xlDate(p.p1.da), 'Pagamento 1 (rotte idonee): primo giorno.', DATA],
    ['P1 fine', xlDate(p.p1.a), 'Pagamento 1: ultimo giorno.', DATA],
    ['P2 inizio', xlDate(p.p2.da), 'Pagamento 2 (rotte incrementali): primo giorno.', DATA],
    ['P2 fine', xlDate(p.p2.a), 'Comunicazione Amazon 24/12; il portale indica 26/12: DA VERIFICARE col DPM.', DATA],
    ['Arrotondamento fattore', arrTxt, 'Per eccesso (verificato: 17,1 -> 18). Alternative: Per difetto, Matematico.'],
    ['Regola CR per P1', p.regolaCrP1 === 'giornaliera' ? 'Giornaliera' : 'Settimanale', 'Giornaliera: si perde solo il giorno sotto 100%. Settimanale: un giorno sotto azzera la settimana. Non ancora verificata (finora CR sempre 100%).'],
    ['Soglia scarto €', p.sogliaEsitoEuro, 'Sotto questa cifra (in valore assoluto) lo scarto pagato/calcolato è OK.', EUR],
    ['Giorni per il ricorso', p.giorniRicorso, 'FAQ D16: ricorso entro 14 giorni dall\'emissione della fattura.'],
    ['Settimane di ritardo fattura', p.settimaneRitardoFattura, 'FAQ D15: la fattura incentivo arriva 2 settimane dopo la settimana di servizio.'],
    ['Data di riferimento', { formula: 'TODAY()', result: xlDate(inp.oggi) }, 'Oggi: serve per "Fattura mancante" e per i giorni alla scadenza del ricorso. Puoi scrivere una data fissa.', DATA],
  ];
  const tRg = tabella(wsPa, 'tRegole', tLv.ultimo + 3, [
    '3. Periodi e regole',
    'Cosa leggi: le date degli incentivi e le regole di calcolo. Le due regole non ancora confermate si cambiano dal menu a tendina.',
    'Come si compila: cambia solo se Amazon o il DPM comunicano diversamente. Tutto il file si ricalcola da solo.',
    'Da dove arriva: comunicazione Amazon Peak 2026 e FAQ D1-D16.',
  ], [
    { nome: 'Parametro', nota: 'Nome della regola.', val: i => regole[i][0] },
    { nome: 'Valore', nota: 'Valore usato dalle formule. Modificabile.', val: i => regole[i][1] },
    { nome: 'Note', nota: 'Fonte e alternative.', larg: 80, val: i => regole[i][2] },
  ], regole.length);
  regole.forEach((r, i) => { if (r[3]) wsPa.getCell(tRg.primo + i, 2).numFmt = r[3]; });
  const rigaRg = (nome: string) => tRg.primo + regole.findIndex(r => r[0] === nome);
  const RG = (nome: string) => `Parametri!$B$${rigaRg(nome)}`;
  wsPa.getCell(`B${rigaRg('Arrotondamento fattore')}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Per eccesso,Per difetto,Matematico"'] };
  wsPa.getCell(`B${rigaRg('Regola CR per P1')}`).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Giornaliera,Settimanale"'] };
  const P1DA = RG('P1 inizio'), P1A = RG('P1 fine'), P2DA = RG('P2 inizio'), P2A = RG('P2 fine'), ARR = RG('Arrotondamento fattore'), RCR = RG('Regola CR per P1'),
    SOG = RG('Soglia scarto €'), GRIC = RG('Giorni per il ricorso'), RIT = RG('Settimane di ritardo fattura'), OGGI = RG('Data di riferimento');

  // ================= Rotte (formato lungo, modificabile) =================
  const R = (c: string) => `Rotte!$${c}$7:$${c}$${MAXR}`;
  const C = (c: string) => `Calcolo!$${c}$7:$${c}$${MAXR}`;
  const tRo = tabella(wsRo, 'tRotte', 1, [
    'Rotte idonee per giorno, stazione e linea',
    'Cosa leggi: una riga per giorno x DS x linea con le rotte idonee Peak, se quel giorno la CR era al 100% e da dove arriva il numero.',
    'Come si compila: lo genera il sito. Puoi correggere "Rotte", scrivere NO in "CR 100%" o aggiungere righe in fondo: tutto il file si ricalcola.',
    'Da dove arriva: fattura = righe delle fatture settimanali Amazon (modulo Fatture); portale = rotte del giorno dal portale; forecast = PROF next/same.',
  ], [
    { nome: 'Data', nota: 'Giorno di servizio.', fmt: DATA, val: i => xlDate(rotteOrd[i].data) },
    { nome: 'Inizio settimana', nota: 'Domenica della settimana Amazon (dom-sab) che contiene il giorno. Formula.', fmt: DATA, val: (i, r) => ({ formula: `A${r}-WEEKDAY(A${r},1)+1`, result: xlDate(inizioSettimana(rotteOrd[i].data)) }) },
    { nome: 'Settimana Amazon', nota: 'AAAASS: settimana Amazon (dom-sab) numerata come la settimana ISO del lunedì. E\' la WEEK delle fatture.', val: (i, r) => ({ formula: `YEAR(B${r}+4)*100+WEEKNUM(B${r}+1,21)`, result: nSett(inizioSettimana(rotteOrd[i].data)) }) },
    { nome: 'Settimana ISO', nota: 'AAAASS: settimana ISO (lun-dom), per la vista a settimane ISO.', val: (i, r) => { const w = settimanaIso(rotteOrd[i].data); return { formula: `YEAR(A${r}-WEEKDAY(A${r},2)+4)*100+WEEKNUM(A${r},21)`, result: w.anno * 100 + w.settimana }; } },
    { nome: 'Mese', nota: 'AAAAMM: mese di calendario del giorno.', val: (i, r) => ({ formula: `YEAR(A${r})*100+MONTH(A${r})`, result: Number(rotteOrd[i].data.slice(0, 4)) * 100 + Number(rotteOrd[i].data.slice(5, 7)) }) },
    { nome: 'DS', nota: 'Stazione.', val: i => rotteOrd[i].ds },
    { nome: 'Linea', nota: 'ND o SD (vedi Parametri).', val: i => rotteOrd[i].linea },
    { nome: 'Chiave', nota: 'DS + linea. Formula.', val: (i, r) => ({ formula: `F${r}&" "&G${r}`, result: `${rotteOrd[i].ds} ${rotteOrd[i].linea}` }) },
    { nome: 'Rotte', nota: 'Rotte idonee del giorno. Esclusi Training, Late Cancel, Bonus Coverage, carburante, OTR. Note di credito già sottratte.', val: i => rotteOrd[i].rotte },
    { nome: 'CR 100%', nota: 'SI se quel giorno la Capacity Reliability era al 100%, NO se sotto. Vuoto = dato non disponibile, trattato come SI.', val: i => { const v = crMap.get(`${rotteOrd[i].data}|${rotteOrd[i].ds}|${rotteOrd[i].linea}`); return v === undefined ? null : v ? 'SI' : 'NO'; } },
    { nome: 'Fonte', nota: 'fattura / portale / forecast / manuale. Solo "fattura" è consuntivo definitivo.', val: i => rotteOrd[i].fonte },
    { nome: 'Nel P1', nota: '1 se il giorno è nel periodo P1 (Parametri). Formula.', val: (i, r) => ({ formula: `IF(AND(A${r}>=${P1DA},A${r}<=${P1A}),1,0)`, result: rotteOrd[i].data >= p.p1.da && rotteOrd[i].data <= p.p1.a ? 1 : 0 }) },
    { nome: 'Nel P2', nota: '1 se il giorno è nel periodo P2 (Parametri). Formula.', val: (i, r) => ({ formula: `IF(AND(A${r}>=${P2DA},A${r}<=${P2A}),1,0)`, result: rotteOrd[i].data >= p.p2.da && rotteOrd[i].data <= p.p2.a ? 1 : 0 }) },
    { nome: 'P1 € del giorno', nota: 'Rotte x € P1, se il giorno è nel P1, CR non NO e la settimana non è azzerata (regola settimanale). Formula.', fmt: EUR2,
      val: (i, r) => ({ formula: `IF(AND(L${r}=1,J${r}<>"NO",I${r}>0,SUMIFS(${C('V')},${C('E')},H${r},${C('B')},B${r})>0),I${r}*IFERROR(INDEX(${PAR.p1},MATCH(H${r},${PAR.chiave},0)),0),0)` }) },
    { nome: 'P2 € del giorno', nota: 'P2 della settimana ripartito sui giorni in proporzione alle rotte. Serve solo per le viste a mese e settimana ISO. Formula.', fmt: EUR2,
      val: (i, r) => ({ formula: `IF(OR(M${r}=0,I${r}<=0),0,IFERROR(SUMIFS(${C('U')},${C('E')},H${r},${C('B')},B${r})*I${r}/SUMIFS(${C('G')},${C('E')},H${r},${C('B')},B${r}),0))` }) },
  ], rotteOrd.length);
  if (tRo.primo !== 7) throw new Error('Rotte: l\'intestazione deve stare in riga 6');
  for (let r = tRo.primo; r <= tRo.ultimo; r++) wsRo.getCell(`J${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"SI,NO"'] };
  wsRo.views = [{ state: 'frozen', ySplit: 6 }];

  // ================= Calcolo (griglia settimane x chiavi) =================
  const righeC: { inizio: string; chiave: string }[] = [];
  for (const s of settimane) for (const k of chiavi) righeC.push({ inizio: s, chiave: k });
  const cv = (i: number) => calcIdx.get(`${righeC[i].inizio}|${righeC[i].chiave}`);
  const ROT = { ch: R('H'), in: R('B'), p1: R('L'), p2: R('M'), ro: R('I'), cr: R('J'), fo: R('K') };
  const crit = (r: number) => `${ROT.ch},$E${r},${ROT.in},$B${r}`;
  const fArr = (r: number) => `IF(${ARR}="Per difetto",ROUNDDOWN(ROUND(J${r},6),0),IF(${ARR}="Per eccesso",ROUNDUP(ROUND(J${r},6),0),ROUND(J${r},0)))`;
  const daLiv = (r: number, off: string) => `IF($D${r}="ND",INDEX(${PAR.ndDa},L${r}${off}),INDEX(${PAR.sdDa},L${r}${off}))`;
  const tCa = tabella(wsC, 'tCalcolo', 1, [
    'Calcolo settimanale incentivi (non modificare)',
    'Cosa leggi: per ogni settimana Amazon e stazione/linea tutti i passaggi del calcolo, come nell\'esempio Amazon (Peak_Examples_Incremental_Routes).',
    'Come si calcola: 1) media rotte/giorno - baseline = fattore, arrotondato -> livello; 2) incrementali = rotte - baseline x giorni, separando giorni CR 100% e sotto; 3) P2 = incrementali x importo del livello; 4) P1 = rotte dei giorni CR 100% del periodo P1 x € per rotta.',
    'Da dove arriva: foglio Rotte e foglio Parametri. Tutto a formule.',
  ], [
    { nome: 'Settimana', nota: 'AAAASS settimana Amazon (dom-sab).', val: (i, r) => ({ formula: `YEAR(B${r}+4)*100+WEEKNUM(B${r}+1,21)`, result: nSett(righeC[i].inizio) }) },
    { nome: 'Inizio settimana', nota: 'Domenica di inizio settimana.', fmt: DATA, val: i => xlDate(righeC[i].inizio) },
    { nome: 'DS', nota: 'Stazione.', val: i => righeC[i].chiave.split(' ')[0] },
    { nome: 'Linea', nota: 'ND o SD.', val: i => righeC[i].chiave.split(' ')[1] },
    { nome: 'Chiave', nota: 'DS + linea.', val: (i, r) => ({ formula: `C${r}&" "&D${r}`, result: righeC[i].chiave }) },
    { nome: 'Giorni lavorati', nota: 'Giorni del P2 con almeno una rotta. Esempio: DVN1 wk41 = 6 giorni.', val: (i, r) => ({ formula: `COUNTIFS(${crit(r)},${ROT.p2},1,${ROT.ro},">0")`, result: cv(i)?.giorniLavorati ?? 0 }) },
    { nome: 'Rotte settimana', nota: 'Somma rotte dei giorni lavorati nel P2.', val: (i, r) => ({ formula: `SUMIFS(${ROT.ro},${crit(r)},${ROT.p2},1)`, result: cv(i)?.rotteSettimana ?? 0 }) },
    { nome: 'Media rotte/giorno', nota: 'Rotte settimana / giorni lavorati.', fmt: '0.00', val: (i, r) => ({ formula: `IF(F${r}=0,0,G${r}/F${r})`, result: cv(i)?.media ?? 0 }) },
    { nome: 'Baseline', nota: 'Da Parametri. Vuota = nessun P2 per questa stazione/linea.', val: (i, r) => ({ formula: `IFERROR(IF(INDEX(${PAR.base},MATCH(E${r},${PAR.chiave},0))="","",INDEX(${PAR.base},MATCH(E${r},${PAR.chiave},0))),"")`, result: p.baseline[righeC[i].chiave] ?? '' }) },
    { nome: 'Fattore adeguamento', nota: 'Media - baseline = rotte in più al giorno.', fmt: '0.00', val: (i, r) => ({ formula: `IF(OR(F${r}=0,I${r}=""),"",H${r}-I${r})`, result: cv(i)?.fattore ?? '' }) },
    { nome: 'Fattore arrotondato', nota: 'Arrotondato come da Parametri (verificato: per eccesso).', val: (i, r) => ({ formula: `IF(J${r}="","",${fArr(r)})` }) },
    { nome: 'Livello', nota: '0 se il fattore arrotondato è sotto 1; altrimenti il livello con soglia <= fattore.', val: (i, r) => ({ formula: `IF(K${r}="",0,IF(K${r}<1,0,IF(D${r}="ND",MATCH(K${r},${PAR.ndDa},1),MATCH(K${r},${PAR.sdDa},1))))`, result: cv(i)?.livello ?? 0 }) },
    { nome: '€ CR 100%', nota: 'Importo per rotta incrementale del livello, giorni CR 100%.', fmt: EUR2, val: (i, r) => ({ formula: `IF(L${r}=0,0,IF(D${r}="ND",INDEX(${PAR.nd100},L${r}),INDEX(${PAR.sd100},L${r})))`, result: cv(i)?.euroCr100 ?? 0 }) },
    { nome: '€ CR sotto 100%', nota: 'Importo ridotto del livello, giorni CR sotto 100%.', fmt: EUR2, val: (i, r) => ({ formula: `IF(L${r}=0,0,IF(D${r}="ND",INDEX(${PAR.ndSo},L${r}),INDEX(${PAR.sdSo},L${r})))`, result: cv(i)?.euroCrSotto ?? 0 }) },
    { nome: 'Giorni CR 100%', nota: 'Giorni lavorati del P2 con CR diversa da NO.', val: (i, r) => ({ formula: `COUNTIFS(${crit(r)},${ROT.p2},1,${ROT.ro},">0",${ROT.cr},"<>NO")`, result: cv(i)?.giorniCr100 ?? 0 }) },
    { nome: 'Rotte CR 100%', nota: 'Rotte di quei giorni.', val: (i, r) => ({ formula: `SUMIFS(${ROT.ro},${crit(r)},${ROT.p2},1,${ROT.cr},"<>NO")`, result: cv(i)?.rotteCr100 ?? 0 }) },
    { nome: 'Incrementali CR 100%', nota: 'max(0; rotte - baseline x giorni).', val: (i, r) => ({ formula: `IF(I${r}="",0,MAX(0,P${r}-I${r}*O${r}))`, result: cv(i)?.incrementaliCr100 ?? 0 }) },
    { nome: 'Giorni CR sotto 100%', nota: 'Giorni lavorati del P2 con CR = NO.', val: (i, r) => ({ formula: `COUNTIFS(${crit(r)},${ROT.p2},1,${ROT.ro},">0",${ROT.cr},"NO")`, result: cv(i)?.giorniCrSotto ?? 0 }) },
    { nome: 'Rotte CR sotto 100%', nota: 'Rotte di quei giorni.', val: (i, r) => ({ formula: `SUMIFS(${ROT.ro},${crit(r)},${ROT.p2},1,${ROT.cr},"NO")`, result: cv(i)?.rotteCrSotto ?? 0 }) },
    { nome: 'Incrementali CR sotto 100%', nota: 'max(0; rotte - baseline x giorni).', val: (i, r) => ({ formula: `IF(I${r}="",0,MAX(0,S${r}-I${r}*R${r}))`, result: cv(i)?.incrementaliCrSotto ?? 0 }) },
    { nome: 'P2 €', nota: 'Incrementali x importo del livello (CR 100% e sotto).', fmt: EUR, val: (i, r) => ({ formula: `IF(L${r}=0,0,Q${r}*M${r}+T${r}*N${r})`, result: cv(i)?.p2 ?? 0 }) },
    { nome: 'Rotte P1 pagate', nota: 'Rotte dei giorni nel P1 con CR non NO. Regola settimanale: 0 se un giorno è NO.', val: (i, r) => ({ formula: `IF(AND(${RCR}="Settimanale",COUNTIFS(${crit(r)},${ROT.p1},1,${ROT.cr},"NO",${ROT.ro},">0")>0),0,SUMIFS(${ROT.ro},${crit(r)},${ROT.p1},1,${ROT.cr},"<>NO"))`, result: cv(i)?.rotteP1 ?? 0 }) },
    { nome: '€ P1 per rotta', nota: 'Da Parametri (ND 12 €, SD 7 €).', fmt: EUR2, val: (i, r) => ({ formula: `IFERROR(INDEX(${PAR.p1},MATCH(E${r},${PAR.chiave},0)),0)`, result: p.p1EuroRotta[righeC[i].chiave.split(' ')[1] as Linea] }) },
    { nome: 'P1 €', nota: 'Rotte P1 x € per rotta.', fmt: EUR, val: (i, r) => ({ formula: `V${r}*W${r}`, result: cv(i)?.p1 ?? 0 }) },
    { nome: 'Totale €', nota: 'P1 + P2.', fmt: EUR, val: (i, r) => ({ formula: `U${r}+X${r}`, result: cv(i)?.totale ?? 0 }) },
    { nome: 'Rotte per salire di livello', nota: 'Rotte da aggiungere nella settimana (a parità di giorni lavorati) per passare al livello successivo. Solo con arrotondamento per eccesso.', val: (i, r) => ({ formula: `IF(OR(I${r}="",F${r}=0,L${r}>=${nND},${ARR}<>"Per eccesso"),"",INT((I${r}+${daLiv(r, '+1')}-1)*F${r}+0.000000001)+1-G${r})`, result: cv(i)?.rottePerLivelloSu ?? '' }) },
    { nome: 'Rotte che basta perdere per scendere', nota: 'Rotte in meno nella settimana che fanno scendere di un livello.', val: (i, r) => ({ formula: `IF(OR(I${r}="",L${r}=0,${ARR}<>"Per eccesso"),"",G${r}-INT((I${r}+${daLiv(r, '')}-1)*F${r}+0.000000001))`, result: cv(i)?.rottePerLivelloGiu ?? '' }) },
    { nome: 'Fonte rotte', nota: 'fattura = tutti i giorni da fattura; stima = forecast o portale; misto; nessun dato.', val: (i, r) => ({ formula: `IF(COUNTIFS(${crit(r)})=0,"nessun dato",IF(COUNTIFS(${crit(r)},${ROT.fo},"<>fattura")=0,"fattura",IF(COUNTIFS(${crit(r)},${ROT.fo},"fattura")=0,"stima","misto")))` }) },
    { nome: '€ per rotta in più', nota: 'Quanto vale una rotta in più questa settimana: € P1 (se la settimana è nel P1) + € P2 del livello. Serve a tradurre il delta in rotte.', fmt: EUR2, val: (i, r) => ({ formula: `IF(V${r}>0,W${r},0)+IF(L${r}>0,M${r},0)` }) },
    { nome: 'Fattura attesa entro', nota: 'Sabato della settimana di servizio + 2 settimane (FAQ D15).', fmt: DATA, val: (i, r) => ({ formula: `B${r}+7*${RIT}+6`, result: xlDate(addGiorni(righeC[i].inizio, 7 * p.settimaneRitardoFattura + 6)) }) },
  ], righeC.length);
  if (tCa.primo !== 7) throw new Error('Calcolo: l\'intestazione deve stare in riga 6');
  wsC.views = [{ state: 'frozen', ySplit: 6, xSplit: 5 }];

  // ================= Pagato_Amazon =================
  const fat = [...inp.fatture].sort((a, b) => (a.dataPeriodo + a.ds + a.numero).localeCompare(b.dataPeriodo + b.ds + b.numero));
  const tPg = tabella(wsP, 'tPagato', 1, [
    'Quanto ha pagato Amazon: fatture "Incentivo stagionale"',
    'Cosa leggi: una riga per fattura incentivo. P1 e P2 possono arrivare in fatture separate (wk42) o in una sola (wk43): il confronto si fa sul totale della settimana.',
    'Come si compila: lo genera il sito dal modulo Fatture. Per aggiungere una fattura a mano bastano Numero, DS, Data periodo e Importo.',
    'Da dove arriva: fatture Amazon (Portale > Pagamenti > Guadagno), voce "Incentivo stagionale". Importi netti IVA. Data di emissione dall\'elenco del portale.',
  ], [
    { nome: 'N° fattura', nota: 'Numero fattura Amazon INV-...', val: i => fat[i].numero },
    { nome: 'DS', nota: 'Stazione della fattura.', val: i => fat[i].ds },
    { nome: 'Data periodo', nota: 'Data della riga fattura: per gli incentivi è la domenica di inizio della settimana di servizio.', fmt: DATA, val: i => xlDate(fat[i].dataPeriodo) },
    { nome: 'Inizio settimana', nota: 'Domenica della settimana di servizio. Formula.', fmt: DATA, val: (i, r) => ({ formula: `C${r}-WEEKDAY(C${r},1)+1`, result: xlDate(inizioSettimana(fat[i].dataPeriodo)) }) },
    { nome: 'Settimana', nota: 'AAAASS settimana Amazon di servizio.', val: (i, r) => ({ formula: `YEAR(D${r}+4)*100+WEEKNUM(D${r}+1,21)`, result: nSett(inizioSettimana(fat[i].dataPeriodo)) }) },
    { nome: 'Data emissione', nota: 'Data in cui Amazon ha emesso la fattura (portale). Serve per la scadenza del ricorso. Vuota = non disponibile.', fmt: DATA, val: i => (fat[i].dataEmissione ? xlDate(fat[i].dataEmissione!) : null) },
    { nome: 'Importo netto €', nota: 'Imponibile della riga Incentivo stagionale.', fmt: EUR2, val: i => fat[i].importoNetto },
    { nome: 'Stato portale', nota: 'Stato della fattura sul portale. "In revisione" = importo provvisorio.', val: i => fat[i].stato ?? null },
  ], fat.length);
  const PG = (c: string) => `Pagato_Amazon!$${c}$${tPg.primo}:$${c}$${MAXR}`;

  // ================= Verifica =================
  const righeV: { inizio: string; ds: string }[] = [];
  for (const s of settimane) for (const ds of dsList) righeV.push({ inizio: s, ds });
  const prov = new Set((inp.settimaneProvvisorie ?? []).map(x => `${x.inizio}|${x.ds}`));
  const nDs = dsList.length;
  // layout: recap DS (1), recap settimana (2), dettaglio (3). Ogni blocco = 4 righe di testo + 1 vuota + intestazione + righe (+ totale) + 2 vuote
  const hDsTit = 1;
  const hSeTit = hDsTit + 6 + nDs + 1 + 2;
  const hDeTit = hSeTit + 6 + settimane.length + 1 + 2;
  const det0 = hDeTit + 5;
  const D = (c: string) => `Verifica!$${c}$${det0 + 1}:$${c}$${det0 + righeV.length}`;
  const VC = (r: number) => `${C('C')},$C${r},${C('B')},$B${r}`;
  const VP = (r: number) => `${PG('B')},$C${r},${PG('D')},$B${r}`;
  const vv = (i: number) => verIdx.get(`${righeV[i].inizio}|${righeV[i].ds}`);
  const esitoF = (r: number) =>
    `IF(AND(H${r}=0,G${r}="nessun dato"),"Nessun dato",IF(H${r}=0,IF(G${r}<>"fattura","Stima: rotte non fatturate",IF(${OGGI}>N${r}+7,"Fattura mancante","In attesa di fattura")),` +
    `IF(L${r}="SI","Dati rotte provvisori",IF(ABS(J${r})<=${SOG},"OK",IF(J${r}>0,"Pagato in più: controlla rotte",IF(AND(D${r}>0,ABS(I${r}-E${r})<=${SOG}),"P1 non ancora pagato","Pagato in meno: valuta ricorso"))))))`;

  const sumCol = (c: string, a: number, b: number) => ({ formula: `SUM(${c}${a}:${c}${b})` });
  const tVd = tabella(wsV, 'tVerificaDS', hDsTit, [
    '1. Recap per stazione (solo settimane già fatturate)',
    'Cosa leggi: per ogni DS calcolato, pagato e differenza, sommando solo le settimane per cui la fattura incentivo è arrivata.',
    'Come si calcola: somma delle righe del dettaglio (tabella 3) con almeno una fattura. Così calcolato e pagato si confrontano sullo stesso perimetro.',
    'Da dove arriva: tabella 3 di questo foglio. Delta positivo = Amazon ha pagato di più.',
  ], [
    { nome: 'DS', nota: 'Stazione.', val: i => dsList[i] },
    { nome: 'Settimane fatturate', nota: 'Righe del dettaglio con almeno una fattura.', val: (i, r) => ({ formula: `COUNTIFS(${D('C')},A${r},${D('H')},">0")` }) },
    { nome: 'Calcolato €', nota: 'Calcolato totale sulle settimane fatturate.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${D('F')},${D('C')},A${r},${D('H')},">0")` }) },
    { nome: 'Pagato €', nota: 'Pagato sulle stesse settimane.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${D('I')},${D('C')},A${r},${D('H')},">0")` }) },
    { nome: 'Delta €', nota: 'Pagato - Calcolato.', fmt: EUR, val: (i, r) => ({ formula: `D${r}-C${r}` }) },
    { nome: 'Righe da controllare', nota: 'Settimane fatturate con esito diverso da OK.', val: (i, r) => ({ formula: `COUNTIFS(${D('C')},A${r},${D('H')},">0",${D('M')},"<>OK")` }) },
    { nome: 'Prossima scadenza ricorso', nota: 'Prima scadenza non ancora passata tra le righe "Pagato in meno".', fmt: DATA, val: (i, r) => ({ formula: `IF(COUNTIFS(${D('C')},A${r},${D('M')},"Pagato in meno: valuta ricorso",${D('P')},">="&${OGGI})=0,"",_xlfn.MINIFS(${D('P')},${D('C')},A${r},${D('M')},"Pagato in meno: valuta ricorso",${D('P')},">="&${OGGI}))` }) },
  ], nDs, { 0: 'TOTALE', 1: sumCol('B', hDsTit + 6, hDsTit + 5 + nDs), 2: sumCol('C', hDsTit + 6, hDsTit + 5 + nDs), 3: sumCol('D', hDsTit + 6, hDsTit + 5 + nDs), 4: sumCol('E', hDsTit + 6, hDsTit + 5 + nDs), 5: sumCol('F', hDsTit + 6, hDsTit + 5 + nDs) });
  if (tVd.ultimo + 3 !== hSeTit) throw new Error(`Verifica: recap settimana ${tVd.ultimo + 3} != ${hSeTit}`);

  const nS = settimane.length;
  const tVs = tabella(wsV, 'tVerificaSett', hSeTit, [
    '2. Recap per settimana (tutte le stazioni)',
    'Cosa leggi: per ogni settimana il calcolato di tutte le DS (anche stimato, se la settimana non è ancora fatturata) e, dopo la fattura, pagato e differenza.',
    'Come si calcola: somma del dettaglio per settimana. Pagato e delta solo sulle DS già fatturate.',
    'Da dove arriva: tabella 3 di questo foglio.',
  ], [
    { nome: 'Settimana', nota: 'AAAASS settimana Amazon.', val: i => nSett(settimane[i]) },
    { nome: 'Inizio settimana', nota: 'Domenica.', fmt: DATA, val: i => xlDate(settimane[i]) },
    { nome: 'Stazioni fatturate', nota: 'DS con almeno una fattura incentivo per la settimana.', val: (i, r) => ({ formula: `COUNTIFS(${D('B')},B${r},${D('H')},">0")` }) },
    { nome: 'Calcolato totale €', nota: 'Tutte le DS, anche stimate.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${D('F')},${D('B')},B${r})` }) },
    { nome: 'di cui non ancora in fattura €', nota: 'Parte del calcolato basata su forecast o portale.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${D('F')},${D('B')},B${r},${D('G')},"stima")` }) },
    { nome: 'Calcolato fatturato €', nota: 'Calcolato delle sole DS fatturate.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${D('F')},${D('B')},B${r},${D('H')},">0")` }) },
    { nome: 'Pagato €', nota: 'Pagato delle DS fatturate.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${D('I')},${D('B')},B${r},${D('H')},">0")` }) },
    { nome: 'Delta €', nota: 'Pagato - Calcolato fatturato.', fmt: EUR, val: (i, r) => ({ formula: `G${r}-F${r}` }) },
    { nome: 'Righe da controllare', nota: 'DS fatturate con esito diverso da OK.', val: (i, r) => ({ formula: `COUNTIFS(${D('B')},B${r},${D('H')},">0",${D('M')},"<>OK")` }) },
  ], nS, { 0: 'TOTALE', 3: sumCol('D', hSeTit + 6, hSeTit + 5 + nS), 4: sumCol('E', hSeTit + 6, hSeTit + 5 + nS), 5: sumCol('F', hSeTit + 6, hSeTit + 5 + nS), 6: sumCol('G', hSeTit + 6, hSeTit + 5 + nS), 7: sumCol('H', hSeTit + 6, hSeTit + 5 + nS) });
  if (tVs.ultimo + 3 !== hDeTit) throw new Error(`Verifica: dettaglio ${tVs.ultimo + 3} != ${hDeTit}`);

  const tDe = tabella(wsV, 'tVerifica', hDeTit, [
    '3. Dettaglio per settimana e stazione',
    'Cosa leggi: per ogni settimana di servizio e DS quanto risulta dal calcolo (ND + SD), quanto ha pagato Amazon, la differenza e cosa fare.',
    'Come si calcola: Calcolato = somma del foglio Calcolo; Pagato = somma delle fatture di Pagato_Amazon della stessa settimana e DS; Delta = Pagato - Calcolato.',
    'Esito: OK entro la soglia di Parametri; "Pagato in meno" = valuta il ricorso entro la scadenza; "Pagato in più" = Amazon conta rotte che nel registro fatture mancano.',
  ], [
    { nome: 'Settimana', nota: 'AAAASS settimana Amazon di servizio.', val: (i, r) => ({ formula: `YEAR(B${r}+4)*100+WEEKNUM(B${r}+1,21)`, result: nSett(righeV[i].inizio) }) },
    { nome: 'Inizio settimana', nota: 'Domenica di inizio settimana.', fmt: DATA, val: i => xlDate(righeV[i].inizio) },
    { nome: 'DS', nota: 'Stazione.', val: i => righeV[i].ds },
    { nome: 'Calcolato P1 €', nota: 'Somma P1 € del foglio Calcolo (ND + SD).', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('X')},${VC(r)})`, result: vv(i)?.calcolatoP1 ?? 0 }) },
    { nome: 'Calcolato P2 €', nota: 'Somma P2 € del foglio Calcolo (ND + SD).', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('U')},${VC(r)})`, result: vv(i)?.calcolatoP2 ?? 0 }) },
    { nome: 'Calcolato totale €', nota: 'P1 + P2 calcolati.', fmt: EUR, val: (i, r) => ({ formula: `D${r}+E${r}`, result: vv(i)?.calcolato ?? 0 }) },
    { nome: 'Fonte rotte', nota: 'fattura = consuntivo; stima = almeno un giorno da forecast o portale; nessun dato.', val: (i, r) => ({ formula: `IF(COUNTIFS(${VC(r)},${C('AB')},"stima")+COUNTIFS(${VC(r)},${C('AB')},"misto")>0,"stima",IF(COUNTIFS(${VC(r)},${C('AB')},"fattura")>0,"fattura","nessun dato"))` }) },
    { nome: 'N° fatture', nota: 'Quante fatture incentivo ci sono per questa settimana e DS (P1 e P2 possono essere separate).', val: (i, r) => ({ formula: `COUNTIFS(${VP(r)})`, result: vv(i)?.fatture.length ?? 0 }) },
    { nome: 'Pagato €', nota: 'Somma delle fatture incentivo. Vuoto = nessuna fattura.', fmt: EUR, val: (i, r) => ({ formula: `IF(H${r}=0,"",SUMIFS(${PG('G')},${VP(r)}))`, result: vv(i)?.pagato ?? '' }) },
    { nome: 'Delta €', nota: 'Pagato - Calcolato. Positivo = Amazon ha pagato di più.', fmt: EUR, val: (i, r) => ({ formula: `IF(H${r}=0,"",I${r}-F${r})`, result: vv(i)?.delta ?? '' }) },
    { nome: 'Delta %', nota: 'Delta / Calcolato.', fmt: PCT, val: (i, r) => ({ formula: `IF(OR(H${r}=0,F${r}=0),"",J${r}/F${r})` }) },
    { nome: 'Settimanali provvisorie', nota: 'SI se le fatture settimanali (rotte) di questa settimana e DS sono in revisione o riemesse con importo diverso: prima di contestare vanno riscaricate. Lo compila il sito.', val: i => (prov.has(`${righeV[i].inizio}|${righeV[i].ds}`) ? 'SI' : 'NO') },
    { nome: 'Esito', nota: 'Cosa fare. Stessa logica della pagina del sito.', larg: 30, val: (i, r) => ({ formula: esitoF(r), result: vv(i)?.esito ?? 'Nessun dato' }) },
    { nome: 'Fattura attesa entro', nota: 'Sabato della settimana + 2 settimane (FAQ D15).', fmt: DATA, val: (i, r) => ({ formula: `B${r}+7*${RIT}+6`, result: xlDate(addGiorni(righeV[i].inizio, 7 * p.settimaneRitardoFattura + 6)) }) },
    { nome: 'Data emissione', nota: 'Ultima data di emissione tra le fatture della riga.', fmt: DATA, val: (i, r) => ({ formula: `IF(H${r}=0,"",IF(_xlfn.MAXIFS(${PG('F')},${VP(r)})=0,"",_xlfn.MAXIFS(${PG('F')},${VP(r)})))` }) },
    { nome: 'Scadenza ricorso', nota: 'Emissione + giorni di Parametri (FAQ D16). Vuota se manca la data di emissione.', fmt: DATA, val: (i, r) => ({ formula: `IF(O${r}="","",O${r}+${GRIC})` }) },
    { nome: 'Giorni alla scadenza', nota: 'Scadenza - data di riferimento. Negativo = scaduto.', val: (i, r) => ({ formula: `IF(P${r}="","",P${r}-${OGGI})` }) },
    { nome: 'Rotte equivalenti al delta', nota: 'Delta / valore di una rotta in più (P1 + P2 del livello). Indicativo: dice "quante rotte" Amazon conta in più o in meno.', fmt: '0.0', val: (i, r) => ({ formula: `IF(H${r}=0,"",IFERROR(J${r}/_xlfn.MAXIFS(${C('AC')},${VC(r)}),""))` }) },
  ], righeV.length);
  if (tDe.h !== det0) throw new Error(`Verifica: posizione dettaglio errata ${tDe.h} != ${det0}`);
  wsV.getColumn(1).width = 14;

  // ================= Riepilogo =================
  const mesi = [...new Set(rotteOrd.map(r => r.data.slice(0, 7)))].sort();
  const isoW = [...new Set(rotteOrd.map(r => { const w = settimanaIso(r.data); return w.anno * 100 + w.settimana; }))].sort();
  const tR1 = tabella(wsR, 'tRiepDS', 1, [
    `Incentivi ${p.nome}: quanto vale per ogni stazione`,
    'Cosa leggi: incentivo calcolato per DS (ND + SD) su tutto il periodo, e quanta parte è ancora una stima (forecast o portale) invece che fatture.',
    'Come si calcola: somma delle colonne P2 € e P1 € del foglio Calcolo. Non si compila.',
    `Da dove arriva: fatture Amazon fino all'ultima settimana fatturata, poi portale/forecast. Generato dal sito il ${inp.generatoIl}.`,
  ], [
    { nome: 'DS', nota: 'Stazione.', val: i => dsList[i] },
    { nome: 'P2 € (rotte incrementali)', nota: 'Somma P2 € del Calcolo.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('U')},${C('C')},A${r})` }) },
    { nome: 'P1 € (rotte idonee)', nota: 'Somma P1 € del Calcolo.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('X')},${C('C')},A${r})` }) },
    { nome: 'Totale €', nota: 'P1 + P2.', fmt: EUR, val: (i, r) => ({ formula: `B${r}+C${r}` }) },
    { nome: 'di cui non ancora in fattura €', nota: 'Parte basata su settimane non ancora fatturate (stima o misto).', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('Y')},${C('C')},A${r},${C('AB')},"stima")+SUMIFS(${C('Y')},${C('C')},A${r},${C('AB')},"misto")` }) },
  ], nDs, { 0: 'TOTALE', 1: sumCol('B', 7, 6 + nDs), 2: sumCol('C', 7, 6 + nDs), 3: sumCol('D', 7, 6 + nDs), 4: sumCol('E', 7, 6 + nDs) });
  const tR2 = tabella(wsR, 'tRiepSett', tR1.ultimo + 3, [
    'Incentivi per settimana Amazon (domenica-sabato)',
    'Cosa leggi: totale di tutte le stazioni per settimana di servizio. Amazon li fattura 2 settimane dopo (FAQ D15).',
    'Come si calcola: somma del foglio Calcolo per settimana.',
    'Da dove arriva: foglio Calcolo.',
  ], [
    { nome: 'Settimana', nota: 'AAAASS settimana Amazon.', val: i => nSett(settimane[i]) },
    { nome: 'Inizio settimana', nota: 'Domenica.', fmt: DATA, val: i => xlDate(settimane[i]) },
    { nome: 'P2 €', nota: 'Somma P2.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('U')},${C('B')},B${r})` }) },
    { nome: 'P1 €', nota: 'Somma P1.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('X')},${C('B')},B${r})` }) },
    { nome: 'Totale €', nota: 'P1 + P2.', fmt: EUR, val: (i, r) => ({ formula: `C${r}+D${r}` }) },
    { nome: 'Fattura attesa entro', nota: 'Sabato + 2 settimane.', fmt: DATA, val: (i, r) => ({ formula: `B${r}+7*${RIT}+6` }) },
  ], nS);
  const tR3 = tabella(wsR, 'tRiepMese', tR2.ultimo + 3, [
    'Incentivi per mese di calendario (competenza)',
    'Cosa leggi: incentivo di competenza di ogni mese. Il P1 è esatto giorno per giorno; il P2 (settimanale) è ripartito sui giorni in proporzione alle rotte.',
    'Come si calcola: somma delle colonne "P1 € del giorno" e "P2 € del giorno" del foglio Rotte per mese.',
    'Da dove arriva: foglio Rotte (ripartizione) e Calcolo.',
  ], [
    { nome: 'Mese', nota: 'AAAAMM.', val: i => Number(mesi[i].replace('-', '')) },
    { nome: 'P1 €', nota: 'Somma P1 del giorno.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${R('N')},${R('E')},A${r})` }) },
    { nome: 'P2 €', nota: 'Somma P2 ripartito.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${R('O')},${R('E')},A${r})` }) },
    { nome: 'Totale €', nota: 'P1 + P2.', fmt: EUR, val: (i, r) => ({ formula: `B${r}+C${r}` }) },
  ], mesi.length);
  tabella(wsR, 'tRiepIso', tR3.ultimo + 3, [
    'Incentivi per settimana ISO (lunedì-domenica)',
    'Cosa leggi: come sopra ma per settimana ISO, per confrontarlo con gli altri report del sito che usano le settimane ISO.',
    'Come si calcola: somma delle colonne "P1 € del giorno" e "P2 € del giorno" del foglio Rotte per settimana ISO.',
    'Da dove arriva: foglio Rotte.',
  ], [
    { nome: 'Settimana ISO', nota: 'AAAASS.', val: i => isoW[i] },
    { nome: 'P1 €', nota: 'Somma P1 del giorno.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${R('N')},${R('D')},A${r})` }) },
    { nome: 'P2 €', nota: 'Somma P2 ripartito.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${R('O')},${R('D')},A${r})` }) },
    { nome: 'Totale €', nota: 'P1 + P2.', fmt: EUR, val: (i, r) => ({ formula: `B${r}+C${r}` }) },
  ], isoW.length);

  // ================= Rotte_griglia (vista come il vecchio foglio) =================
  const giorni: string[] = []; for (let d = settimane[0]; d <= addGiorni(settimane[nS - 1], 6); d = addGiorni(d, 1)) giorni.push(d);
  tabella(wsG, 'tGriglia', 1, [
    'Rotte giornaliere per stazione (vista a griglia, sola lettura)',
    'Cosa leggi: le rotte del foglio Rotte con un giorno per riga e una colonna per stazione/linea, come nel vecchio file.',
    'Come si calcola: SOMMA.PIÙ.SE sul foglio Rotte. Per correggere un numero si modifica il foglio Rotte, non questo.',
    'Da dove arriva: foglio Rotte.',
  ], [
    { nome: 'Data', nota: 'Giorno.', fmt: DATA, val: i => xlDate(giorni[i]) },
    { nome: 'Settimana', nota: 'AAAASS settimana Amazon.', val: (i, r) => ({ formula: `YEAR(A${r}-WEEKDAY(A${r},1)+5)*100+WEEKNUM(A${r}-WEEKDAY(A${r},1)+2,21)` }) },
    ...chiavi.map(k => ({ nome: k, nota: `Rotte idonee ${k} del giorno.`, val: (_i: number, r: number) => ({ formula: `SUMIFS(${R('I')},${R('H')},"${k}",${R('A')},$A${r})` }) })),
  ], giorni.length);

  // ================= Rotta_Max =================
  tabella(wsM, 'tRottaMax', 1, [
    'Rotta massima giornaliera per settimana',
    'Cosa leggi: per ogni stazione/linea (riga) e settimana (colonna) il numero più alto di rotte fatte in un solo giorno. Serve a vedere i picchi e la capacità richiesta.',
    'Come si calcola: MAX.PIÙ.SE sul foglio Rotte. Non si compila.',
    'Da dove arriva: foglio Rotte.',
  ], [
    { nome: 'Chiave', nota: 'DS + linea.', val: i => chiavi[i] },
    ...settimane.map(s => ({ nome: `W${String(nSett(s) % 100).padStart(2, '0')}`, nota: `Settimana che inizia domenica ${s.split('-').reverse().join('/')}.`, val: (_i: number, r: number) => ({ formula: `_xlfn.MAXIFS(${R('I')},${R('H')},$A${r},${R('B')},DATE(${s.slice(0, 4)},${Number(s.slice(5, 7))},${Number(s.slice(8, 10))}))` }) })),
  ], chiavi.length);

  // ================= Dashboard (primo foglio) =================
  // Titolare 16/12/2026 (docs/incentivi-peak/PROMPT_dashboard.md): totali finora e a fine Peak, stessa cosa per DS, ordine da
  // tendina (formule da Excel 2010: rango con CONTA.SE + INDICE/CONFRONTA, niente ORDINA.PER) e il perché di chi prende poco.
  const ORDINI = ['Stimato a fine Peak (dal più grande)', 'Pagato finora (dal più grande)', 'Anagrafico (A-Z)'] as const;
  const ESITO_MENO = 'Pagato in meno: valuta ricorso';
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const perDs = dsList.map((ds, i) => {
    const cc = calc.filter(c => c.ds === ds), ff = inp.fatture.filter(f => f.ds === ds), nd = cc.filter(c => c.linea === 'ND');
    const p1 = cc.reduce((t, c) => t + c.p1, 0), p2 = cc.reduce((t, c) => t + c.p2, 0);
    const giorniNd = nd.reduce((t, c) => t + c.giorniLavorati, 0), rotteNd = nd.reduce((t, c) => t + c.rotteSettimana, 0);
    const baseNd = p.baseline[`${ds} ND`] ?? null;
    const pr = inp.perche?.find(x => x.ds === ds);
    return {
      n: i + 1, ds, pagato: r2(ff.reduce((t, f) => t + f.importoNetto, 0)), nFatture: ff.length,
      maturato: r2(cc.filter(c => c.fonte === 'fattura').reduce((t, c) => t + c.totale, 0)), p1, p2, stima: r2(p1 + p2),
      rotte: cc.reduce((t, c) => t + c.rotteSettimana, 0), giorniNd, rotteNd, baseNd,
      mediaNd: giorniNd ? Math.round((rotteNd / giorniNd) * 10) / 10 : null,
      fattore: giorniNd && baseNd !== null ? Math.round((rotteNd / giorniNd - baseNd) * 10) / 10 : null,
      motivo: pr ? ({ solo_p1: 'Solo P1', sopra: 'Sopra la mediana', baseline: 'Baseline alta', rotte: 'Poche rotte' } as Record<string, string>)[pr.motivo] : undefined,
      frase: pr?.frase,
    };
  });
  const rango = (v: (x: (typeof perDs)[number]) => number) => (x: (typeof perDs)[number]) => perDs.filter(y => v(y) > v(x) || (v(y) === v(x) && y.n < x.n)).length + 1;
  const rgS = rango(x => x.stima), rgP = rango(x => x.pagato);
  const ordinati = [...perDs].sort((a, b) => rgS(a) - rgS(b));
  const scen = (nome: string) => inp.stress?.find(s => s.nome === nome)?.totale ?? null;
  const totStima = r2(calc.reduce((t, c) => t + c.totale, 0)), totPagato = r2(inp.fatture.reduce((t, f) => t + f.importoNetto, 0));
  const meno = ver.filter(v => v.esito === ESITO_MENO);

  const tDt = tabella(wsD, 'tDashTotali', 1, [
    `Incentivi ${p.nome}: dashboard`,
    'Cosa leggi: quanto ha già pagato Amazon, quanto abbiamo maturato sulle rotte già fatturate e quanto vale l\'incentivo a fine Peak (fatture + portale + forecast).',
    'Come si calcola: formule sui fogli Pagato_Amazon, Calcolo e Verifica: se cambi Rotte, Pagato_Amazon o Parametri cambia anche qui. La fascia ±10% è un valore del sito (stress test), non una formula.',
    `Da dove arriva: sito FleetDSP, ${inp.generatoIl}. Sotto: le DS nell'ordine scelto dalla tendina, con il perché.`,
  ], [
    { nome: 'Pagato finora €', nota: 'Somma delle fatture "Incentivo stagionale" (foglio Pagato_Amazon).', fmt: EUR, larg: 16, val: () => ({ formula: `SUM(${PG('G')})`, result: totPagato }) },
    { nome: 'Fatture incentivo', nota: 'Quante fatture incentivo ci sono nel foglio Pagato_Amazon.', larg: 16, val: () => ({ formula: `COUNTA(${PG('A')})`, result: inp.fatture.length }) },
    { nome: 'Maturato finora €', nota: 'Incentivo calcolato sulle settimane con tutte le rotte già in fattura (Calcolo, fonte "fattura"). Una parte può non essere ancora pagata: Amazon paga 2 settimane dopo.', fmt: EUR, larg: 18,
      val: () => ({ formula: `SUMIFS(${C('Y')},${C('AB')},"fattura")`, result: r2(calc.filter(c => c.fonte === 'fattura').reduce((t, c) => t + c.totale, 0)) }) },
    { nome: 'Stimato a fine Peak €', nota: 'Incentivo calcolato su tutte le settimane fino alla fine del P2: rotte da fattura dove ci sono, poi portale e forecast.', fmt: EUR, larg: 20, val: () => ({ formula: `SUM(${C('Y')})`, result: totStima }) },
    { nome: 'Se le rotte sono -10% €', nota: 'Stress test del sito: stimato a fine Peak con tutte le rotte giornaliere -10%. Valore fisso, non si ricalcola.', fmt: EUR, larg: 20, val: () => scen('Rotte -10%') },
    { nome: 'Se le rotte sono +10% €', nota: 'Stress test del sito: stimato a fine Peak con tutte le rotte giornaliere +10%. Valore fisso, non si ricalcola.', fmt: EUR, larg: 20, val: () => scen('Rotte +10%') },
    { nome: 'Ancora da incassare €', nota: 'Stimato a fine Peak - pagato finora.', fmt: EUR, larg: 20, val: () => ({ formula: 'D7-A7', result: r2(totStima - totPagato) }) },
    { nome: 'Pagato in meno €', nota: 'Somma delle differenze delle settimane con esito "Pagato in meno" nel foglio Verifica (sopra la soglia di Parametri). Se un ricorso è già stato deciso (contestato o lasciato perdere) lo dice la pagina del sito.', fmt: EUR, larg: 18,
      val: () => ({ formula: `-SUMIFS(${D('J')},${D('M')},"${ESITO_MENO}")`, result: r2(-meno.reduce((t, v) => t + (v.delta ?? 0), 0)) }) },
    { nome: 'di cui ricorso ancora possibile €', nota: 'Parte del pagato in meno con la scadenza del ricorso (emissione + giorni di Parametri) non ancora passata.', fmt: EUR, larg: 22,
      val: () => ({ formula: `-SUMIFS(${D('J')},${D('M')},"${ESITO_MENO}",${D('Q')},">=0")` }) },
    { nome: 'Settimane da controllare', nota: 'Settimane e DS già fatturate con esito diverso da OK nel foglio Verifica.', larg: 18, val: () => ({ formula: `COUNTIFS(${D('H')},">0",${D('M')},"<>OK")` }) },
  ], 1);
  if (tDt.primo !== 7) throw new Error('Dashboard: i totali devono stare in riga 7');
  wsD.getRow(7).font = { bold: true, size: 16 };
  wsD.getRow(7).height = 28;
  const ORD = '$B$9';
  wsD.getCell('A9').value = 'Ordine delle DS:';
  wsD.getCell('A9').font = { bold: true };
  const cOrd = wsD.getCell('B9');
  cOrd.value = ORDINI[0];
  cOrd.font = { bold: true };
  cOrd.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
  cOrd.note = 'Scegli dalla tendina come ordinare le DS nella tabella qui sotto.';
  cOrd.dataValidation = { type: 'list', allowBlank: false, formulae: [`"${ORDINI.join(',')}"`] };
  wsD.mergeCells('B9:D9');

  // Tabella di appoggio (in fondo): una riga per DS in ordine alfabetico, con i ranghi. La tabella in vista la legge con INDICE/CONFRONTA.
  const hDs = 11, a0 = hDs + 6 + nDs + 1 + 2; // titolo appoggio: dopo la tabella per DS (con riga totale) e 2 righe vuote
  const AP = (c: string) => `$${c}$${a0 + 6}:$${c}$${a0 + 5 + nDs}`;
  const AT = (r: number) => `IFERROR(IF(INDEX(${PAR.base},MATCH(B${r}&" SD",${PAR.chiave},0))="","",INDEX(${PAR.base},MATCH(B${r}&" SD",${PAR.chiave},0))),"")`;
  const crF = (r: number) => `IF(Q${r}>0," "&Q${r}&" giorni con CR sotto il 100% (P2 a metà prezzo, P1 perso quel giorno).","")`;
  const datiF = (r: number) => `M${r}&" rotte al giorno, baseline "&L${r}&": "&N${r}&" rotte in più al giorno"`;
  const fraseF = (r: number) =>
    `IF(T${r}="Solo P1","Nessuna baseline next day: solo P1 (12 € a rotta next day, 7 € same day, nel periodo del P1)"&IF(${AT(r)}<>""," e P2 sul same day (baseline "&${AT(r)}&")","")&"."&${crF(r)},` +
    `IF(T${r}="Sopra la mediana","Sopra la mediana delle DS. "&${datiF(r)}&IF(P${r}>0,", "&ROUND(G${r}/P${r},1)&" € per rotta sopra la baseline","")&"."&${crF(r)},` +
    `IF(T${r}="Baseline alta","Baseline alta: le rotte superano la baseline del "&ROUND((O${r}-1)*100,0)&"% (DS mediana "&ROUND((MEDIAN(${AP('O')})-1)*100,0)&"%). "&${datiF(r)}&"."&${crF(r)},` +
    `"Poche rotte: "&M${r}&" al giorno contro "&ROUND(MEDIAN(${AP('S')}),1)&" della DS mediana (baseline "&L${r}&")."&${crF(r)})))`;
  const tAp = (() => tabella(wsD, 'tDashAppoggio', a0, [
    'Dati di appoggio della dashboard (non modificare)',
    'Cosa leggi: una riga per DS in ordine alfabetico con i numeri che servono alla tabella sopra, il motivo e la posizione in ogni ordine.',
    'Come si calcola: SOMMA.PIÙ.SE su Pagato_Amazon e Calcolo. Il perché confronta le DS con una baseline next day: chi sta sotto la mediana dell\'incentivo ha "Baseline alta" se le sue rotte superano la baseline meno delle altre (rotte / baseline rispetto alla mediana), "Poche rotte" se è piccola (rotte al giorno rispetto alla mediana). Vale il motivo più lontano dalla mediana.',
    'Da dove arriva: fogli Pagato_Amazon, Calcolo e Parametri. Stessa regola della pagina Premi di Natale da Amazon del sito.',
  ], [
    { nome: 'N°', nota: 'Posizione in ordine alfabetico.', val: i => perDs[i].n },
    { nome: 'DS', nota: 'Stazione.', val: i => perDs[i].ds },
    { nome: 'Pagato €', nota: 'Fatture incentivo della DS.', fmt: EUR, val: (i, r) => ({ formula: `ROUND(SUMIFS(${PG('G')},${PG('B')},B${r}),2)`, result: perDs[i].pagato }) },
    { nome: 'N° fatture', nota: 'Fatture incentivo della DS.', val: (i, r) => ({ formula: `COUNTIFS(${PG('B')},B${r},${PG('A')},"<>")`, result: perDs[i].nFatture }) },
    { nome: 'Maturato €', nota: 'Calcolato sulle settimane con rotte tutte da fattura.', fmt: EUR, val: (i, r) => ({ formula: `ROUND(SUMIFS(${C('Y')},${C('C')},B${r},${C('AB')},"fattura"),2)`, result: perDs[i].maturato }) },
    { nome: 'P1 €', nota: 'P1 di tutto il Peak.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('X')},${C('C')},B${r})`, result: perDs[i].p1 }) },
    { nome: 'P2 €', nota: 'P2 di tutto il Peak.', fmt: EUR, val: (i, r) => ({ formula: `SUMIFS(${C('U')},${C('C')},B${r})`, result: perDs[i].p2 }) },
    { nome: 'Stimato €', nota: 'P1 + P2 a fine Peak.', fmt: EUR, val: (i, r) => ({ formula: `ROUND(F${r}+G${r},2)`, result: perDs[i].stima }) },
    { nome: 'Rotte P2', nota: 'Rotte di tutte le linee nei giorni lavorati del P2.', val: (i, r) => ({ formula: `SUMIFS(${C('G')},${C('C')},B${r})`, result: perDs[i].rotte }) },
    { nome: 'Giorni next day', nota: 'Giorni lavorati next day del P2 (somma delle settimane).', val: (i, r) => ({ formula: `SUMIFS(${C('F')},${C('C')},B${r},${C('D')},"ND")`, result: perDs[i].giorniNd }) },
    { nome: 'Rotte next day', nota: 'Rotte next day del P2.', val: (i, r) => ({ formula: `SUMIFS(${C('G')},${C('C')},B${r},${C('D')},"ND")`, result: perDs[i].rotteNd }) },
    { nome: 'Baseline next day', nota: 'Da Parametri. Vuota = nessun P2 next day.', val: (i, r) => ({ formula: `IFERROR(IF(INDEX(${PAR.base},MATCH(B${r}&" ND",${PAR.chiave},0))="","",INDEX(${PAR.base},MATCH(B${r}&" ND",${PAR.chiave},0))),"")`, result: perDs[i].baseNd ?? '' }) },
    { nome: 'Rotte next day al giorno', nota: 'Rotte next day / giorni next day, a un decimale.', val: (i, r) => ({ formula: `IF(J${r}=0,"",ROUND(K${r}/J${r},1))`, result: perDs[i].mediaNd ?? '' }) },
    { nome: 'Rotte in più al giorno', nota: 'Rotte next day al giorno - baseline: è il numero che decide il livello del P2.', val: (i, r) => ({ formula: `IF(OR(M${r}="",L${r}=""),"",ROUND(K${r}/J${r}-L${r},1))`, result: perDs[i].fattore ?? '' }) },
    { nome: 'Rotte / baseline', nota: 'Rotte next day al giorno / baseline. 1,20 = 20% sopra la baseline.', fmt: '0.000', val: (i, r) => ({ formula: `IF(OR(M${r}="",L${r}="",L${r}=0),"",ROUND(K${r}/J${r}/L${r},3))` }) },
    { nome: 'Rotte incrementali', nota: 'Rotte sopra la baseline pagate nel P2 (tutte le linee).', val: (i, r) => ({ formula: `SUMIFS(${C('Q')},${C('C')},B${r})+SUMIFS(${C('T')},${C('C')},B${r})` }) },
    { nome: 'Giorni CR sotto 100%', nota: 'Giorni del P2 con CR sotto 100%.', val: (i, r) => ({ formula: `SUMIFS(${C('R')},${C('C')},B${r})` }) },
    { nome: 'Stimato per confronto', nota: 'Stimato arrotondato, solo per le DS con baseline next day: serve alla mediana.', val: (i, r) => ({ formula: `IF(O${r}="","",ROUND(H${r},0))` }) },
    { nome: 'Rotte al giorno per confronto', nota: 'Solo per le DS con baseline next day: serve alla mediana.', val: (i, r) => ({ formula: `IF(O${r}="","",M${r})` }) },
    { nome: 'Motivo', nota: 'Solo P1 / Sopra la mediana / Baseline alta / Poche rotte.', val: (i, r) => ({ formula: `IF(O${r}="","Solo P1",IF(R${r}>=MEDIAN(${AP('R')}),"Sopra la mediana",IF(O${r}/MEDIAN(${AP('O')})<=S${r}/MEDIAN(${AP('S')}),"Baseline alta","Poche rotte")))`, result: perDs[i].motivo }) },
    { nome: 'Perché', nota: 'Frase con i numeri.', larg: 60, val: (i, r) => ({ formula: fraseF(r), result: perDs[i].frase }) },
    { nome: 'Posizione per stimato', nota: 'Dal più grande. A parità vale l\'ordine alfabetico.', val: (i, r) => ({ formula: `COUNTIF(${AP('H')},">"&H${r})+COUNTIFS(${AP('H')},H${r},${AP('A')},"<"&A${r})+1`, result: rgS(perDs[i]) }) },
    { nome: 'Posizione per pagato', nota: 'Dal più grande. A parità vale l\'ordine alfabetico.', val: (i, r) => ({ formula: `COUNTIF(${AP('C')},">"&C${r})+COUNTIFS(${AP('C')},C${r},${AP('A')},"<"&A${r})+1`, result: rgP(perDs[i]) }) },
    { nome: 'Posizione scelta', nota: 'Posizione nell\'ordine scelto dalla tendina in B9.', val: (i, r) => ({ formula: `IF(${ORD}="${ORDINI[1]}",W${r},IF(${ORD}="${ORDINI[2]}",A${r},V${r}))`, result: rgS(perDs[i]) }) },
  ], nDs))();

  const IX = (c: string, r: number) => `INDEX(${AP(c)},MATCH($A${r},${AP('X')},0))`;
  const tDd = tabella(wsD, 'tDashDS', hDs, [
    'Incentivo per DS',
    'Cosa leggi: per ogni DS pagato finora, maturato, stimato a fine Peak, quanto manca da incassare, il peso sul totale e perché prende tanto o poco. L\'ordine si sceglie dalla tendina in B9.',
    'Come si calcola: le stesse formule dei totali, DS per DS (tabella di appoggio in fondo al foglio). Barra = stimato in proporzione alla DS più grande.',
    'Da dove arriva: fogli Pagato_Amazon, Calcolo e Parametri.',
  ], [
    { nome: 'Posizione', nota: 'Posizione nell\'ordine scelto.', val: i => i + 1 },
    { nome: 'DS', nota: 'Stazione.', val: (i, r) => ({ formula: IX('B', r), result: ordinati[i].ds }) },
    { nome: 'Pagato finora €', nota: 'Fatture "Incentivo stagionale" della DS.', fmt: EUR, val: (i, r) => ({ formula: IX('C', r), result: ordinati[i].pagato }) },
    { nome: 'Fatture', nota: 'Quante fatture incentivo.', val: (i, r) => ({ formula: IX('D', r), result: ordinati[i].nFatture }) },
    { nome: 'Maturato finora €', nota: 'Calcolato sulle settimane con rotte tutte da fattura.', fmt: EUR, val: (i, r) => ({ formula: IX('E', r), result: ordinati[i].maturato }) },
    { nome: 'Stimato a fine Peak €', nota: 'P1 + P2 di tutto il Peak (fatture, poi portale e forecast).', fmt: EUR, val: (i, r) => ({ formula: IX('H', r), result: ordinati[i].stima }) },
    { nome: 'Ancora da incassare €', nota: 'Stimato a fine Peak - pagato finora.', fmt: EUR, val: (i, r) => ({ formula: `F${r}-C${r}`, result: r2(ordinati[i].stima - ordinati[i].pagato) }) },
    { nome: 'Peso sul totale', nota: 'Stimato della DS / stimato di tutte le DS.', fmt: PCT, val: (i, r) => ({ formula: `IFERROR(F${r}/SUM(${AP('H')}),0)`, result: totStima ? ordinati[i].stima / totStima : 0 }) },
    { nome: 'Barra', nota: 'Stimato a fine Peak in proporzione alla DS più grande (30 caratteri = la più grande).', larg: 32,
      val: (i, r) => ({ formula: `IFERROR(REPT("█",ROUND(F${r}/MAX(${AP('H')})*30,0)),"")`, result: '█'.repeat(Math.round((ordinati[i].stima / Math.max(...perDs.map(x => x.stima), 1)) * 30)) }) },
    { nome: 'Rotte next day al giorno', nota: 'Media del P2.', val: (i, r) => ({ formula: IX('M', r), result: ordinati[i].mediaNd ?? '' }) },
    { nome: 'Baseline next day', nota: 'Rotte al giorno di riferimento date da Amazon.', val: (i, r) => ({ formula: IX('L', r), result: ordinati[i].baseNd ?? '' }) },
    { nome: 'Rotte in più al giorno', nota: 'Media - baseline: decide il livello del P2.', val: (i, r) => ({ formula: IX('N', r), result: ordinati[i].fattore ?? '' }) },
    { nome: '€ per rotta', nota: 'Stimato / rotte del P2 (tutte le linee).', fmt: EUR2, val: (i, r) => ({ formula: `IFERROR(F${r}/${IX('I', r)},"")`, result: ordinati[i].rotte ? ordinati[i].stima / ordinati[i].rotte : '' }) },
    { nome: 'Motivo', nota: 'Solo P1 (niente baseline next day), Sopra la mediana, Baseline alta (le rotte superano poco la baseline), Poche rotte (DS piccola).', larg: 18, val: (i, r) => ({ formula: IX('T', r), result: ordinati[i].motivo }) },
    { nome: 'Perché', nota: 'La spiegazione con i numeri. Stessa regola della pagina Premi di Natale da Amazon del sito.', larg: 90, val: (i, r) => ({ formula: IX('U', r), result: ordinati[i].frase }) },
  ], nDs, { 0: 'TOTALE', 2: sumCol('C', hDs + 6, hDs + 5 + nDs), 3: sumCol('D', hDs + 6, hDs + 5 + nDs), 4: sumCol('E', hDs + 6, hDs + 5 + nDs), 5: sumCol('F', hDs + 6, hDs + 5 + nDs), 6: sumCol('G', hDs + 6, hDs + 5 + nDs) });
  if (tDd.ultimo + 3 !== a0 || tAp.primo !== a0 + 6) throw new Error(`Dashboard: appoggio in riga ${a0}, attesa ${tDd.ultimo + 3}`);
  // Altezza fissa delle righe con il perché (titolare 16/12/2026): Excel non alza da solo le righe di un testo a formula che va a capo.
  // La frase di una riga cambia con l'ordine scelto, quindi tutte le righe prendono l'altezza della frase più lunga.
  const piuLunga = Math.max(...perDs.map(x => x.frase?.length ?? 0), 0) || 200;
  const altezza = (larg: number) => Math.max(1, Math.ceil(piuLunga / (larg * 0.9))) * 15 + 3; // ~0,9 caratteri per unità di larghezza, 15 pt per riga
  for (let r = tDd.primo; r < tDd.primo + nDs; r++) {
    wsD.getRow(r).height = altezza(90);
    wsD.getRow(r).alignment = { vertical: 'middle' };
    wsD.getCell(`O${r}`).alignment = { wrapText: true, vertical: 'middle' };
  }
  for (let r = tAp.primo; r <= tAp.ultimo; r++) {
    wsD.getRow(r).height = altezza(60);
    wsD.getCell(`U${r}`).alignment = { wrapText: true, vertical: 'top' };
  }
  const DASH = (c: string) => `Dashboard!$${c}$${tDd.primo}:$${c}$${tDd.primo + nDs - 1}`;

  // ================= Controlli =================
  const controlli: [string, string, string, string][] = [
    ['Totale Riepilogo = totale Calcolo', `ROUND(SUM(Riepilogo!D7:D${6 + nDs})-SUM(${C('Y')}),2)`, '0', 'Se diverso: una DS del Calcolo non è nel Riepilogo.'],
    ['Totale ripartito per giorno = totale Calcolo', `ROUND(SUM(${R('N')})+SUM(${R('O')})-SUM(${C('Y')}),0)`, '0', 'Se diverso: righe di Rotte fuori dalla griglia del Calcolo.'],
    ['Righe di Rotte senza riga di Calcolo', `SUMPRODUCT((Rotte!$I$7:$I$${MAXR}>0)*((Rotte!$L$7:$L$${MAXR}+Rotte!$M$7:$M$${MAXR})>0)*(COUNTIFS(${C('E')},Rotte!$H$7:$H$${MAXR},${C('B')},Rotte!$B$7:$B$${MAXR})=0))`, '0', 'Stazione o settimana nuova: rigenera il file dal sito.'],
    ['Fatture incentivo non abbinate a una riga di Verifica', `SUMPRODUCT((Pagato_Amazon!$A$${tPg.primo}:$A$${MAXR}<>"")*(COUNTIFS(${D('C')},Pagato_Amazon!$B$${tPg.primo}:$B$${MAXR},${D('B')},Pagato_Amazon!$D$${tPg.primo}:$D$${MAXR})=0))`, '0', 'Fattura di una DS o settimana fuori perimetro (es. DS nuova).'],
    ['Errori nelle formule del Calcolo', `SUMPRODUCT(--ISERROR(Calcolo!$A$${tCa.primo}:$AD$${tCa.ultimo}))`, '0', 'Deve essere 0.'],
    ['Errori nelle formule della Verifica', `SUMPRODUCT(--ISERROR(Verifica!$A$${det0 + 1}:$R$${det0 + righeV.length}))`, '0', 'Deve essere 0.'],
    ['Giorni con rotte da stima (forecast/portale)', `COUNTIFS(${R('K')},"<>fattura",${R('A')},"<>")`, 'info', 'Più sono, più il totale è una previsione.'],
    ['Giorni senza dato CR (assunta 100%)', `COUNTIFS(${R('J')},"",${R('A')},"<>")`, 'info', 'Dato CR mancante: vedi Dati mancanti.'],
    ['Righe di Calcolo con rotte ma senza baseline', `COUNTIFS(${C('I')},"",${C('G')},">0")`, 'info', 'Solo P1 (es. DVN5/DVN6). Se è una DS nuova serve la baseline.'],
    ['Settimane fatturate con esito diverso da OK', `COUNTIFS(${D('H')},">0",${D('M')},"<>OK")`, 'info', 'Da guardare nel foglio Verifica.'],
    ['Totale Dashboard = totale Calcolo', `ROUND(SUM(${DASH('F')})-SUM(${C('Y')}),0)`, '0', 'Se diverso: una DS del Calcolo manca nella Dashboard.'],
    ['Pagato Dashboard = totale Pagato_Amazon', `ROUND(SUM(${DASH('C')})-SUM(${PG('G')}),0)`, '0', 'Se diverso: in Pagato_Amazon c\'è una fattura con una DS fuori dalle stazioni del Peak.'],
    ['Posizioni della Dashboard ripetute', `SUMPRODUCT(--(COUNTIF(Dashboard!$X$${tAp.primo}:$X$${tAp.ultimo},Dashboard!$X$${tAp.primo}:$X$${tAp.ultimo})>1))`, '0', 'Deve essere 0: ogni DS ha la sua posizione nell\'ordine scelto.'],
  ];
  const tK = tabella(wsK, 'tControlli', 1, [
    'Controlli automatici del file',
    'Cosa leggi: verifiche che il file sia coerente. "Atteso 0" deve dare 0; "info" è un numero da tenere d\'occhio.',
    'Come si calcola: formule sugli altri fogli, si aggiornano da sole se modifichi Rotte, Pagato_Amazon o Parametri.',
    'Da dove arriva: tutti i fogli.',
  ], [
    { nome: 'Controllo', nota: 'Cosa si verifica.', larg: 50, val: i => controlli[i][0] },
    { nome: 'Valore', nota: 'Risultato della formula.', val: i => ({ formula: controlli[i][1] }) },
    { nome: 'Atteso', nota: '0 = deve essere zero; info = solo informativo.', val: i => controlli[i][2] },
    { nome: 'Esito', nota: 'OK / DA VERIFICARE.', val: (_i, r) => ({ formula: `IF(C${r}="info","info",IF(B${r}=0,"OK","DA VERIFICARE"))` }) },
    { nome: 'Cosa fare', nota: 'Azione suggerita.', larg: 60, val: i => controlli[i][3] },
  ], controlli.length);
  let next = tK.ultimo + 3;
  if (inp.stress?.length) {
    const st = inp.stress;
    const tS = tabella(wsK, 'tStress', next, [
      'Stress test (valori calcolati dal sito al momento dell\'export)',
      'Cosa leggi: quanto cambia l\'incentivo totale se cambiano le variabili che lo muovono davvero (rotte, CR, regole non confermate) e cosa succede senza P1 o senza P2.',
      'Come si calcola: il sito ricalcola tutto il periodo con la stessa logica del foglio Calcolo, una volta per scenario. Questi numeri NON si aggiornano se modifichi il file.',
      `Da dove arriva: libreria incentivi-peak del sito, ${inp.generatoIl}.`,
    ], [
      { nome: 'Scenario', nota: 'Nome dello scenario.', larg: 32, val: i => st[i].nome },
      { nome: 'Descrizione', nota: 'Cosa cambia rispetto alla base.', larg: 60, val: i => st[i].descrizione },
      { nome: 'P1 €', nota: 'P1 del periodo.', fmt: EUR, val: i => st[i].p1 },
      { nome: 'P2 €', nota: 'P2 del periodo.', fmt: EUR, val: i => st[i].p2 },
      { nome: 'Totale €', nota: 'P1 + P2.', fmt: EUR, val: i => st[i].totale },
      { nome: 'Delta vs base €', nota: 'Totale scenario - totale base.', fmt: EUR, val: i => st[i].delta },
      { nome: 'Delta %', nota: 'Delta / base, in punti percentuali.', fmt: '0.0', val: i => st[i].deltaPct },
    ], st.length);
    next = tS.ultimo + 3;
  }
  if (inp.tracciabilita?.length) {
    const tr = inp.tracciabilita;
    const tT = tabella(wsK, 'tTracciabilita', next, [
      'Da dove arriva ogni numero',
      'Cosa leggi: per ogni dato chiave la fonte, come viene trasformato e dove è contestabile.',
      'Come si calcola: testo generato dal sito.',
      'Da dove arriva: sito FleetDSP.',
    ], [
      { nome: 'Dato', nota: 'Dato chiave.', larg: 30, val: i => tr[i].dato },
      { nome: 'Fonte', nota: 'Sistema/file e perimetro.', larg: 40, val: i => tr[i].fonte },
      { nome: 'Trasformazione', nota: 'Filtri e regole applicate.', larg: 50, val: i => tr[i].trasformazione },
      { nome: 'Punto debole', nota: 'Dove il numero è contestabile.', larg: 50, val: i => tr[i].puntoDebole },
    ], tr.length);
    next = tT.ultimo + 3;
  }
  const dm = inp.datiMancanti?.length ? inp.datiMancanti : ['Nessuno'];
  tabella(wsK, 'tDatiMancanti', next, [
    'Dati mancanti per chiudere il calcolo',
    'Cosa leggi: elenco secco di cosa manca. Finché mancano, i numeri collegati sono stime o non si possono verificare.',
    'Come si calcola: il sito controlla cosa non ha (CR, date di emissione, fatture attese, baseline, regole da confermare).',
    'Da dove arriva: sito FleetDSP.',
  ], [{ nome: 'Dato mancante', nota: 'Cosa serve e da dove prenderlo.', larg: 110, val: i => dm[i] }], dm.length);

  // ================= Leggimi =================
  const righeL: [string, boolean][] = [
    [`Incentivi ${p.nome}: calcolo, verifica del pagato e stime`, true],
    [`Generato dal sito FleetDSP il ${inp.generatoIl}. Il file è tutto a formule: se cambi un numero in Rotte, Pagato_Amazon o Parametri si ricalcola tutto.`, false],
    ['', false],
    ['Come si legge', true],
    ['Dashboard (primo foglio): pagato finora, maturato, stimato a fine Peak e ancora da incassare, in totale e per DS, nell\'ordine scelto dalla tendina, con il perché di chi prende poco (baseline alta o poche rotte).', false],
    ['Riepilogo: quanto vale l\'incentivo per stazione, settimana Amazon, mese di calendario e settimana ISO.', false],
    ['Verifica: quanto ha pagato Amazon contro quanto risulta dal calcolo, per settimana e DS, con esito e scadenza del ricorso.', false],
    ['Pagato_Amazon: le fatture "Incentivo stagionale" dal modulo Fatture del sito.', false],
    ['Calcolo: tutti i passaggi del calcolo P1 e P2 per settimana e stazione/linea.', false],
    ['Rotte: le rotte idonee per giorno (fatture, portale o forecast) e la CR. È il foglio da cui parte tutto.', false],
    ['Rotte_griglia e Rotta_Max: viste di sola lettura delle rotte.', false],
    ['Parametri: baseline, importi, periodi e regole. Le regole non confermate si cambiano dalla tendina.', false],
    ['Controlli: verifiche automatiche, stress test, da dove arriva ogni numero e dati mancanti.', false],
    ['', false],
    ['Regole verificate sulle fatture wk41-wk44 2026', true],
    ['P2: per DS e linea, media rotte per giorno lavorato - baseline, arrotondato per eccesso = livello; incrementali = rotte - baseline x giorni; importi FAQ D11.', false],
    ['P1: 12 € per rotta ND e 7 € per rotta SD, qualsiasi durata, nei giorni CR 100% dal 11/10 al 21/11.', false],
    ['DVN5 e DVN6 hanno fatture proprie e non si sommano a DVN1. La fattura incentivo arriva 2 settimane dopo; ricorso entro 14 giorni dall\'emissione.', false],
  ];
  righeL.forEach(([t, b], i) => { const c = wsL.getCell(i + 1, 1); c.value = t; if (b) c.font = { bold: true, size: i === 0 ? 14 : 12 }; });
  wsL.getColumn(1).width = 140;

  return wb;
}
