import { CATEGORIE, type Gruppo, type VoceMese } from "@/domain/personale/buste";
import type { RigaRegistro } from "@/domain/completezza";
import { MESI_NOMI, aMese } from "@/lib/mesi";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";
import type { FontePersonale } from "@/domain/costi/personaleMese";
import { sommaDi } from "@/domain/righeTotale";

const nomeMese = (m: string) => `${MESI_NOMI[Number(m.slice(5, 7)) - 1].toLowerCase()} ${m.slice(0, 4)}`;
const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`);

// ───────────────────────── i numeri in testa ─────────────────────────

/** Di chi, di dove e di che periodo sono i numeri: la scelta SIC o STD e la station li cambiano tutti. */
export function riferimento({ gls, gruppo, station, mesi }: { gls: boolean; gruppo: Gruppo; station: string; mesi: string[] }): string {
  const chi = gls ? "Autisti GLS" : gruppo === "SIC" ? "Dipendenti (SIC)" : "Somministrati (STD)";
  const dove = gls ? "" : station === "TUTTE" ? ", tutte le station" : `, solo ${station}`;
  const da = mesi[0], a = mesi.at(-1);
  if (!da || !a) return `${chi}${dove}: nessuna busta caricata`;
  return `${chi}${dove}: ${da === a ? `busta di ${nomeMese(a)}` : `buste da ${MESI_NOMI[Number(da.slice(5, 7)) - 1].toLowerCase()} a ${nomeMese(a)}`}`;
}

/**
 * I mesi per i grafici, uno per ogni mese di `mesi` (le serie hanno un valore per ognuno: se qui ce ne fosse uno in meno il
 * grafico si romperebbe). Un mese in cui manca una station che prima c'era non è pieno, e il suo totale non si confronta;
 * non è pieno nemmeno un mese senza nessuna busta (la station scelta non era ancora partita, o manca il file).
 */
export function mesiPerGrafico(righe: { mese: string; station: string }[], mesi: string[]): { chiave: string; etichetta: string; nome: string; pieno: boolean; nota?: string }[] {
  const tutte = [...new Set(righe.map((r) => r.station))].sort(), viste = new Set<string>();
  return mesi.map((m) => {
    const qui = new Set(righe.filter((r) => r.mese === m).map((r) => r.station));
    for (const s of qui) viste.add(s);
    if (!qui.size) return { chiave: m, etichetta: MESI_NOMI[Number(m.slice(5, 7)) - 1].slice(0, 3).toLowerCase(), nome: `Busta di ${nomeMese(m)}`, pieno: false, nota: `Non ci sono buste${tutte.length === 1 ? ` di ${tutte[0]}` : ""}.` };
    const mancano = [...viste].filter((s) => !qui.has(s)).sort();
    return { chiave: m, etichetta: MESI_NOMI[Number(m.slice(5, 7)) - 1].slice(0, 3).toLowerCase(), nome: `Busta di ${nomeMese(m)}`, pieno: !mancano.length, ...(mancano.length ? { nota: `Mancano le buste di ${elenco(mancano)}.` } : {}) };
  });
}

export type VoceInTesta = { id: string; nome: string; ultimo: number | null; anno: number; perMese: (number | null)[] };
/** Le voci pagate che pesano di più da inizio anno, dopo la retribuzione: gli stessi numeri delle righe della tabella. */
export function vociInTesta(voci: VoceMese[], mesi: string[], quante = 4): VoceInTesta[] {
  return CATEGORIE.filter((c) => c.tipo === "COMPETENZA" && c.id !== "RETRIBUZIONE").map((c) => {
    const righe = voci.filter((v) => v.categoria === c.id && v.voce === "");
    const perMese = mesi.map((m) => righe.filter((v) => v.mese === m).reduce((a, v) => a + v.importo, 0) || null);
    return { id: c.id, nome: c.nome, ultimo: perMese.at(-1) ?? null, anno: righe.reduce((a, v) => a + v.importo, 0), perMese };
  }).filter((v) => v.anno > 0).sort((a, b) => b.anno - a.anno).slice(0, quante);
}

/**
 * Quanto si è pagato e quanto si è tolto da inizio anno: la somma delle righe della tabella delle voci, per il suo riassunto.
 * Le assenze non pagate possono essere scritte con il meno (paga tolta): qui contano sempre come soldi tolti. Per i
 * somministrati no: la loro paga è a ore e quelle righe sono figurative (`derivaStd`), nessuno toglie niente.
 */
export function pagatoETolto(voci: VoceMese[]): { pagato: number; tolto: number } | null {
  const righe = voci.filter((v) => v.voce === "");
  if (!righe.length) return null;
  const std = righe[0].gruppo === "STD";
  const somma = (tipo: "COMPETENZA" | "TRATTENUTA") => CATEGORIE.filter((c) => c.tipo === tipo).reduce((a, c) => {
    if (c.id === "ASSENZE_NON_PAGATE" && std) return a;
    const t = righe.filter((v) => v.categoria === c.id).reduce((x, v) => x + v.importo, 0);
    return a + (c.id === "ASSENZE_NON_PAGATE" ? Math.abs(t) : t);
  }, 0);
  return { pagato: somma("COMPETENZA"), tolto: somma("TRATTENUTA") };
}

/** Le due righe di totale della tabella delle voci: quello che si paga e quello che si toglie, per mese e da inizio anno (gli stessi del riassunto). */
export function totaliVoci(voci: VoceMese[], mesi: string[]): { nome: string; perMese: (number | null)[]; anno: number }[] {
  const anno = pagatoETolto(voci);
  if (!anno) return [];
  const per = mesi.map((m) => pagatoETolto(voci.filter((v) => v.mese === m)));
  return [{ nome: "Totale pagato in busta", perMese: per.map((x) => x?.pagato ?? null), anno: anno.pagato }, { nome: "Totale tolto dalla busta", perMese: per.map((x) => x?.tolto ?? null), anno: anno.tolto }];
}

/** Ferie residue di tutte le station, busta per busta; oltre soglia e saldo negativo sono dell'ultima busta. Un mese senza righe manca, non è zero. */
export function totaleAndamentoFerie(righe: { mese: string; ferie: number; oltre: number; negativi: number }[], mesi: string[], ultima: string | undefined) {
  const di = (m: string | undefined, f: (r: (typeof righe)[number]) => number) => { const r = righe.filter((x) => x.mese === m); return r.length ? sommaDi(r, f) : null; };
  return { perMese: mesi.map((m) => di(m, (r) => r.ferie)), oltre: di(ultima, (r) => r.oltre), negativi: di(ultima, (r) => r.negativi) };
}

// ───────────────────────── il costo del Conto economico, in testa alla scheda Costo ─────────────────────────

/** Il costo dei dipendenti di un mese e di una station com'è nel Conto economico (`costoPersonaleAmazon`, solo SIC). */
export type RigaCostoConto = { mese: string; ds: string; importo: number; fonte: FontePersonale };
export type MeseCostoConto = {
  mese: string;
  /** null = il Conto economico non ce l'ha (o non per tutte le station) */
  costo: number | null; fonte: FontePersonale | null;
  /** la stima fatta dalle buste dello stesso mese; null = non c'è la busta */
  stima: number | null;
  /** stima meno costo, in euro e in % del costo; null se manca uno dei due */
  differenza: number | null; pct: number | null;
  /** station senza il costo in quel mese: il totale non si scrive */
  mancano: string[];
};
const FONTE_CONTO: Record<FontePersonale, string> = { contabilità: "contabilità", consuntivo: "report delle paghe", stima: "stima salvata in Costo del personale Amazon" };
export const fonteConto = (f: FontePersonale | null) => (f ? FONTE_CONTO[f] : null);

/**
 * Mese per mese il costo dei dipendenti Amazon del Conto economico accanto alla stima delle buste (titolare 24/12/2026).
 * Tutte le station = la somma delle sette, come nel Conto economico: le righe senza una station restano fuori anche qui. La
 * busta di un mese e il costo di quel mese contano la stessa paga (quella del 27), quindi si confrontano mese con mese.
 */
export function mesiCostoConto(righe: RigaCostoConto[], stime: { mese: string; stima: number | null }[], station: string): MeseCostoConto[] {
  const quali = station === "TUTTE" ? DS_FATTURATO : [dsAmazon(station)];
  const mesi = [...new Set([...stime.map((s) => s.mese), ...righe.map((r) => r.mese)])].sort();
  return mesi.map((mese) => {
    const mie = righe.filter((r) => r.mese === mese && quali.includes(r.ds)), mancano = quali.filter((d) => !mie.some((r) => r.ds === d));
    const costo = mancano.length ? null : mie.reduce((t, r) => t + r.importo, 0), stima = stime.find((s) => s.mese === mese)?.stima ?? null;
    const differenza = costo === null || stima === null ? null : stima - costo;
    return { mese, costo, fonte: costo === null ? null : mie[0].fonte, stima, differenza, pct: differenza === null || !costo ? null : (differenza / costo) * 100, mancano };
  });
}

/** Da inizio anno, mele con mele: solo i mesi che hanno tutti e due i numeri. */
export function totaleCostoConto(mesi: MeseCostoConto[]): { mesi: string[]; costo: number; stima: number } | null {
  const con = mesi.filter((m) => m.differenza !== null);
  return con.length ? { mesi: con.map((m) => m.mese), costo: sommaDi(con, (m) => m.costo), stima: sommaDi(con, (m) => m.stima) } : null;
}

const euroInteri = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const chiSono = (station: string) => (station === "TUTTE" ? "i dipendenti Amazon" : `i dipendenti di ${station}`);
/** La risposta in testa. `letto` false = il Conto economico in questo momento non si legge. */
export function fraseCostoConto(m: MeseCostoConto | null, station: string, letto: boolean): string {
  if (!letto) return "Non riesco a leggere il costo adesso. Ricarica la pagina: qui sotto resta la stima dalle buste.";
  if (!m) return "Non ci sono ancora buste né costi per quest'anno.";
  const quando = aMese(m.mese);
  if (m.costo === null) return `Non so ancora quanto sono costati ${quando} ${chiSono(station)}${station === "TUTTE" && m.mancano.length < DS_FATTURATO.length ? ` (manca ${elenco(m.mancano)})` : ""}. Qui sotto c'è la stima dalle buste.`;
  const Quando = `${quando[0].toUpperCase()}${quando.slice(1)}`;
  if (m.fonte === "stima") return `${Quando} ${chiSono(station)} costano circa ${euroInteri(m.costo)}: è ancora una stima, il costo vero non c'è.`;
  return `${Quando} ${chiSono(station)} sono costati ${euroInteri(m.costo)}: ${m.fonte === "contabilità" ? "lo dice la contabilità" : "lo dice il report delle paghe"}.`;
}
/** Quanto distano, per quel mese, la stima dalle buste e il costo del Conto economico; null se non si possono confrontare. */
export function fraseDistanza(m: MeseCostoConto | null): string | null {
  if (!m || m.differenza === null || m.stima === null) return null;
  const d = Math.round(m.differenza), due = m.fonte === "stima" ? " Sono due stime fatte in modo diverso: nessuna delle due è il costo vero." : "";
  if (!d) return `La stima dalle buste di ${nomeMese(m.mese)} è uguale al costo qui sopra.${due}`;
  const p = Math.abs(m.pct ?? 0).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" });
  return `La stima dalle buste di ${nomeMese(m.mese)} è ${euroInteri(m.stima)}: ${euroInteri(Math.abs(d))} in ${d > 0 ? "più" : "meno"} del costo qui sopra (${d > 0 ? "+" : "−"}${p}%).${due}`;
}

// ───────────────────────── dopo le buste: cosa guardare, in fila ─────────────────────────

type SemaforoBreve = { id: string; titolo: string; casi: number | null; dettaglio: string; href: string; copertura?: string };
/** `fatto`: true = il sito lo sa e non c'è niente da fare; false = c'è da guardare; null = il sito non lo sa (nessuna spunta). */
export type PassoBuste = { titolo: string; testo: string; fatto: boolean | null; link: { href: string; testo: string }[] };
export type DopoBuste = { riassunto: string; passi: PassoBuste[] };

/** I controlli di Buste paga → Controlli che hanno un semaforo; a inizio anno e con casi vecchi l'id porta anche l'anno («forfait-2026»). */
const CONTROLLI = ["forfait", "assenze", "anomalie", "carenza"];

export type Arrivo = {
  /** `no` = mai arrivata una busta; `attesa` = non c'è ancora la prima che il registro guarda (a gennaio parte da dicembre); `non-letto` = lettura non riuscita */
  stato: "ok" | "attesa" | "no" | "non-letto";
  mese: string | null; arrivate: number; attese: number; mancano: string[];
  /** la prima busta che si aspetta, quando non ce n'è nessuna */ prossima: string | null;
  /** buste con la scadenza già passata, oltre a quelle dette da `mancano`: mesi e station (null = tutte) */
  inRitardo: { mesi: string[]; station: string[] | null }[];
};
/** L'ultimo mese di busta arrivato, dal registro di completezza (stesse scadenze): quante station, quali mancano e cosa manca indietro. */
export function arrivoBuste(registro: RigaRegistro[], dominio: "buste-sic" | "buste-std", dove: (station: string) => boolean): Arrivo {
  const tutte = registro.filter((r) => r.dominio === dominio), righe = tutte.filter((r) => dove(r.station));
  const mesi = [...new Set(righe.flatMap((r) => Object.keys(r.celle)))].sort();
  const con = (m: string) => righe.filter((r) => r.celle[m]?.stato === "ok");
  const mese = [...mesi].reverse().find((m) => con(m).length > 0) ?? null;
  // «prima» = il primo caricamento è dentro i mesi guardati: se poi non risulta nessuna busta, è la lettura che è andata male
  const celle = tutte.flatMap((r) => Object.values(r.celle)), nonLetto = celle.some((c) => c.stato === "prima") && !celle.some((c) => c.stato === "ok");
  // stesse station = una frase sola, con tutti i loro mesi; il mese già detto da `mancano` non si ripete
  const perStation = new Map<string, { mesi: string[]; station: string[] | null }>();
  for (const m of mesi.filter((x) => x !== mese)) {
    const st = righe.filter((r) => r.celle[m]?.stato === "mancante").map((r) => r.station);
    if (!st.length) continue;
    const k = st.join("|"), x = perStation.get(k) ?? { mesi: [], station: st.length === righe.length ? null : st };
    x.mesi.push(m); perStation.set(k, x);
  }
  return {
    stato: mese ? "ok" : nonLetto ? "non-letto" : righe.every((r) => r.mai) ? "no" : "attesa",
    mese, attese: righe.length, arrivate: mese ? con(mese).length : 0,
    mancano: mese ? righe.filter((r) => r.celle[mese]?.stato !== "ok").map((r) => r.station) : [],
    prossima: mese ? null : mesi.find((m) => righe.some((r) => r.celle[m]?.stato !== "prima")) ?? null,
    inRitardo: nonLetto ? [] : [...perStation.values()],
  };
}

const breve = (nome: string, a: Arrivo, gls: boolean) => (a.stato === "non-letto" ? `${nome}: non riesco a leggerle` : a.stato === "no" ? `${nome}: nessuna busta`
  : !a.mese ? `${nome}: ${a.prossima ? `${nomeMese(a.prossima)} non ancora arrivata` : "nessuna busta"}`
  : `${nome}: ${nomeMese(a.mese)}${gls ? "" : `, ${a.arrivate} station su ${a.attese}`}${a.inRitardo.some((x) => x.mesi[0] < a.mese!) ? " (ne mancano di prima)" : ""}`);
function perEsteso(nome: string, a: Arrivo, gls: boolean): string {
  if (a.stato === "non-letto") return `${nome}: non riesco a leggere le buste adesso. Ricarica la pagina.`;
  if (a.stato === "no") return `${nome}: nessuna busta.`;
  const ritardo = a.inRitardo.map((x) => ` Le buste di ${elenco(x.mesi.map(nomeMese))}${x.station ? ` di ${elenco(x.station)}` : ""} dovevano già esserci.`).join("");
  if (!a.mese) return `${nome}:${ritardo ? ritardo.replace(" Le", " le") : ` le buste di ${a.prossima ? nomeMese(a.prossima) : "questo mese"} non sono ancora arrivate.`}`;
  return `${nome}: ${nomeMese(a.mese)}${gls ? "" : `, ${a.arrivate} station su ${a.attese}`}.${a.mancano.length ? ` ${a.mancano.length === 1 ? "Manca" : "Mancano"} ${elenco(a.mancano)}.` : ""}${ritardo}`;
}
/** Il mese scritto in un testo, «10/2026» o «ottobre 2026»; null se non c'è. */
function meseNelTesto(t: string): string | null {
  const n = /(\d{2})\/(\d{4})/.exec(t);
  if (n) return `${n[2]}-${n[1]}`;
  const p = /([a-z]+) (\d{4})/i.exec(t.replace(/^.*? di lavoro /, "")), i = p ? MESI_NOMI.findIndex((m) => m.toLowerCase() === p[1].toLowerCase()) : -1;
  return p && i >= 0 ? `${p[2]}-${String(i + 1).padStart(2, "0")}` : null;
}
/** Con un buco c'è da guardare; tutto arrivato = a posto; se si aspetta soltanto (o non si legge) il sito non lo sa. */
const arrivoFatto = (a: Arrivo): boolean | null => (a.stato === "non-letto" ? null : a.inRitardo.length || a.mancano.length || a.stato === "no" ? false : a.stato === "attesa" ? null : true);

/**
 * I passi dopo l'arrivo delle buste. SIC e STD possono essere a mesi diversi e si dicono separati. `null` = il sito non è
 * riuscito a leggere; `undefined` = sta ancora leggendo. Per GLS niente tracking e niente Compliance: non ci sono.
 */
export function dopoLeBuste({ gls, registro, semafori }: { gls: boolean; registro: RigaRegistro[] | null | undefined; semafori: SemaforoBreve[] | null | undefined }): DopoBuste {
  const attesa = (x: unknown) => (x === undefined ? "Sto guardando…" : "Non riesco a leggerlo adesso. Ricarica la pagina.");
  const nostre = (s: string) => (s === "GLS") === gls;
  const gruppi: ["SIC" | "STD", string, Arrivo][] = registro ? [["SIC", gls ? "GLS" : "Dipendenti", arrivoBuste(registro, "buste-sic", nostre)], ...(gls ? [] : [["STD", "Somministrati", arrivoBuste(registro, "buste-std", nostre)] as ["STD", string, Arrivo]])] : [];
  const passi: PassoBuste[] = [];

  passi.push({ titolo: "Sono arrivate tutte?", testo: registro ? gruppi.map(([, n, a]) => perEsteso(n, a, gls)).join(" ") : attesa(registro),
    fatto: !registro ? null : gruppi.some(([, , a]) => arrivoFatto(a) === false) ? false : gruppi.every(([, , a]) => arrivoFatto(a) === true) ? true : null, link: [] });

  const quadra = (g: "SIC" | "STD", mese?: string | null) => `/personale-buste/archivio?${new URLSearchParams({ ...(mese ? { mese } : {}), gruppo: g, ...(gls ? { station: "GLS" } : {}), vista: "persone", controllare: "1" })}#elenco`;
  passi.push({ titolo: "Cedolini che non quadrano", testo: "La somma delle righe non torna con il totale: si guardano sul PDF.", fatto: null,
    link: gls ? [{ href: quadra("SIC", gruppi[0]?.[2].mese), testo: "Vedi quelli di GLS" }] : (["SIC", "STD"] as const).map((g) => ({ href: quadra(g, gruppi.find(([x]) => x === g)?.[2].mese), testo: g === "SIC" ? "Vedi quelli dei dipendenti" : "Vedi quelli dei somministrati" })) });

  const trovati = semafori?.filter((s) => CONTROLLI.includes(s.id.replace(/-\d{4}$/, ""))) ?? [], controlli = trovati.length ? trovati : null;
  const aperti = controlli?.reduce((a, s) => a + (s.casi ?? 0), 0) ?? 0, senza = controlli?.filter((s) => s.casi === null).length ?? 0;
  const casi = `${aperti} ${aperti === 1 ? "caso aperto" : "casi aperti"}`;
  passi.push({ titolo: "Controlli sulle buste", testo: controlli ? `${aperti ? casi : senza ? "Nessun caso aperto tra quelli che ho potuto guardare" : "Nessun caso aperto"}, Amazon e GLS insieme.${senza ? ` Di ${senza === 1 ? "un controllo" : `${senza} controlli`} mi manca il dato.` : ""}` : attesa(semafori),
    fatto: controlli ? (aperti ? false : senza ? null : true) : null,
    link: [...(controlli ?? []).map((s) => ({ href: s.href, testo: `${s.titolo}: ${s.casi ?? "—"}` })), { href: "/personale-buste/controlli?vista=forfait", testo: "Tutti i controlli sulle buste" }] });

  if (!gls) {
    const t = semafori?.find((s) => s.id === "tracking");
    // si confrontano solo le station con il tracking salvato: la spunta c'è se quel mese ce l'hanno tutte (dal registro)
    const meseTrack = meseNelTesto(t?.dettaglio ?? "");
    const pres = meseTrack ? (registro ?? []).filter((r) => r.dominio === "presenze-sic" && r.celle[meseTrack]) : [];
    const senzaTracking = pres.filter((r) => r.celle[meseTrack!].stato !== "ok").map((r) => r.station), tutte = pres.length > 0 && !senzaTracking.length;
    const su = t?.copertura?.split(";")[0].trim(); // «390 persone confrontate»
    passi.push({ titolo: "Ore del tracking e ore pagate", testo: !semafori ? attesa(semafori) : !t || t.casi === null ? "Non posso confrontarle: mi manca un dato o non riesco a leggerlo."
      : `${t.casi ? `${t.casi} ${t.casi === 1 ? "persona ha" : "persone hanno"} ore diverse` : "Tornano tutte"}${su ? `, su ${su}` : ""} (${t.dettaglio}).${senzaTracking.length ? ` Manca il tracking di ${elenco(senzaTracking)}: lì non ho confrontato niente.` : tutte ? "" : " Non so se ci sono tutte le station."}`,
      fatto: !t || t.casi === null ? null : t.casi > 0 ? false : tutte ? true : null, link: [{ href: "/personale-buste?scheda=tracking", testo: "Tracking contro buste" }] });
    passi.push({ titolo: "Cedolini ripuliti per il Compliance Tool", testo: "Te li dà Claude, un PDF per station. Se li hai già caricati qui non si vede: segnalo in Documenti da mandare.", fatto: null, link: [{ href: "/compliance", testo: "Documenti da mandare" }] });
  }
  return { riassunto: registro ? `${gruppi.map(([, n, a]) => breve(n, a, gls)).join(" · ")}${controlli ? ` · ${aperti || !senza ? casi : "controlli da completare"}` : ""}` : attesa(registro), passi };
}
