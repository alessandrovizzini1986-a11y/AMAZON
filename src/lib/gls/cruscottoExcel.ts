/**
 * L'Excel del cruscotto GLS (titolare 28/12/2026: «con tutte le formule, in modo che in maniera chiara un essere umano possa toccare con
 * mano, capire e fare le prove del 9»). Le righe del mandato sono scritte come arrivano; ogni conto è una formula. In «Giornate» le righe
 * di un autista sono tutte in fila: così ogni suo numero è la somma di poche righe vicine, e toccandolo si vede quali. Il file resta
 * leggero (nessuna formula di un autista legge tutto il foglio) e ha già tutti i valori: si apre subito. Puro: le letture sono in
 * `src/lib/gls/cruscottoExcelDati.ts`. Stesse regole di `src/domain/gls/autistiKpi.ts`: se cambia una regola lì, va cambiata la formula qui.
 */
import ExcelJS from "exceljs";
import { allargaNote, xlsxPerExcel } from "@/lib/incentivi-peak/xlsx";
import { NOME_GRUPPO, type GruppoMezzo } from "@/domain/gls/controllo";
import { MIN_GIORNATE, MIN_PUNTI, NOME_VERSO, OSCILLAZIONI, resaDi, verso } from "@/domain/gls/autistiKpi";
import { ANTRACITE, DA, EUR, GIALLO, GMA, GRIGIO, LINK, MUTO, NUM, PCT, TESTO, VERDE, DATA, f, foglio, giorno, grassetto, intesta, metti, pieno, scritta, type Colonna } from "./mattinaExcel";

/** Una giornata di un autista (con due palmari è una riga sola). `chi` null = non si sa chi guidava: una riga per palmare. */
export type GiornataXls = { chi: string | null; data: string; adesso: boolean; palmari: string; /** quasi sempre uno */ parti: { gruppo: GruppoMezzo; affidate: number; consegnate: number }[]; affidate: number; consegnate: number; rotte: number; ritiri: number; ritiriFatti: number; /** null = manca la stampa */ senzaMotivo: number | null; /** pacchi affidati nelle rotte con la stampa */ conStampa: number; /** minuti in giro; null = nel log mancano gli orari */ minuti: number | null; /** consegnati nelle rotte che hanno gli orari */ consegnateConOre: number };
export type DatiExcelCruscotto = {
  settimane: number; dal: string; al: string; primaDal: string; primaAl: string; scaricatoIl: string;
  /** gli autisti usciti adesso, nell'ordine della pagina */ autisti: { chi: string; nome: string; gruppo: GruppoMezzo }[]; /** i nomi di chi c'era solo prima */ altriNomi: Record<string, string>;
  /** i top offender della pagina, in ordine */ top: string[];
  giornate: GiornataXls[]; perSettimana: { nome: string; rotte: number; affidate: number; consegnate: number; ritiri: number; ritiriFatti: number }[];
  motivi: { nome: string; noi: boolean; ora: number; prima: number }[]; penali: { giorno: string; numero: string; causale: string; chi: string | null; palmare: number | null; euro: number }[] | null;
  /** il mandato intero di ogni giorno, letto a parte: tutte le righe, e quelle che non sono rotte nostre (terzi, righe senza giornata) */
  mandato: { data: string; adesso: boolean; affidate: number; consegnate: number; altreAffidate: number; altreConsegnate: number }[];
  /** i numeri come li scrive la pagina */ sito: { voce: string; valore: number; di: "affidati" | "consegnati" | "ritiri" | "ritiriFatti" | "rotte" | "senzaMotivo" | "affidatiPrima" | "consegnatiPrima" | "autisti" | "migliorano" | "peggiorano" | "penali"; }[];
};
const S = "Giornate", A = "Autisti", R = "Regole", D = "Giorni", P = "Penali", M = "Motivi", PUNTI = `+0.0" punti";-0.0" punti";0.0" punti"`, SEGNO = "+#,##0;-#,##0;0", DEC = "0.0";
const nomeGruppo = (g: GruppoMezzo) => (g === "NON ABBINATO" ? "mezzo non conosciuto" : NOME_GRUPPO[g]);
const IGNOTO = "non si sa chi guidava";

const C_AUTISTI: readonly Colonna[] = [
  { t: "Autista", w: 28, nota: "Tocca il nome: ti porta alle sue giornate, nel foglio «Giornate». L'ordine è quello della pagina: in testa chi riporta più pacchi degli altri." }, { t: "Mezzo", w: 20, nota: "Il mezzo con cui è uscito più spesso, dal log di GLS." },
  { t: "Giornate", w: 10, fmt: NUM, nota: "FORMULA: conta le sue righe di adesso." }, { t: "Pacchi affidati", w: 11, fmt: NUM, nota: "FORMULA: somma delle sue righe di adesso." }, { t: "Consegnati", w: 11, fmt: NUM, nota: "FORMULA: somma delle sue righe di adesso. A mano più lasciati al GLS Point." }, { t: "Resa", w: 9, fmt: PCT, nota: "FORMULA: consegnati ÷ affidati." },
  { t: "Giornate prima", w: 10, fmt: NUM, tinta: ANTRACITE, nota: "FORMULA: conta le sue righe del periodo prima." }, { t: "Affidati prima", w: 11, fmt: NUM, tinta: ANTRACITE, nota: "FORMULA: somma delle sue righe del periodo prima." }, { t: "Consegnati prima", w: 11, fmt: NUM, tinta: ANTRACITE, nota: "FORMULA: somma delle sue righe del periodo prima." }, { t: "Resa prima", w: 9, fmt: PCT, tinta: ANTRACITE, nota: "FORMULA: consegnati prima ÷ affidati prima. Vuota = prima non risulta in giro." },
  { t: "Quanto è cambiata", w: 12, fmt: PUNTI, tinta: VERDE, nota: "FORMULA: resa − resa prima, in punti." }, { t: "Quanto deve cambiare per contare", w: 13, fmt: `0.0" punti"`, tinta: VERDE, nota: "FORMULA: il più grande tra il cambio minimo e le sue oscillazioni (foglio «Regole»). Chi ha giornate molto diverse tra loro deve cambiare di più." },
  { t: "Andamento", w: 16, tinta: VERDE, nota: "FORMULA: «migliora» o «peggiora» se il cambio supera quello che serve, se no «stabile». Con poche giornate non si dice niente." },
  { t: "Rispetto agli altri", w: 12, fmt: SEGNO, tinta: VERDE, nota: "FORMULA: somma della colonna «Riportati in più». Con il più, riporta più pacchi di chi guida lo stesso mezzo. È l'ordine dei top offender." },
  { t: "Ritiri", w: 9, fmt: NUM, nota: "FORMULA: somma delle sue righe." }, { t: "Ritiri fatti", w: 9, fmt: NUM, nota: "FORMULA: somma delle sue righe." }, { t: "Ritiri fatti %", w: 9, fmt: PCT, nota: "FORMULA: fatti ÷ ritiri." },
  { t: "Senza un motivo", w: 10, fmt: NUM, nota: "FORMULA: pacchi tornati senza un motivo del cliente. Vuoto = mancano le stampe." }, { t: "Consegne all'ora", w: 10, fmt: DEC, nota: "FORMULA: consegnati ÷ ore in giro, sulle giornate con gli orari nel log." },
  { t: "Penali, 26 settimane", w: 10, fmt: NUM, tinta: ANTRACITE, nota: "FORMULA: conta le righe con il suo nome nel foglio «Penali»." }, { t: "Penali, euro", w: 12, fmt: EUR, tinta: ANTRACITE, nota: "FORMULA: somma delle righe con il suo nome nel foglio «Penali»." },
];
const C_GIORNATE: readonly Colonna[] = [
  { t: "Autista", w: 28, nota: "Chi guidava, dal log di GLS. In fondo le rotte di cui non si sa." }, { t: "Giorno", w: 16, fmt: DATA, nota: "Dal mandato." }, { t: "Periodo", w: 10, nota: "«adesso» o «prima»: i due periodi che si confrontano." }, { t: "Palmare", w: 11, nota: "Il codice di GLS. Due se quel giorno ne ha avuti due." }, { t: "Mezzo", w: 20, nota: "Dal log e dalla scheda del mezzo." },
  { t: "Affidati", w: 10, fmt: NUM, nota: "Dal mandato: pacchi usciti con lui." }, { t: "Consegnati", w: 11, fmt: NUM, nota: "Dal mandato: a mano più GLS Point." }, { t: "Resa del giorno", w: 9, fmt: PCT, nota: "FORMULA: consegnati ÷ affidati." },
  { t: "Consegnati attesi", w: 11, fmt: DEC, tinta: VERDE, nota: "FORMULA: affidati × la resa di chi guida lo stesso mezzo (foglio «Regole»)." }, { t: "Riportati in più", w: 11, fmt: "+0.0;-0.0;0.0", tinta: VERDE, nota: "FORMULA: attesi − consegnati." }, { t: "Scarto al quadrato", w: 12, fmt: "#,##0.0", tinta: VERDE, nota: "FORMULA: (consegnati − la sua resa del periodo × affidati)². Serve a misurare quanto ballano le sue giornate." },
  { t: "Ritiri", w: 8, fmt: NUM, nota: "Dal mandato: fatti più non fatti." }, { t: "Ritiri fatti", w: 8, fmt: NUM, nota: "Dal mandato." }, { t: "Senza un motivo", w: 10, fmt: NUM, nota: "Dalla stampa delle consegne. Vuoto = la stampa manca, non è zero." }, { t: "Affidati con la stampa", w: 11, fmt: NUM, nota: "Pacchi delle rotte che hanno la stampa: è la base per «ogni 100 pacchi»." },
  { t: "Ore in giro", w: 9, fmt: "0.00", nota: "Dal log: rientro − partenza, in ore. Vuoto = gli orari mancano o non sono in ordine." }, { t: "Consegnati con gli orari", w: 11, fmt: NUM, nota: "I consegnati delle rotte che hanno le ore: servono per le consegne all'ora." }, { t: "Rotte", w: 8, fmt: NUM, nota: "Quasi sempre una." },
];
const C_GIORNI: readonly Colonna[] = [
  { t: "Giorno", w: 16, fmt: DATA, nota: "Ogni giorno che ha il mandato." }, { t: "Periodo", w: 10, nota: "«adesso» o «prima»." }, { t: "Affidati, le nostre rotte", w: 12, fmt: NUM, nota: "FORMULA: somma del foglio «Giornate» per quel giorno." }, { t: "Consegnati, le nostre rotte", w: 12, fmt: NUM, nota: "FORMULA: somma del foglio «Giornate» per quel giorno." }, { t: "Resa", w: 9, fmt: PCT, nota: "FORMULA: consegnati ÷ affidati." }, { t: "Scarto al quadrato", w: 14, fmt: "#,##0", nota: "FORMULA: (consegnati − resa del periodo × affidati)². Serve a dire se GLS nel suo insieme migliora." },
  { t: "Altre righe: affidati", w: 12, fmt: NUM, tinta: ANTRACITE, nota: "Dal mandato: le motrici di terzi e le righe senza una giornata di lavoro. Non sono rotte nostre." }, { t: "Altre righe: consegnati", w: 12, fmt: NUM, tinta: ANTRACITE, nota: "Come sopra." }, { t: "Mandato intero: affidati", w: 12, fmt: NUM, tinta: ANTRACITE, nota: "Tutte le righe del mandato di quel giorno: è il numero che trovi nel file di GLS e in «Com'è andata GLS»." }, { t: "Mandato intero: consegnati", w: 12, fmt: NUM, tinta: ANTRACITE, nota: "Come sopra." },
  { t: "Torna?", w: 12, tinta: VERDE, nota: "FORMULA: nostre + altre = mandato intero, per affidati e consegnati." },
];
const C_PENALI: readonly Colonna[] = [{ t: "Giorno", w: 14, fmt: GMA, nota: "Il giorno vero: quello della stampa, non del mandato." }, { t: "Numero", w: 18, nota: "La spedizione o il ritiro scritto nella penale." }, { t: "Penale", w: 44, nota: "La causale scritta da GLS." }, { t: "Palmare", w: 10, nota: "Dalla stampa. Per un ritiro viene dalla zona, se quel giorno era di un palmare solo." }, { t: "Autista", w: 28, nota: "Chi aveva quel palmare, dal log." }, { t: "Euro", w: 12, fmt: EUR, nota: "Dal mandato." }];
const C_SETT: readonly Colonna[] = [{ t: "Settimana", w: 34, nota: "Da lunedì a domenica." }, { t: "Rotte", w: 10, fmt: NUM, nota: "Dal mandato: solo le nostre." }, { t: "Pacchi affidati", w: 12, fmt: NUM, nota: "Dal mandato." }, { t: "Consegnati", w: 12, fmt: NUM, nota: "Dal mandato." }, { t: "Resa", w: 9, fmt: PCT, nota: "FORMULA: consegnati ÷ affidati." }, { t: "Pacchi per rotta", w: 10, fmt: DEC, nota: "FORMULA: affidati ÷ rotte." }, { t: "Ritiri", w: 10, fmt: NUM, nota: "Dal mandato." }, { t: "Ritiri fatti", w: 10, fmt: NUM, nota: "Dal mandato." }, { t: "Ritiri fatti %", w: 10, fmt: PCT, nota: "FORMULA: fatti ÷ ritiri." }];
const C_MOTIVI: readonly Colonna[] = [{ t: "Motivo", w: 46, nota: "Dalle stampe delle consegne." }, { t: "Dipende da noi", w: 12, nota: "«sì» = dipende da chi consegna, o nessuno ha scritto il perché." }, { t: "Adesso", w: 11, fmt: NUM, nota: "Pacchi non consegnati." }, { t: "Quota", w: 9, fmt: PCT, nota: "FORMULA: sul totale di adesso." }, { t: "Prima", w: 11, fmt: NUM, nota: "Pacchi non consegnati nel periodo prima." }, { t: "Quota prima", w: 9, fmt: PCT, nota: "FORMULA: sul totale di prima." }];

const somma = <T,>(xs: readonly T[], g: (x: T) => number) => xs.reduce((s, x) => s + g(x), 0), rap = (a: number, b: number) => (b ? a / b : null);

export function excelCruscotto(d: DatiExcelCruscotto): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook(); wb.creator = "FleetDSP"; wb.created = new Date(d.scaricatoIl);
  const libero = (nome: string, colore: string) => wb.addWorksheet(nome, { views: [{ showGridLines: false }], properties: { tabColor: { argb: colore } }, pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const riep = libero("Riepilogo", VERDE);
  const a = foglio(wb, A, `Autista per autista: ultime ${d.settimane} settimane contro le ${d.settimane} prima`, "Blu: adesso. Grigio: prima. Verde: il giudizio. Tocca un numero e leggi la formula: dice quali righe di «Giornate» somma.", C_AUTISTI);
  const s = foglio(wb, S, "Le giornate, una per riga", "Prima gli autisti nell'ordine del foglio «Autisti», poi chi c'era solo prima, in fondo le rotte senza autista. Non cambiare l'ordine delle righe: le formule contano su quello.", C_GIORNATE);
  const w = foglio(wb, "Settimane", "Settimana per settimana", "Le ultime 26 settimane. La prima e l'ultima possono non essere intere.", C_SETT);
  const m = foglio(wb, M, "Perché i pacchi tornano indietro", "Solo le rotte che hanno la stampa delle consegne.", C_MOTIVI);
  const x = foglio(wb, P, "Penali ritrovate nelle stampe, ultime 26 settimane", d.penali ? "Arrivano uno o due mesi dopo il fatto: quelle delle ultime settimane mancano ancora." : "Quando ho preparato il file non riuscivo a leggerle: scaricalo di nuovo tra poco.", C_PENALI);
  const k = libero(R, "FFF2C230"), prova = libero("Prova del nove", ANTRACITE), g = foglio(wb, D, "Giorno per giorno, contro il mandato intero di GLS", "Le nostre rotte più le altre righe devono dare il mandato intero. Se non torna, la colonna verde lo dice.", C_GIORNI, ANTRACITE), come = libero("Come si legge", ANTRACITE);
  const testata = (ws: ExcelJS.Worksheet, titolo: string, spiega: string) => { ws.addRow([titolo]).font = scritta({ bold: true, size: 14 }); ws.addRow([spiega]).font = scritta({ color: { argb: MUTO } }); };

  // ---- Regole: le celle gialle si cambiano, e i giudizi si rifanno
  k.columns = [{ width: 52 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 90 }];
  testata(k, "Le regole: qui si scrive", "Le celle gialle si possono cambiare: «Andamento» si rifà per tutti. Allora in «Prova del nove» chi migliora e chi peggiora non torna più con il sito: è giusto così."); k.addRow([]); intesta(k, ["Regola", "Valore", "", "", "Cosa vuol dire"]);
  const par: [string, number, string, string][] = [
    ["Cambio minimo", MIN_PUNTI * 100, `0.0" punti"`, "Sotto, la resa è «stabile» anche se cambia di poco."],
    ["Quante volte le sue oscillazioni", OSCILLAZIONI, "0.00", "Il cambio deve essere più grande di così. Con 1,64 un autista su dieci risulta cambiato anche per puro caso; con il solo cambio minimo sarebbero sette su dieci."],
    ["Giornate minime, in ognuno dei due periodi", MIN_GIORNATE, "0", "Con meno giornate non si dà un giudizio."],
  ];
  for (const [t, v, fmt, spiega] of par) { const r = k.addRow([t, v, "", "", spiega]); r.getCell(2).fill = pieno(GIALLO); r.getCell(2).numFmt = fmt; r.getCell(5).alignment = TESTO; }
  const MINP = `${R}!$B$5`, OSC = `${R}!$B$6`, MING = `${R}!$B$7`;
  k.addRow([]); intesta(k, ["Tipo di mezzo: con chi si confronta un autista", "Affidati", "Consegnati", "Resa", "Cosa vuol dire"]);

  // ---- Giornate: le righe di ogni autista in fila, prima adesso e poi prima
  const noti = new Set(d.autisti.map((y) => y.chi)), usati = new Map<string, number>(), nomi = new Map<string, string>();
  // due schede con lo stesso nome (da somministrato a dipendente) devono restare due: le penali si contano per nome
  const nome = (chi: string) => { let n = nomi.get(chi); if (!n) { const base = d.autisti.find((y) => y.chi === chi)?.nome ?? d.altriNomi[chi] ?? chi, q = (usati.get(base) ?? 0) + 1; usati.set(base, q); n = q > 1 ? `${base} (${q})` : base; nomi.set(chi, n); } return n; };
  for (const y of d.autisti) nome(y.chi);
  const inFila = (xs: GiornataXls[]) => xs.sort((p, q) => Number(q.adesso) - Number(p.adesso) || p.data.localeCompare(q.data) || p.palmari.localeCompare(q.palmari));
  const di = new Map<string, GiornataXls[]>(); for (const y of d.giornate) { const c = y.chi ?? ""; di.set(c, [...(di.get(c) ?? []), y]); }
  const solo = [...di.keys()].filter((c) => c && !noti.has(c)).sort((p, q) => nome(p).localeCompare(nome(q))), fila = [...d.autisti.map((y) => y.chi), ...solo].flatMap((c) => inFila(di.get(c) ?? [])).concat(inFila(di.get("") ?? []));
  const ULT = DA + fila.length - 1, col = (c: string) => `${S}!$${c}$${DA}:$${c}$${Math.max(ULT, DA)}`;
  // i gruppi: quello di chi non ha un mezzo noto si confronta con tutti
  const ora = d.giornate.filter((y) => y.adesso), prima = d.giornate.filter((y) => !y.adesso), gruppi = [...new Set(ora.flatMap((y) => y.parti.map((q) => q.gruppo)))].filter((q) => q !== "NON ABBINATO").sort(), rigaGruppo = new Map<GruppoMezzo, number>(), metro = new Map<GruppoMezzo, number>();
  const tot = { a: somma(ora, (y) => y.affidate), c: somma(ora, (y) => y.consegnate), ap: somma(prima, (y) => y.affidate), cp: somma(prima, (y) => y.consegnate) };
  // una giornata con due mezzi diversi (rara) ha «due mezzi»: nella resa di ogni mezzo i suoi pacchi si aggiungono a mano
  const unico = (y: GiornataXls) => (new Set(y.parti.map((q) => q.gruppo)).size === 1 ? y.parti[0].gruppo : null), scrittoG = (y: GiornataXls) => { const u = unico(y); return u ? nomeGruppo(u) : "due mezzi"; };
  return riempi();

  function riempi(): ExcelJS.Workbook {
    for (const q of gruppi) {
      const n = k.rowCount + 1, sue = ora.flatMap((y) => y.parti.filter((z) => z.gruppo === q)), af = somma(sue, (z) => z.affidate), co = somma(sue, (z) => z.consegnate);
      const miste = ora.filter((y) => !unico(y)).flatMap((y) => y.parti.filter((z) => z.gruppo === q)), piu = (g2: (z: GiornataXls["parti"][number]) => number) => miste.map((z) => `+${g2(z)}`).join("");
      const r = k.addRow([nomeGruppo(q), f(`SUMIFS(${col("F")},${col("C")},"adesso",${col("E")},A${n})${piu((z) => z.affidate)}`, af), f(`SUMIFS(${col("G")},${col("C")},"adesso",${col("E")},A${n})${piu((z) => z.consegnate)}`, co), f(`IF(B${n}=0,"",C${n}/B${n})`, rap(co, af)), `La resa di tutti quelli che guidano questo mezzo, adesso.${miste.length ? " I numeri aggiunti in fondo alla formula sono delle giornate con due mezzi." : ""}`]);
      r.getCell(2).numFmt = r.getCell(3).numFmt = NUM; r.getCell(4).numFmt = "0.00%"; rigaGruppo.set(q, n); metro.set(q, rap(co, af) ?? 0);
    }
    { const n = k.rowCount + 1, r = k.addRow([nomeGruppo("NON ABBINATO"), f(`SUMIFS(${col("F")},${col("C")},"adesso")`, tot.a), f(`SUMIFS(${col("G")},${col("C")},"adesso")`, tot.c), f(`IF(B${n}=0,"",C${n}/B${n})`, rap(tot.c, tot.a)), "Non si sa che mezzo è: il confronto è con tutte le nostre rotte."]); r.getCell(2).numFmt = r.getCell(3).numFmt = NUM; r.getCell(4).numFmt = "0.00%"; rigaGruppo.set("NON ABBINATO", n); metro.set("NON ABBINATO", rap(tot.c, tot.a) ?? 0); }
    const cella = (q: GruppoMezzo) => `${R}!$D$${rigaGruppo.get(q)}`;

    // dove stanno le righe di ognuno
    const pezzi = new Map<string, { ora: [number, number] | null; prima: [number, number] | null }>(); fila.forEach((y, i) => { if (!y.chi) return; const n = DA + i, z = pezzi.get(y.chi) ?? { ora: null, prima: null }, q = y.adesso ? "ora" : "prima"; z[q] = z[q] ? [z[q]![0], n] : [n, n]; pezzi.set(y.chi, z); });
    const rigaA = new Map(d.autisti.map((y, i) => [y.chi, DA + i])), resa = (chi: string, adesso: boolean) => { const xs = (di.get(chi) ?? []).filter((y) => y.adesso === adesso && y.affidate > 0); return resaDi(xs); };
    const rese = new Map(d.autisti.map((y) => [y.chi, { ora: resa(y.chi, true), prima: resa(y.chi, false) }]));
    for (const [i, y] of fila.entries()) {
      const n = DA + i, riga = y.chi ? rigaA.get(y.chi) : undefined, ry = y.chi && riga ? rese.get(y.chi)![y.adesso ? "ora" : "prima"].resa : null, attesi = somma(y.parti, (q) => q.affidate * metro.get(q.gruppo)!), u = unico(y);
      metti(s, C_GIORNATE, [y.chi ? nome(y.chi) : IGNOTO, giorno(y.data), y.adesso ? "adesso" : "prima", y.palmari, scrittoG(y), y.affidate, y.consegnate, f(`IF(F${n}=0,"",G${n}/F${n})`, rap(y.consegnate, y.affidate)),
        y.adesso ? f(u ? `F${n}*${cella(u)}` : y.parti.map((q) => `${q.affidate}*${cella(q.gruppo)}`).join("+"), attesi) : null, y.adesso ? f(`I${n}-G${n}`, attesi - y.consegnate) : null,
        riga && ry !== null ? f(`(G${n}-${A}!$${y.adesso ? "F" : "J"}$${riga}*F${n})^2`, (y.consegnate - ry * y.affidate) ** 2) : null, y.ritiri, y.ritiriFatti, y.senzaMotivo, y.senzaMotivo === null ? null : y.conStampa, y.minuti === null ? null : y.minuti / 60, y.minuti === null ? null : y.consegnateConOre, y.rotte]);
    }
    if (fila.length) s.autoFilter = { from: { row: DA - 1, column: 1 }, to: { row: ULT, column: C_GIORNATE.length } };

    // ---- Autisti: ogni formula legge solo le righe di quell'autista
    const pen = d.penali ?? [], ULTP = DA + Math.max(1, pen.length) - 1, ultA = DA + d.autisti.length - 1, giudizi: string[] = [];
    for (const [i, y] of d.autisti.entries()) {
      const n = DA + i, z = pezzi.get(y.chi)!, q = (c: string, t: [number, number] | null) => (t ? `${S}!${c}${t[0]}:${c}${t[1]}` : null), xs = (di.get(y.chi) ?? []), o = xs.filter((v) => v.adesso), pr = xs.filter((v) => !v.adesso), r = rese.get(y.chi)!, sue = pen.filter((v) => v.chi === y.chi);
      const sum = (c: string, t: [number, number] | null, v: number) => (t ? f(`SUM(${q(c, t)})`, v) : f("0", 0)), diff = r.ora.resa !== null && r.prima.resa !== null ? r.ora.resa - r.prima.resa : null, serve = diff === null ? null : Math.max(MIN_PUNTI, OSCILLAZIONI * Math.sqrt(r.ora.varianza + r.prima.varianza));
      const varF = (t: [number, number] | null, tot_: string) => (t && t[1] > t[0] ? `COUNTIF(${q("F", t)},">0")/MAX(1,COUNTIF(${q("F", t)},">0")-1)*SUM(${q("K", t)})/${tot_}^2` : "0"), v = verso(r.ora, r.prima), giu = NOME_VERSO[v].nome; giudizi.push(giu);
      const stampa = o.filter((t) => t.senzaMotivo !== null), ore = somma(o.filter((t) => t.minuti !== null), (t) => t.minuti!) / 60, nOra = z.ora ? `COUNTIF(${q("F", z.ora)},">0")` : "0", nPrima = z.prima ? `COUNTIF(${q("F", z.prima)},">0")` : "0";
      const rr = metti(a, C_AUTISTI, [nome(y.chi), nomeGruppo(y.gruppo), f(z.ora ? `COUNT(${q("B", z.ora)})` : "0", o.length), sum("F", z.ora, r.ora.affidate), sum("G", z.ora, r.ora.consegnate), f(`IF(D${n}=0,"",E${n}/D${n})`, r.ora.resa),
        f(z.prima ? `COUNT(${q("B", z.prima)})` : "0", pr.length), sum("F", z.prima, r.prima.affidate), sum("G", z.prima, r.prima.consegnate), f(`IF(H${n}=0,"",I${n}/H${n})`, r.prima.resa),
        f(`IF(OR(F${n}="",J${n}=""),"",(F${n}-J${n})*100)`, diff === null ? null : diff * 100), f(`IF(OR(F${n}="",J${n}=""),"",MAX(${MINP},${OSC}*100*SQRT(${varF(z.ora, `D${n}`)}+${varF(z.prima, `H${n}`)})))`, serve === null ? null : serve * 100),
        f(`IF(${nOra}<${MING},"${NOME_VERSO.pochi.nome}",IF(${nPrima}<${MING},"${NOME_VERSO.manca.nome}",IF(ABS(K${n})<L${n}-0.0000001,"${NOME_VERSO.stabile.nome}",IF(K${n}>0,"${NOME_VERSO.migliora.nome}","${NOME_VERSO.peggiora.nome}"))))`, giu),
        sum("J", z.ora, somma(o, (t) => somma(t.parti, (g2) => g2.affidate * metro.get(g2.gruppo)!) - t.consegnate)), sum("L", z.ora, somma(o, (t) => t.ritiri)), sum("M", z.ora, somma(o, (t) => t.ritiriFatti)), f(`IF(O${n}=0,"",P${n}/O${n})`, rap(somma(o, (t) => t.ritiriFatti), somma(o, (t) => t.ritiri))),
        f(z.ora ? `IF(COUNT(${q("N", z.ora)})=0,"",SUM(${q("N", z.ora)}))` : `""`, stampa.length ? somma(stampa, (t) => t.senzaMotivo!) : null), f(z.ora ? `IF(SUM(${q("P", z.ora)})=0,"",SUM(${q("Q", z.ora)})/SUM(${q("P", z.ora)}))` : `""`, rap(somma(o, (t) => t.consegnateConOre), ore)),
        d.penali ? f(`COUNTIF(${P}!$E$${DA}:$E$${ULTP},A${n})`, sue.length) : null, d.penali ? f(`SUMIF(${P}!$E$${DA}:$E$${ULTP},A${n},${P}!$F$${DA}:$F$${ULTP})`, somma(sue, (t) => t.euro)) : null]);
      if (z.ora) { rr.getCell(1).value = { text: nome(y.chi), hyperlink: `#'${S}'!A${z.ora[0]}` }; rr.getCell(1).font = scritta({ color: { argb: LINK }, underline: true }); }
    }
    const rosso = { type: "pattern", pattern: "solid", bgColor: { argb: "FFFDE2E1" } } as ExcelJS.Fill, verde = { type: "pattern", pattern: "solid", bgColor: { argb: "FFDDF3E4" } } as ExcelJS.Fill;
    if (d.autisti.length) {
      a.autoFilter = { from: { row: DA - 1, column: 1 }, to: { row: ultA, column: C_AUTISTI.length } };
      a.addConditionalFormatting({ ref: `M${DA}:M${ultA}`, rules: [{ type: "cellIs", operator: "equal", priority: 1, formulae: [`"${NOME_VERSO.peggiora.nome}"`], style: { fill: rosso } }, { type: "cellIs", operator: "equal", priority: 2, formulae: [`"${NOME_VERSO.migliora.nome}"`], style: { fill: verde } }] });
      const t = (c: string) => `SUM(${c}${DA}:${c}${ultA})`, n = ultA + 1, conChi = ora.filter((y) => y.chi), priChi = prima.filter((y) => y.chi && noti.has(y.chi)), sm = conChi.filter((y) => y.senzaMotivo !== null), T = (g2: (y: GiornataXls) => number, xs = conChi) => somma(xs, g2);
      metti(a, C_AUTISTI, [`Totale, ${d.autisti.length} autisti`, "", f(t("C"), conChi.length), f(t("D"), T((y) => y.affidate)), f(t("E"), T((y) => y.consegnate)), f(`IF(D${n}=0,"",E${n}/D${n})`, rap(T((y) => y.consegnate), T((y) => y.affidate))), f(t("G"), priChi.length), f(t("H"), T((y) => y.affidate, priChi)), f(t("I"), T((y) => y.consegnate, priChi)), f(`IF(H${n}=0,"",I${n}/H${n})`, rap(T((y) => y.consegnate, priChi), T((y) => y.affidate, priChi))),
        null, null, "", f(t("N"), T((y) => somma(y.parti, (g2) => g2.affidate * metro.get(g2.gruppo)!) - y.consegnate)), f(t("O"), T((y) => y.ritiri)), f(t("P"), T((y) => y.ritiriFatti)), f(`IF(O${n}=0,"",P${n}/O${n})`, rap(T((y) => y.ritiriFatti), T((y) => y.ritiri))), f(t("R"), T((y) => y.senzaMotivo!, sm)), null, d.penali ? f(t("T"), pen.filter((y) => y.chi && noti.has(y.chi)).length) : null, d.penali ? f(t("U"), somma(pen.filter((y) => y.chi && noti.has(y.chi)), (y) => y.euro)) : null], "totale");
    }

    // ---- Settimane, motivi, penali
    for (const y of d.perSettimana) { const n = w.rowCount + 1; metti(w, C_SETT, [y.nome, y.rotte, y.affidate, y.consegnate, f(`IF(C${n}=0,"",D${n}/C${n})`, rap(y.consegnate, y.affidate)), f(`IF(B${n}=0,"",C${n}/B${n})`, rap(y.affidate, y.rotte)), y.ritiri, y.ritiriFatti, f(`IF(G${n}=0,"",H${n}/G${n})`, rap(y.ritiriFatti, y.ritiri))]); }
    { const u = w.rowCount, n = u + 1, t = (c: string, g2: (y: (typeof d.perSettimana)[number]) => number) => f(`SUM(${c}${DA}:${c}${u})`, somma(d.perSettimana, g2)), v = d.perSettimana; if (v.length) metti(w, C_SETT, ["Totale", t("B", (y) => y.rotte), t("C", (y) => y.affidate), t("D", (y) => y.consegnate), f(`D${n}/C${n}`, rap(somma(v, (y) => y.consegnate), somma(v, (y) => y.affidate))), f(`C${n}/B${n}`, rap(somma(v, (y) => y.affidate), somma(v, (y) => y.rotte))), t("G", (y) => y.ritiri), t("H", (y) => y.ritiriFatti), f(`IF(G${n}=0,"",H${n}/G${n})`, rap(somma(v, (y) => y.ritiriFatti), somma(v, (y) => y.ritiri)))], "totale"); }
    const mo = somma(d.motivi, (y) => y.ora), mp = somma(d.motivi, (y) => y.prima), ULTM = DA + d.motivi.length - 1, TM = ULTM + 1;
    for (const y of d.motivi) { const n = m.rowCount + 1; metti(m, C_MOTIVI, [y.nome, y.noi ? "sì" : "no", y.ora, f(`IF($C$${TM}=0,"",C${n}/$C$${TM})`, rap(y.ora, mo)), y.prima, f(`IF($E$${TM}=0,"",E${n}/$E$${TM})`, rap(y.prima, mp))]); }
    if (d.motivi.length) metti(m, C_MOTIVI, ["Totale", "", f(`SUM(C${DA}:C${ULTM})`, mo), f(`IF(C${TM}=0,"",SUM(D${DA}:D${ULTM}))`, mo ? 1 : null), f(`SUM(E${DA}:E${ULTM})`, mp), f(`IF(E${TM}=0,"",SUM(F${DA}:F${ULTM}))`, mp ? 1 : null)], "totale");
    for (const y of pen) metti(x, C_PENALI, [giorno(y.giorno), y.numero, y.causale, y.palmare, y.chi ? nome(y.chi) : IGNOTO, y.euro]);
    if (pen.length) metti(x, C_PENALI, ["Totale", "", "", "", f(`COUNTA(B${DA}:B${ULTP})`, pen.length), f(`SUM(F${DA}:F${ULTP})`, somma(pen, (y) => y.euro))], "totale").getCell(5).numFmt = NUM;

    // ---- Giorni: le nostre rotte più le altre righe danno il mandato intero
    const resaOra = rap(tot.c, tot.a), resaPri = rap(tot.cp, tot.ap), perData = new Map<string, { a: number; c: number }>(); for (const y of d.giornate) { const z = perData.get(y.data) ?? { a: 0, c: 0 }; z.a += y.affidate; z.c += y.consegnate; perData.set(y.data, z); }
    const ULTD = DA + d.mandato.length - 1; let stortiG = 0; const quad = { ora: 0, prima: 0 }, gio = { ora: 0, prima: 0 };
    // la riga del riepilogo con la resa dei due periodi
    const R_RESA = 11;
    for (const y of d.mandato) {
      const n = g.rowCount + 1, z = perData.get(y.data) ?? { a: 0, c: 0 }, rs = (y.adesso ? resaOra : resaPri) ?? 0, sc = z.a ? (z.c - rs * z.a) ** 2 : 0, ok = z.a + y.altreAffidate === y.affidate && z.c + y.altreConsegnate === y.consegnate; if (!ok) stortiG++; if (z.a) { quad[y.adesso ? "ora" : "prima"] += sc; gio[y.adesso ? "ora" : "prima"]++; }
      metti(g, C_GIORNI, [giorno(y.data), y.adesso ? "adesso" : "prima", f(`SUMIFS(${col("F")},${col("B")},A${n})`, z.a), f(`SUMIFS(${col("G")},${col("B")},A${n})`, z.c), f(`IF(C${n}=0,"",D${n}/C${n})`, rap(z.c, z.a)), f(`(D${n}-Riepilogo!$${y.adesso ? "B" : "C"}$${R_RESA}*C${n})^2`, sc), y.altreAffidate, y.altreConsegnate, y.affidate, y.consegnate, f(`IF(AND(C${n}+G${n}=I${n},D${n}+H${n}=J${n}),"torna","NON TORNA")`, ok ? "torna" : "NON TORNA")]);
    }
    const dg = (c: string) => `${D}!$${c}$${DA}:$${c}$${Math.max(ULTD, DA)}`;
    if (d.mandato.length) metti(g, C_GIORNI, ["Totale", "", ...(["C", "D"] as const).map((c, i) => f(`SUM(${c}${DA}:${c}${ULTD})`, somma([...perData.values()], (z) => (i ? z.c : z.a)))), null, null, ...(["G", "H", "I", "J"] as const).map((c, i) => f(`SUM(${c}${DA}:${c}${ULTD})`, somma(d.mandato, (y) => [y.altreAffidate, y.altreConsegnate, y.affidate, y.consegnate][i]))), f(`IF(COUNTIF(K${DA}:K${ULTD},"NON TORNA")=0,"torna","NON TORNA")`, stortiG ? "NON TORNA" : "torna")], "totale");

    // ---- Prova del nove
    prova.columns = [{ width: 52 }, { width: 18 }, { width: 18 }, { width: 14 }, { width: 14 }, { width: 60 }];
    testata(prova, "Prova del nove: questo file contro la pagina del sito", "A sinistra il conto rifatto qui con le formule, accanto il numero del sito. In fondo, lo stesso numero trovato per due strade."); prova.addRow([]); intesta(prova, ["Cosa", "Rifatto qui", "Sul sito, o per un'altra strada", "Differenza", "Torna?", "Come si rifà"]);
    const sa = (c: string, per: string) => `SUMIFS(${col(c)},${col("C")},"${per}")`, conta = (nomeV: string) => (d.autisti.length ? `COUNTIF(${A}!$M$${DA}:$M$${ultA},"${nomeV}")` : "0"), smO = ora.filter((y) => y.senzaMotivo !== null);
    const fo: Record<DatiExcelCruscotto["sito"][number]["di"], [string, number, string]> = {
      affidati: [sa("F", "adesso"), tot.a, "Somma di «Giornate», colonna F, righe «adesso»."], consegnati: [sa("G", "adesso"), tot.c, "Colonna G, righe «adesso»."], ritiri: [sa("L", "adesso"), somma(ora, (y) => y.ritiri), "Colonna L, righe «adesso»."], ritiriFatti: [sa("M", "adesso"), somma(ora, (y) => y.ritiriFatti), "Colonna M, righe «adesso»."], rotte: [sa("R", "adesso"), somma(ora, (y) => y.rotte), "Colonna R, righe «adesso»."],
      senzaMotivo: [sa("N", "adesso"), somma(smO, (y) => y.senzaMotivo!), "Colonna N, righe «adesso»."], affidatiPrima: [sa("F", "prima"), tot.ap, "Colonna F, righe «prima»."], consegnatiPrima: [sa("G", "prima"), tot.cp, "Colonna G, righe «prima»."],
      autisti: [d.autisti.length ? `COUNTA(${A}!$A$${DA}:$A$${ultA})` : "0", d.autisti.length, "Righe del foglio «Autisti»."], migliorano: [conta(NOME_VERSO.migliora.nome), giudizi.filter((y) => y === NOME_VERSO.migliora.nome).length, "«migliora» nella colonna M di «Autisti»."], peggiorano: [conta(NOME_VERSO.peggiora.nome), giudizi.filter((y) => y === NOME_VERSO.peggiora.nome).length, "«peggiora» nella colonna M di «Autisti»."], penali: [pen.length ? `COUNTIF(${P}!$E$${DA}:$E$${ULTP},"<>${IGNOTO}")` : "0", pen.filter((y) => y.chi).length, "Righe di «Penali» con un autista."],
    };
    let storti = 0; const riga = (cosa: string, a1: string, v1: number, b: number | ReturnType<typeof f>, vb: number, spiega: string) => { const n = prova.rowCount + 1, ok = Math.abs(v1 - vb) < 0.5; if (!ok) storti++; const r = prova.addRow([cosa, f(a1, v1), b, f(`B${n}-C${n}`, v1 - vb), f(`IF(ABS(D${n})<0.5,"torna","NON TORNA")`, ok ? "torna" : "NON TORNA"), spiega]); for (const c of [2, 3, 4]) r.getCell(c).numFmt = NUM; r.getCell(5).alignment = { horizontal: "center" }; r.getCell(6).alignment = TESTO; };
    for (const y of d.sito) riga(y.voce, ...(fo[y.di].slice(0, 2) as [string, number]), y.valore, y.valore, fo[y.di][2]);
    // prove interne: due strade diverse per lo stesso numero
    const ignOra = ora.filter((y) => !y.chi);
    if (d.autisti.length) riga("Autisti + rotte senza autista = tutti i pacchi", `${A}!D${ultA + 1}+SUMIFS(${col("F")},${col("C")},"adesso",${col("A")},"${IGNOTO}")`, somma(ora.filter((y) => y.chi), (y) => y.affidate) + somma(ignOra, (y) => y.affidate), f(sa("F", "adesso"), tot.a), tot.a, "Il totale di «Autisti» più le righe in fondo a «Giornate»: nessun pacco si perde.");
    { // i mezzi non conosciuti si confrontano con tutti: i loro pacchi per la resa di tutti
      const g0 = 10, g1 = 9 + gruppi.length, t = g1 + 1, noti2 = ora.flatMap((y) => y.parti).filter((q) => q.gruppo !== "NON ABBINATO"), an = somma(noti2, (q) => q.affidate), cn = somma(noti2, (q) => q.consegnate), v = cn + (tot.a - an) * metro.get("NON ABBINATO")!;
      if (gruppi.length) riga("Quanti pacchi ci si aspettava da tutti", sa("I", "adesso"), somma(ora, (y) => somma(y.parti, (q) => q.affidate * metro.get(q.gruppo)!)), f(`SUM(${R}!C${g0}:C${g1})+(${sa("F", "adesso")}-SUM(${R}!B${g0}:B${g1}))*${R}!D${t}`, v), v, "La colonna I di «Giornate» contro il conto fatto mezzo per mezzo in «Regole». Qui a destra non c'è il sito: è un'altra strada per lo stesso numero.");
    }
    if (d.motivi.length) riga("Motivi «dipende da noi» = senza un motivo", `SUMIFS(${M}!$C$${DA}:$C$${ULTM},${M}!$B$${DA}:$B$${ULTM},"sì")`, somma(d.motivi.filter((y) => y.noi), (y) => y.ora), f(sa("N", "adesso"), somma(smO, (y) => y.senzaMotivo!)), somma(smO, (y) => y.senzaMotivo!), "Il foglio «Motivi» contro la colonna N di «Giornate».");
    if (d.mandato.length) riga("Giorni in cui il mandato intero di GLS non torna", `COUNTIF(${dg("K")},"NON TORNA")`, stortiG, 0, 0, "Foglio «Giorni»: nostre rotte più altre righe contro il file di GLS.");
    const PRO = `'Prova del nove'!$E$5:$E$${prova.rowCount}`;
    prova.addConditionalFormatting({ ref: `E5:E${prova.rowCount}`, rules: [{ type: "cellIs", operator: "equal", priority: 1, formulae: ['"NON TORNA"'], style: { fill: rosso } }, { type: "cellIs", operator: "equal", priority: 2, formulae: ['"torna"'], style: { fill: verde } }] });

    // ---- Riepilogo: le risposte
    riep.columns = [{ width: 46 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 78 }];
    const it = (y: string) => y.split("-").reverse().join("/");
    testata(riep, "Cruscotto GLS", `Adesso: dal ${it(d.dal)} al ${it(d.al)}. Prima: dal ${it(d.primaDal)} al ${it(d.primaAl)}. Solo le nostre rotte. Tocca un numero: in alto leggi la formula.`); riep.addRow([]);
    const varG = (per: "ora" | "prima", c: string) => { const s2 = per === "ora" ? "adesso" : "prima"; return `COUNTIFS(${dg("B")},"${s2}",${dg("C")},">0")/MAX(1,COUNTIFS(${dg("B")},"${s2}",${dg("C")},">0")-1)*SUMIFS(${dg("F")},${dg("B")},"${s2}")/${c}^2`; };
    const vg = (q: "ora" | "prima", t: number) => (gio[q] > 1 && t ? (gio[q] / (gio[q] - 1)) * quad[q] / t ** 2 : 0), vt = verso({ giorni: gio.ora, affidate: tot.a, consegnate: tot.c, resa: resaOra, varianza: vg("ora", tot.a) }, { giorni: gio.prima, affidate: tot.ap, consegnate: tot.cp, resa: resaPri, varianza: vg("prima", tot.ap) }), diffT = resaOra !== null && resaPri !== null ? (resaOra - resaPri) * 100 : null, serveT = Math.max(MIN_PUNTI * 100, OSCILLAZIONI * 100 * Math.sqrt(vg("ora", tot.a) + vg("prima", tot.ap)));
    const frase = { migliora: "Sì, stiamo migliorando", peggiora: "No, stiamo peggiorando", stabile: "Siamo stabili", pochi: "Non lo so: troppo pochi giorni", manca: "Non lo so: troppo pochi giorni prima" } as const, grande = (r: ExcelJS.Row) => { r.height = 24; r.getCell(1).font = scritta({ bold: true, size: 13 }); r.getCell(2).font = scritta({ bold: true, size: 13 }); };
    grande(riep.addRow(["Stiamo migliorando?", f(`IF(COUNTIFS(${dg("B")},"adesso",${dg("C")},">0")<${MING},"${frase.pochi}",IF(COUNTIFS(${dg("B")},"prima",${dg("C")},">0")<${MING},"${frase.manca}",IF(ABS(D${R_RESA})<D${R_RESA + 1}-0.0000001,"${frase.stabile}",IF(D${R_RESA}>0,"${frase.migliora}","${frase.peggiora}"))))`, frase[vt])]));
    grande(riep.addRow(["I conti tornano con il sito?", f(`IF(COUNTIF(${PRO},"NON TORNA")=0,"Sì, tutti","NO: guarda «Prova del nove»")`, storti ? "NO: guarda «Prova del nove»" : "Sì, tutti")])); riep.addRow([]);
    intesta(riep, ["Numero", "Adesso", "Prima", "Differenza", "Come si calcola"]);
    type V = { t: string; o: string; p: string; vo: number | null; vp: number | null; fmt: string; spiega: string; punti?: boolean };
    const due = (c: string, g2: (y: GiornataXls) => number) => ({ o: sa(c, "adesso"), p: sa(c, "prima"), vo: somma(ora, g2), vp: somma(prima, g2) }), n0 = riep.rowCount + 1;
    const rapporto = (i: number, j: number) => ({ o: `IF(B${n0 + j}=0,"",B${n0 + i}/B${n0 + j})`, p: `IF(C${n0 + j}=0,"",C${n0 + i}/C${n0 + j})` });
    const voci: V[] = [
      { t: "Pacchi affidati", ...due("F", (y) => y.affidate), fmt: NUM, spiega: "Somma dei pacchi usciti con i nostri autisti." }, { t: "Pacchi consegnati", ...due("G", (y) => y.consegnate), fmt: NUM, spiega: "A mano più lasciati al GLS Point." },
    ];
    // l'ordine conta: la resa deve stare nella riga R_RESA, e sotto quanto deve cambiare
    const scrivi = (v: V) => { const n = riep.rowCount + 1, dd = v.vo === null || v.vp === null ? null : (v.vo - v.vp) * (v.punti ? 100 : 1), r = riep.addRow([v.t, f(v.o, v.vo), f(v.p, v.vp), f(v.punti ? `IF(OR(B${n}="",C${n}=""),"",(B${n}-C${n})*100)` : `IF(OR(B${n}="",C${n}=""),"",B${n}-C${n})`, dd), v.spiega]); r.getCell(2).numFmt = r.getCell(3).numFmt = v.fmt; r.getCell(4).numFmt = v.punti ? PUNTI : v.fmt === DEC ? "+0.0;-0.0;0.0" : SEGNO; r.getCell(5).alignment = TESTO; };
    const cs = { o: somma(ora, (y) => (y.senzaMotivo === null ? 0 : y.conStampa)), p: somma(prima, (y) => (y.senzaMotivo === null ? 0 : y.conStampa)) }, sm = due("N", (y) => y.senzaMotivo ?? 0);
    voci.forEach(scrivi);
    scrivi({ t: "Giorni con il mandato", o: `COUNTIFS(${dg("B")},"adesso",${dg("C")},">0")`, p: `COUNTIFS(${dg("B")},"prima",${dg("C")},">0")`, vo: gio.ora, vp: gio.prima, fmt: NUM, spiega: "Giorni con almeno una nostra rotta (foglio «Giorni»)." });
    scrivi({ t: "Resa: pacchi consegnati su affidati", ...rapporto(1, 0), vo: resaOra, vp: resaPri, fmt: PCT, spiega: "Consegnati ÷ affidati.", punti: true });
    if (riep.rowCount !== R_RESA) throw new Error("Riepilogo: la resa non è nella riga attesa");
    { const r = riep.addRow(["Quanto deve cambiare per contare", "", "", f(`MAX(${MINP},${OSC}*100*SQRT(${varG("ora", `B${n0}`)}+${varG("prima", `C${n0}`)}))`, serveT), "Il più grande tra il cambio minimo e le oscillazioni da un giorno all'altro (foglio «Regole»)."]); r.getCell(4).numFmt = `0.0" punti"`; r.getCell(5).alignment = TESTO; r.font = scritta({ color: { argb: MUTO } }); }
    const n1 = riep.rowCount + 1;
    scrivi({ t: "Ritiri", ...due("L", (y) => y.ritiri), fmt: NUM, spiega: "Fatti più non fatti." }); scrivi({ t: "Ritiri fatti", ...due("M", (y) => y.ritiriFatti), fmt: NUM, spiega: "Dal mandato." });
    scrivi({ t: "Ritiri fatti %", o: `IF(B${n1}=0,"",B${n1 + 1}/B${n1})`, p: `IF(C${n1}=0,"",C${n1 + 1}/C${n1})`, vo: rap(somma(ora, (y) => y.ritiriFatti), somma(ora, (y) => y.ritiri)), vp: rap(somma(prima, (y) => y.ritiriFatti), somma(prima, (y) => y.ritiri)), fmt: PCT, spiega: "Fatti ÷ ritiri.", punti: true });
    const nr = riep.rowCount + 1; scrivi({ t: "Rotte", ...due("R", (y) => y.rotte), fmt: NUM, spiega: "Un palmare in un giorno di lavoro." }); scrivi({ t: "Pacchi per rotta", o: `IF(B${nr}=0,"",B${n0}/B${nr})`, p: `IF(C${nr}=0,"",C${n0}/C${nr})`, vo: rap(tot.a, somma(ora, (y) => y.rotte)), vp: rap(tot.ap, somma(prima, (y) => y.rotte)), fmt: DEC, spiega: "Affidati ÷ rotte." });
    const ns = riep.rowCount + 1; scrivi({ t: "Riportati senza un motivo", ...sm, fmt: NUM, spiega: "Dalle stampe delle consegne. Le rotte senza stampa non ci sono." }); scrivi({ t: "Riportati senza un motivo, ogni 100 pacchi", o: `IF(${sa("O", "adesso")}=0,"",B${ns}/${sa("O", "adesso")}*100)`, p: `IF(${sa("O", "prima")}=0,"",C${ns}/${sa("O", "prima")}*100)`, vo: cs.o ? (sm.vo / cs.o) * 100 : null, vp: cs.p ? (sm.vp / cs.p) * 100 : null, fmt: DEC, spiega: "Diviso i pacchi delle sole rotte con la stampa: così i due periodi si confrontano." });
    riep.addRow([]); intesta(riep, ["Gli autisti", "Quanti", "", "", "Cosa vuol dire"]);
    for (const [v, spiega] of [["migliora", "La resa sale davvero, non per caso."], ["peggiora", "La resa scende davvero, non per caso."], ["stabile", "Cambia poco, o meno di quanto balla da sola."], ["pochi", "Ha lavorato troppo poco adesso."], ["manca", "Ha lavorato troppo poco nel periodo prima: non c'è con cosa confrontare."]] as const) { const r = riep.addRow([NOME_VERSO[v].nome, f(conta(NOME_VERSO[v].nome), giudizi.filter((y) => y === NOME_VERSO[v].nome).length), "", "", spiega]); r.getCell(2).numFmt = NUM; r.getCell(5).alignment = TESTO; }
    { const u = riep.rowCount, r = grassetto(riep.addRow(["Totale", f(`SUM(B${u - 4}:B${u})`, giudizi.length), "", "", ""])); r.getCell(2).numFmt = NUM; }
    riep.addRow([]); intesta(riep, ["Top offender, come nella pagina", "Riportati in più", "Resa", "Andamento", "Come si legge"]);
    for (const [i, chi] of d.top.entries()) { const n = rigaA.get(chi); if (!n) continue; const o = (di.get(chi) ?? []).filter((t) => t.adesso), v = somma(o, (t) => somma(t.parti, (q) => q.affidate * metro.get(q.gruppo)!) - t.consegnate), r = riep.addRow([f(`${A}!A${n}`, nome(chi)), f(`${A}!N${n}`, v), f(`${A}!F${n}`, rese.get(chi)!.ora.resa), f(`${A}!M${n}`, giudizi[n - DA]), i ? "" : "Pacchi riportati in più di chi guida lo stesso mezzo. Una zona difficile può pesare più della persona: guarda i motivi prima di parlarne."]); r.getCell(2).numFmt = SEGNO; r.getCell(3).numFmt = PCT; r.getCell(4).alignment = { horizontal: "center" }; r.getCell(5).alignment = TESTO; r.eachCell((c) => { c.alignment = { ...c.alignment, vertical: "top" }; }); }
    for (const r of [4, 5]) riep.getCell(`B${r}`).fill = pieno(GRIGIO);

    // ---- Come si legge
    come.columns = [{ width: 20 }, { width: 34 }, { width: 110 }]; testata(come, "Come si legge questo file", "Un foglio alla volta, colonna per colonna. «FORMULA» = è un conto: tocca la cella e lo vedi."); come.addRow([]); intesta(come, ["Foglio", "Colonna", "Cosa vuol dire"]);
    for (const [t, c, spiega] of [["Per fare la prova", "", "1) Apri «Prova del nove»: deve dire «torna» dappertutto. 2) Prendi un autista in «Autisti» e tocca il suo nome: vedi le sue giornate. 3) Prendi un giorno in «Giorni» e confronta «Mandato intero» con il file di GLS di quel giorno."], ["Le celle gialle", "", "Sono in «Regole». Cambiando un valore i giudizi si rifanno per tutti. Il sito non cambia."], ["Celle vuote", "", "Il dato manca: non è zero."]] as const) { const r = come.addRow([t, c, spiega]); r.getCell(1).font = scritta({ bold: true }); r.getCell(3).alignment = TESTO; }
    for (const [foglioN, cc] of [["Autisti", C_AUTISTI], ["Giornate", C_GIORNATE], ["Settimane", C_SETT], ["Motivi", C_MOTIVI], ["Penali", C_PENALI], ["Giorni", C_GIORNI]] as const) cc.forEach((c, i) => { const r = come.addRow([i ? "" : foglioN, c.t, c.nota]); if (!i) r.getCell(1).font = scritta({ bold: true }); r.getCell(2).alignment = r.getCell(3).alignment = TESTO; });
    for (const ws of wb.worksheets) ws.eachRow((r) => r.eachCell((c) => { if (!c.font?.name) c.font = scritta(c.font ?? {}); }));
    return wb;
  }
}
/** Il file pronto da scaricare. */
export const fileCruscotto = async (d: DatiExcelCruscotto): Promise<Uint8Array> => allargaNote(await xlsxPerExcel(excelCruscotto(d)));
